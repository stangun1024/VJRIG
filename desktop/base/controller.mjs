import {usesLocalInputs} from '../sdk/compatibility.mjs'
import {modelFor,routingInfo} from './channel-model.mjs'
import {assistantController} from './assistant-controller.mjs'
import {activateView} from './controller-view.mjs'
import {controllerInput} from './controller-input.mjs'
import {shortcuts} from './input.mjs'
import {outputImpact,protectLoad} from './protection.mjs'
import {deckManager} from './deck-manager.mjs'
import {workspaceTemplates,newGraph} from './templates.mjs'
import {catalog,loadAddon,catalogError} from '../addons/catalog.mjs'
import {resize,validate,defaults,extensionIssues} from './graph.mjs'
import {packageManager} from './package-manager.mjs'
import {settingControl} from './setting-control.mjs'
import {fields,settingsFor,parseOptions} from './options.mjs'
import {activate as shell} from './shell.mjs'
import {createBoard} from './board.mjs'
import {components} from './components.mjs'
import {nodeEditor} from './node-editor.mjs'
import {performanceModules} from './services.mjs'
import {composition} from './composition.mjs'
import {configuration} from './configuration.mjs'
import {editMidi} from './midi-editor.mjs'
import {createData} from './data.mjs'
import {editHistory} from './edit-history.mjs'
import {controllerLink} from './controller-link.mjs'
import {sameData} from './state-changes.mjs'
import {mixSlots} from './mix-nodes.mjs'
import {startUpdates} from './updates.mjs'

// The engine owns live media. Analysis blocks arrive independently of preview polling.
async function connect(){
 const board=createBoard()
 host.onPlayer(board.player)
 const listeners=new Set()
 let state,workspaceRevision=0,targets=()=>({})
 const {command,poll,audio}=await controllerLink({
  board,targets:previewTargets,
  canvases:id=>[editor?.target(id),...(view?.layout?.targets(id)??[])],
  release(){mapping.reset();controls.reset()},
  update(next,previous,op){
   state=next
   if(op==='workspace')workspaceRevision++
   if(op==='workspace'||op==='configure')syncMapping(op==='workspace')
   if(op==='workspace'&&view?.session){view.abort.abort();return}
   for(const fn of listeners){
    try{fn(state,previous)}catch(e){console.error(e)}
   }
  }
 })
 await command('poll')
 let chrome,view,changing=false,editor,saving=false
 // Include unsettled faders when opening the node editor during a drag.
 const draft=composition(()=>{
  const {graph,moduleValues}=state
  if(!usesLocalInputs(graph.video)||!Object.keys(moduleValues).some(k=>k.startsWith('inputs:')))return graph
  const nodes=graph.video.nodes.map(n=>{
   const slots=mixSlots(n,moduleValues)
   return slots&&slots!==n.settings.slots?{...n,settings:{...n.settings,slots}}:n
  })
  return {...graph,video:{...graph.video,nodes}}
 },catalog)
 let modules
 const moduleScope=new AbortController()
 window.addEventListener('pagehide',()=>moduleScope.abort(),{once:true})
 const settings=id=>settingsFor(catalog.find(m=>m.id===id),state.graph)
 function previewTargets(request=true){
  const main={...targets(),...editor?.targets(request)}
  if(!chrome?.active())return {...view?.layout?.requests(true),...main}
  return {...view?.layout?.requests(),...view?.previews?.(),...main}
 }
 const moduleFor=spec=>!spec&&state.graph.channels?import('./workspace-host.mjs'):loadAddon(spec)
 const {configure,saveLayout,saveGrid,saveDraft,saveMixInputs,flushConfiguration}=configuration({
  read:()=>state.graph,workspace:()=>workspaceRevision,validate:g=>validate(g,catalog),save:g=>host.graph(g),
  activate:g=>command('configure',g),mount
 })
 async function applyDecks(next){
  if(changing)throw Error('構成を変更中です')
  changing=true
  try{
   await configure(next,true)
   board.clearCell()
  }finally{changing=false;chrome.refresh()}
 }
 async function mount(){
  view?.abort.abort()
  const id=state.graph.ui,spec=catalog.find(m=>m.id===id&&m.kind==='ui')
  const module=await moduleFor(spec)
  const current=view={id,module,abort:new AbortController()}
  modules??=performanceModules({...sdk,signal:moduleScope.signal,notice:chrome.links.notice,get state(){return state}})
  await activateView(current,{sdk,chrome,spec,modules,saveLayout,saveGrid})
 }
 async function switchView(id,options){
  if(changing)return false
  changing=true
  try{
   await sdk.flush()
   const before=state.graph
   let next=structuredClone(before)
   if(view?.id!==id&&view?.module.releaseGraph)next=view.module.releaseGraph(next)
   next.ui=id
   if(options)next.options={...next.options,[id]:options}
   const spec=catalog.find(m=>m.id===id&&m.kind==='ui')
   if(!spec)throw Error('操作画面が見つかりません')
   const config=settingsFor(spec,next)
   if(!next.channels&&config.deckCount!==undefined){
    const count=config.deckCount
    if(spec.workspace==='standard')next.inputs=[config.left,config.right]
    if(next.inputs.some(d=>next.decks.indexOf(d)>=count))next.inputs=next.decks.slice(0,2)
    next=resize(next,count)
   }
   const removed=before.decks.filter(d=>!next.decks.includes(d)&&state.deck[d].id)
   const reroute=String(next.inputs)!==String(before.inputs)&&before.inputs.some(d=>state.deck[d]?.onAir)||
    !next.channels&&view?.module.changesOutput?.(before,config,state.deck)
   if((removed.length||reroute)&&!await chrome.confirm(removed))return false
   const remount=id!==view?.id||!!options
   if(id!==view?.id){
    const module=await moduleFor(spec)
    if(typeof module.activate!=='function')throw Error(spec.title+' に activate がありません')
   }
   await configure(next,remount,before)
   if(!options)chrome.live()
   return true
  }finally{changing=false;chrome.refresh()}
 }
 let savingTask,inputTimer,inputCommand,inputWrite
 async function flushInputs(){
  clearTimeout(inputTimer)
  await inputCommand
  await inputWrite
  const entries=Object.entries(state.moduleValues??{}).filter(([id])=>id.startsWith('inputs:'))
  if(!entries.length)return
  try{await (inputWrite=saveMixInputs(entries))}finally{inputWrite=null}
 }
 function mixInput(id,key,field,value){
  clearTimeout(inputTimer)
  const revision=workspaceRevision
  const task=command('mixInput',{id,key,field,value})
  inputCommand=task
  task.catch(e=>chrome.links.notice(e.message)).finally(()=>{
   if(revision!==workspaceRevision||task!==inputCommand)return
   inputCommand=null
   inputTimer=setTimeout(()=>flushInputs().catch(e=>chrome.links.notice(e.message)),field==='opacity'?180:0)
  })
  return task
 }
 async function flushView(){await flushInputs();await view?.session?.flush();await view?.layout?.flush();await view?.hooks?.flush?.()}
 function finishEditing(save){
  if(savingTask)return savingTask
  savingTask=commitDraft(save).finally(()=>savingTask=null)
  return savingTask
 }
 async function commitDraft(save){
  if(saving)throw Error('構成を保存中です')
  const layout=view?.layout
  if(!save){
   draft.reset()
   if(layout?.editing)layout.complete(false)
   editor?.refresh()
   return
  }
  saving=true
  document.querySelector('main').inert=true
  document.querySelector('#pageBar').inert=true
  try{
   await flushView()
   await saveDraft(draft,layout,()=>state.mix)
   chrome.links.notice('構成を保存しました')
  }catch(error){
   // A failed mount replaces the view even after restoring the live graph.
   if(layout?.editing&&view?.layout&&view.layout!==layout)
    view.layout.resumeDraft(layout.captureDraft())
   throw error
  }finally{
   saving=false;document.querySelector('main').inert=false
   document.querySelector('#pageBar').inert=false
   chrome.refresh();editor?.refresh()
  }
 }
 const matrix=()=>view?.layout?.matrix??view?.session?.matrix
 const edits=editHistory(()=>state.graph,configure)
 const {controls,crossfade,midi,mapping,activity,tempo,syncMapping}=controllerInput({
  read:()=>state,command,listeners,links:()=>chrome?.links,duration:settings(state.graph.mixer).duration??1000,
  resetWorkspace(){modules?.clear();draft.reset();edits.clear()}
 })
 const sdk={
  edits,midiActivity:activity,
  data:createData(()=>chrome?.links.assets()??[]),
  clock:tempo.api,
  controls:controls.api,
  draft,
  openVideo(id){document.querySelector('nav button[data-v=nodes]').click();editor?.select(id)},
  showNodes(active){editor?.show(active)},
  draftPages:()=>view?.layout?.draftPages()??'',
  moduleReferences:(id,monitors)=>view?.layout?.references(id,monitors)??[],
  draftChanged:()=>editor?.mark(),
  components,mixInput,
  audio,
  midi,mapping,openMapping:()=>editMidi(sdk,chrome.links.notice),
  legacyMidiConflict:(port,code)=>chrome.links.conflict(port,code)||
   !!modelFor(state.graph).binding?.(state.graph,JSON.stringify([port,code])),
  inputReady:()=>!saving&&!changing&&!view?.layout?.editing&&!view?.session?.dialogOpen&&!document.querySelector('dialog[open]:not(#modal)'),
  escapeTools:()=>view?.session?.escape(),
  backgroundColumns:()=>{
   const opt=matrix()?.options
   return opt?.trigger&&opt.backgroundKeys?Math.min(9,opt.columns):0
  },
  shortcuts:opts=>shortcuts({...opts,inputs:state.graph.inputs,
   fade:routingInfo(state.graph).fade,
   columns:sdk.backgroundColumns()||(view?.layout?.clipsVisible()&&matrix()?.options.trigger?Math.min(9,matrix().columns.length):0),
   background:!!sdk.backgroundColumns()}),
  focusedPanel:()=>view?.layout?.focusedPanel(),
  search:()=>view?.layout?.search(),
  clipsVisible:()=>!!view?.layout?.clipsVisible(),
  backgroundMidi:()=>!!matrix()?.options.backgroundMidi&&!state.graph.disabled.includes('midi'),
  fireColumn:index=>matrix()?.fire(index),
  needsLoadConfirmation:d=>protectLoad(state.deck,d,state.graph.channels),
  checkWorkspace:settings=>command('checkWorkspace',settings.graph??defaults()),
  workspaceImpact:(settings,previous)=>outputImpact(state,settings.graph??defaults(),{workspace:true,settings,previous}),
  templates:workspaceTemplates(catalog).map(([id,title,,,t])=>({id,title,startup:t.startup})),
  newGraph:key=>newGraph(catalog,key),
  crossfade,
  board:board.api,clearBoard:()=>board.clear(),
  get state(){return state},catalog,command:(op,value,d)=>op==='fx'?controls.fx(value,d):command(op,value,d),
  library:Object.fromEntries(['init','onNotice','onAvailability','onExternal','onChange','choose','scan','drop','folder','device','onDevice'].map(k=>[k,host[k]])),
  resize,settings,fields,settingControl,parseOptions,routingInfo,
  initialSettings:spec=>settingsFor(spec,state.graph,{}),
  hasPages:()=>!!view?.layout?.pages,
  hasLayout:()=>!!view?.layout,
  editing:()=>view?.layout?.editing||draft.dirty,
  finishEditing,
  async flush(){await savingTask;await flushView();await flushConfiguration()},
  refresh(){if(changing)return;view?.session?.refresh();view?.hooks?.refresh?.();view?.layout?.refresh()},
  suspendLayout:()=>view?.layout?.suspend(true),restoreLayout:()=>view?.layout?.restore(),
  switchUI:switchView,
  subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
  previews(fn){targets=fn},
  configure(graph){
   const topology=g=>g.channels?.map(c=>[c.deck,c.bus,c.name])
   const remount=!changing&&graph.channels&&(graph.mixer!==state.graph.mixer||graph.ui!==state.graph.ui||
    !sameData(topology(graph),topology(state.graph)))
   return remount?applyDecks(graph):configure(graph)
  },

 }
 sdk.openPackages=packageManager(sdk,()=>view?.layout,msg=>chrome?.links.notice(msg),()=>chrome?.links.refreshAddons())
 window.vj=Object.freeze(sdk)
 chrome=await shell(sdk)
 editor=nodeEditor(sdk,chrome.links.notice)
 let resolving=false
 window.addEventListener('beforeunload',e=>{
  if(!sdk.editing()&&!saving)return
  e.preventDefault();e.returnValue=false
  if(resolving||saving)return
  resolving=true
  chrome.links.resolveDraft().then(ok=>{if(ok)window.close()}).finally(()=>resolving=false)
 })
 deckManager(sdk,applyDecks,chrome.links.notice)
 const syncBoard=()=>board.sync(state,chrome.links.asset)
 sdk.subscribe(syncBoard);syncBoard()
 try{await mount()}
 catch(error){
  view?.abort.abort()
  view=null
  const slot=document.querySelector('#performance')
  chrome.links.notice('操作画面を開けません。左上の構成名から別の画面を選択してください。　'+error.message)
  slot.textContent='操作画面を開けません。　'+error.message
 }
 chrome.refresh()
 const issues=extensionIssues(state.graph,catalog)
 const warning=issues.length?'診断で設定を確認してください　'+issues[0].message:state.warning||catalogError
 if(warning){
  const p=document.createElement('button')
  p.textContent=warning+'　×'
  p.style.cssText='position:fixed;bottom:38px;left:20px;z-index:100;color:#ffcf79'
  p.onclick=()=>p.remove();document.body.append(p)
 }
 assistantController(sdk,chrome,()=>view?.layout,()=>workspaceRevision)
 document.body.dataset.ready='true'
 poll()
 startUpdates(sdk)
}
connect().catch(error=>{
 console.error(error)
 const text=document.createElement('p')
 text.textContent='操作画面を開けません　'+error.message
 const retry=document.createElement('button')
 retry.textContent='再読み込み'
 retry.onclick=()=>location.reload()
 document.body.replaceChildren(text,retry)
})
