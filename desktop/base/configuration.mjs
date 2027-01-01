import {modelFor} from './channel-model.mjs'
import {saveLegacyGrid} from '../sdk/compatibility.mjs'
import {fxNodes,removeFxPanels} from './fx.mjs'
import {sameData} from './state-changes.mjs'
import {mixValueKey} from './mix-nodes.mjs'

// The public configure API accepts a whole graph. Only the fields changed by
// this caller belong to the write. A later commit owns any fields it replaced.
function mergeChanges(base,next,current,rollback=false){
 const result={...current}
 for(const key of new Set([...Object.keys(base),...Object.keys(next)])){
  if(!rollback&&key==='layouts'&&current.layouts)continue
  if(sameData(base[key],next[key]))continue
  if(!sameData(base[key],current[key])){
   if(rollback||sameData(next[key],current[key]))continue
   throw Error('保存前に構成が変更されました。最新の設定でやり直してください')
  }
  if(Object.hasOwn(next,key))result[key]=next[key]
  else delete result[key]
 }
 return result
}

// Merge partial writes at the head of the queue, after prior engine replies.
export function configuration({read,validate,save,activate,mount,workspace=()=>0}){
 let pending=Promise.resolve(),revision=0
 function write(build,session=workspace()){
  function checkWorkspace(){
   if(session!==workspace())throw Error('保存中にワークスペースが変更されました')
  }
  async function commit(){
   checkWorkspace()
   const before=read(),next=build(before)
   validate(next)
   await save(next)
   checkWorkspace()
   try{await activate(next)}
   catch(error){
    if(session===workspace())await save(before)
    throw error
   }
   checkWorkspace()
   return {before,next,revision:++revision,session}
  }
  const result=pending.then(commit)
  pending=result.catch(()=>{})
  return result
 }
 async function apply(build,remount){
  const change=await write(build)
  // Mount can itself await a grid write, so it must run outside the queue.
  if(!remount?.(change.before))return false
  try{await mount()}
  catch(error){
   await write(current=>revision===change.revision?change.before:
    mergeChanges(change.next,change.before,current,true),change.session)
   await mount()
   throw error
  }
  return true
 }
 return {
  flushConfiguration:()=>pending,
  async saveMixInputs(entries){
   await write(g=>{
    const video=structuredClone(g.video)
    for(const [id,slots] of entries){
     const n=video.nodes.find(n=>mixValueKey(n)===id)
     if(!n?.settings?.slots||n.settings.slots.length!==slots.length||
      slots.some(s=>!n.settings.slots.some(t=>s.key===t.key&&s.deck===t.deck)))
      throw Error('保存前に MIX の入力が変更されました')
     n.settings.slots=slots
    }
    return {...g,video}
   })
  },
  async configure(next,remount=false,base=read()){
   await apply(current=>mergeChanges(base,next,current),()=>remount)
  },
  async saveLayout(id,snapshot){
   await write(g=>({...g,layouts:{...g.layouts,[id]:snapshot}}))
  },
  async saveGrid(grid){
   const {mixer,channels}=read()
   const order=rows=>rows?.map(c=>c.deck).join(',')
   const snapshot=structuredClone(grid)
   await write(g=>{
    if(mixer!==g.mixer||order(channels)!==order(g.channels))throw Error('保存前にデッキ構成が変更されました')
    const model=modelFor(g)
    if(model?.saveGrid)return model.saveGrid(g,snapshot)
    if(g.channels&&model&&!model.legacyGrid)throw Error('このミキサーはグリッド保存に対応していません')
    return saveLegacyGrid(g,snapshot)
   })
  },
  async saveDraft(draft,layout,mix){
   const snapshot=layout?.editing?layout.snapshot():null
   const revision=draft.revision
   let panelsChanged=false
   const remounted=await apply(current=>{
    if(revision!==draft.revision)throw Error('編集中に構成が変更されました。もう一度保存してください')
    const next=draft.merge(current,mix())
    if(snapshot)next.layouts={...current.layouts,[current.ui]:snapshot}
    const deleted=new Set(fxNodes(current).map(n=>'node:'+n.id))
    for(const n of fxNodes(next))deleted.delete('node:'+n.id)
    panelsChanged=removeFxPanels(next,deleted)
    layout?.checkReferences(next,deleted)
    return next
   },before=>panelsChanged||String(before.decks)!==String(read().decks))
   if(snapshot)layout.releaseRemoved()
   if(!remounted){
    if(layout?.editing)layout.complete(true)
    else if(draft.processing)layout?.redraw()
   }
   draft.reset()
  }
 }
}
