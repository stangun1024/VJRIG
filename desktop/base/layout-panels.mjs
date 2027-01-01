import {moduleAt} from './composition.mjs'
import {sameData} from './state-changes.mjs'
import {previewPlan} from './node-preview.mjs'
import {make,button} from './layout-grid.mjs'
import {panels} from './layout-tree.mjs'
import {mountWidget,detachWidget} from './layout-widget.mjs'

// Keep live meters and faders unless the corresponding settings were edited.
function editSDK(sdk,graph){
 const overrides=[]
 for(const [prefix,nodes] of [['node:',graph.video?.nodes??[]],['layer:',graph.layers]]){
  for(const node of nodes){
   const id=prefix+node.id,live=moduleAt(sdk.state.graph,id)
   if(!sameData(live?.settings,node.settings))overrides.push(id,'inputs:'+id)
  }
 }
 return {
  __proto__:sdk,
  modules:{acquire:sdk.modules.preview},
  get state(){
   const state=sdk.state
   if(!overrides.length)return {...state,graph}
   const moduleValues={...state.moduleValues}
   for(const key of overrides)delete moduleValues[key]
   return {...state,graph,moduleValues}
  }
 }
}

export function layoutPanels({sdk,links,specs,title,clipsVisible,changed,checkClips,state}){
 let instances=[],draftSDK,previewKey
 const usesModule=spec=>spec.id==='dock.module'||spec.service
 function prepare(tree){
  const show=tree&&panels(tree).some(p=>usesModule(specs.get(p.addon)))
  draftSDK=show?editSDK(sdk,sdk.draft.graph()):null
  const plan=draftSDK&&sdk.draft.processing?previewPlan(draftSDK.state.graph,sdk.catalog):null
  const key=plan?JSON.stringify(plan):undefined
  if(key===previewKey)return
  previewKey=key
  sdk.command('previewGraph',plan).catch(e=>{
   if(key===previewKey)links.notice(e.message)
  })
 }
 function release(inst){
  inst.abort.abort()
  inst.popup?.close()
 }
 function dispose(keepWindows=false){
  const {tree,pages,editing}=state()
  // A detached widget belongs to its original page even when another page is active.
  const current=keepWindows&&tree?new Map(panels(tree).map(p=>[p.id,p.addon])):null
  instances=instances.filter(inst=>{
   const ownPage=inst.page===pages?.current
   // A running controller stays connected during a page switch. Retain just
   // its widget, never the old page or any of its preview surfaces.
   if(keepWindows&&!inst.popup&&!inst.spec.blocked&&(!pages||pages.has(inst.page))&&
      (!ownPage||current?.get(inst.id)===inst.spec.id)&&inst.hooks?.keepRunning?.()){
    inst.node.remove()
    inst.parked=true;inst.body=null
    return true
   }
   if(keepWindows&&inst.popup&&!inst.popup.closed&&(!pages||pages.has(inst.page))&&
      (!ownPage||editing||current?.get(inst.id)===inst.spec.id)){
    inst.back?.remove()
    inst.body=null
    return true
   }
   release(inst)
   return false
  })
 }
 function panelBody(panel){
  const {source,fixed,editing,pages}=state()
  const spec=specs.get(panel.addon)
  const body=make('div','dk-body')
  body.toggleAttribute('data-preview-off',panel.preview===false)
  body.dataset.addon=panel.addon;body.dataset.panelId=panel.id
  body.dataset.behavior=spec.behavior??'reference'
  const el=source?.nodes[panel.addon]
  if(spec.missing)body.textContent=spec.title+'　登録を戻すか、配置編集でパネルを入れ替えてください。'
  else if(spec.blocked)body.textContent=spec.title+' は無効です'
  else if(spec.native){
   if(el)body.append(el)
   else if(!fixed)body.textContent='現在の構成では非表示です'
  }else if(!fixed){
   const inst=instances.find(i=>i.spec.id===panel.addon&&(
    i.parked&&(!spec.multiple||i.page===pages?.current&&i.id===panel.id)||i.popup&&i.page===pages?.current&&i.id===panel.id
   ))??mount(panel,spec,body)
   if(inst.parked){
    inst.id=panel.id;inst.page=pages?.current
    inst.parked=false;inst.body=body
    panel.settings=inst.settings
    body.append(inst.node)
   }
   if(inst.popup){
    // Normalizing a stored tree creates new settings objects. Keep the one the
    // live widget is editing so its next change is saved on the owning page.
    panel.settings=inst.settings
    inst.body=body
    body.append(inst.back)
    inst.popup.document.title=title(panel)+' | VJRIG'
   }
   if(!editing||!inst.popup)inst.node.toggleAttribute('data-preview-off',panel.preview===false)
   if(!editing){
    const pop=button('↗',(inst.popup?'別窓を前面に表示　':'別窓に移動　')+title(panel),()=>detach(inst,panel))
    pop.className='dk-pop';pop.dataset.pop=panel.addon
    body.append(pop)
   }
  }
  return body
 }
 function mount(panel,spec,body){
  const {tree,pages,matrix,place}=state()
  const available=instances.some(i=>i.popup&&i.spec.clips)||panels(tree).some(p=>specs.get(p.addon)?.clips&&!specs.get(p.addon).blocked)
  const draft=draftSDK&&usesModule(spec)
  const inst=mountWidget(panel,spec,body,{
   sdk:draft?draftSDK:sdk,draftPreview:draft&&!!previewKey,links,page:pages?.current,tree,available,clipsVisible,
   matrix,place,
   change:changed
  })
  instances.push(inst)
  return inst
 }
 function detach(inst,panel){
  detachWidget(inst,panel,{sdk,links,title,checkClips,release:widget=>discard(i=>i===widget)})
 }
 function discard(matches){
  instances=instances.filter(inst=>{
   if(!matches(inst))return true
   release(inst)
   return false
  })
 }
 return {panelBody,mount,prepare,dispose,discard,get instances(){return instances}}
}
