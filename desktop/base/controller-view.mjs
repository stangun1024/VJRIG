import {activate as workspace} from './workspace-host.mjs'
import {modelFor} from './channel-model.mjs'
import {createLayout} from './layout.mjs'

// Each view owns its subscriptions. Workspace services outlive this scope.
export async function activateView(current,{sdk,chrome,spec,modules,saveLayout,saveGrid}){
 const {id,module,abort:{signal}}=current
 const graph=sdk.state.graph,model=modelFor(graph)
 const presenters=sdk.catalog.filter(m=>m.sessionPresenter&&(!m.templates?.session||m.templates.session===model.sessionKey))
 const clipProvider=presenters.find(m=>m.id===graph.ui)??presenters.find(m=>m.templates?.session===model.sessionKey)??presenters[0]
 const slot=document.getElementById('performance')
 const root=document.createElement('section')
 root.id='performance'
 root.hidden=slot.hidden
 slot.replaceWith(root)
 const scoped=subscribe=>fn=>{
  if(signal.aborted)return ()=>{}
  const off=subscribe(fn)
  signal.addEventListener('abort',off,{once:true})
  return ()=>{signal.removeEventListener('abort',off);off()}
 }
 const library={...sdk.library}
 for(const name of ['onNotice','onChange','onExternal','onAvailability'])library[name]=scoped(sdk.library[name])
 let session
 const api={...sdk,get consolePanels(){return chrome.consolePanels()},
  mountPanel:(id,parent,settings={})=>chrome.mountPanel(id,parent,settings,signal),
  workspace:()=>workspace(api),layoutCSS:new URL('./layout.css',import.meta.url).href,menus:chrome.links.menus,notice:chrome.links.notice,performanceInputReady:chrome.links.inputReady,root,signal,library,get state(){return sdk.state},
  saveLayout,saveGrid,
  assetsChanged:chrome.assetsChanged,subscribe:scoped(sdk.subscribe),previews(fn){current.previews=fn},active:chrome.active,
  layout(adapter){
   if(sdk.state.graph.channels){
    adapter.initial??=adapter.defaults
    adapter.pagePresets??=sdk.catalog.flatMap(m=>{
     const page=m.templates?.page
     if(!page||m.templates.setup?.mixer&&m.templates.setup.mixer!==graph.mixer||m.templates.session&&m.templates.session!==model.sessionKey)return []
     return [[page.id,page.title,options=>m.templates.defaults(api,options),m]]
    })
    if(!adapter.pagePresets.length)adapter.pagePresets.push([id,adapter.name,adapter.defaults])
    if(session)Object.assign(adapter,{matrix:session.matrix,place:clipProvider?session.place:null})
   }
   current.layout=createLayout(api,adapter,chrome.links)
  }}
 api.modules=modules
 api.modules.restore(sdk.state.graph.layouts?.[id]?.instances)
 if(model.session&&(graph.channels||spec?.sessionPresenter)){
  const options=clipProvider?sdk.settings(clipProvider.id):model.options?.(graph)
  session=await model.session(api,options)
  api.session=current.session=session
  if(clipProvider&&(sdk.state.graph.channels||spec!==clipProvider)){
   try{await clipProvider.sessionPresenter(api,session)}
   catch(e){api.notice(clipProvider.title+' の操作パネルを起動できません　'+e.message)}
  }
  const release=()=>session.matrix.live?.release()
  for(const event of ['blur','pagehide'])window.addEventListener(event,release,{signal})
 }
 const hooks=await module.activate(api)
 if(typeof hooks==='function')signal.addEventListener('abort',hooks,{once:true})
 else current.hooks=hooks
}
