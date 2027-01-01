import {loadAddon,reportPackage} from '../addons/catalog.mjs'
import {resolveDeck} from './bindings.mjs'
import {panels} from './layout-tree.mjs'
import {make,button} from './layout-grid.mjs'

const css=new URL('../addons/docks/panel.css',import.meta.url).href
export function mountWidget(panel,spec,body,{sdk,draftPreview,links,page,matrix,place,tree,available,clipsVisible,change}){
 const node=make('div','dk-widget'),shadow=node.attachShadow({mode:'open'})
 const style=make('link'),root=make('section')
 style.rel='stylesheet';style.href=css
 shadow.append(style,root);body.append(node)
 const abort=new AbortController(),{signal}=abort
 const scope=sdk.components.lifecycle(signal,e=>links.notice(e.message))
 const inst={node,body,abort,previews:[],spec,id:panel.id,page,settings:panel.settings}
 const ctx={id:panel.id,addon:panel.addon,behavior:spec.behavior,root,sdk,links,signal,settings:panel.settings,matrix,
  place:available&&place?(slot=>clipsVisible()?place(slot):links.notice('クリップマトリクスのタブを開いてください')):undefined,
  change(patch){
   if(signal.aborted)return
   Object.assign(panel.settings,patch)
   change(inst)
  },
  resolve(target){return resolveDeck(target,sdk.state,matrix)},
  browsers:panels(tree).filter(p=>p.addon==='dock.browser').map((p,i)=>({id:p.id,title:p.title||'ブラウザ '+(i+1)})),
  subscribe(fn){
   const off=sdk.subscribe(fn)
   signal.addEventListener('abort',off,{once:true})
   return off
  },
  preview(canvas,target){
   inst.previews.push({canvas,target:draftPreview?()=>{
    const id=target()
    return id?.startsWith('video:')&&id.endsWith('.out')?'draft:'+id.slice(6,-4):id
   }:target})
  }
 }
 loadAddon(spec).then(async mod=>{
  if(signal.aborted)return
  inst.hooks=await mod.activate(ctx)
  scope.own(()=>inst.hooks?.dispose?.())
  scope.activate()
  inst.ready=!signal.aborted
 }).catch(e=>{
  if(signal.aborted)return
  abort.abort();reportPackage(spec,e);root.textContent='パネルを開けません　'+e.message
 })
 return inst
}

export function detachWidget(inst,panel,{sdk,links,title,release,checkClips}){
 if(inst.popup&&!inst.popup.closed){inst.popup.focus();return}
 const win=window.open(new URL('../dock.html',import.meta.url).href,'_blank','width=580,height=380')
 if(!win)return links.notice('別窓を開けません')
 inst.popup=win
 function labelAction(label){
  const pop=inst.body?.querySelector('.dk-pop')
  if(pop){pop.title=label+'　'+title(panel);pop.setAttribute('aria-label',pop.title)}
 }
 labelAction('別窓を前面に表示')
 const back=inst.back=button('元に戻す　'+title(panel),'元に戻す',()=>win.close())
 back.className='dk-back'
 function returned(){
  if(inst.popup!==win||inst.abort.signal.aborted)return
  inst.popup=null;inst.back=null;back.remove()
  if(inst.body){
   inst.body.prepend(inst.node)
   labelAction('別窓に移動')
  }
  else{
   if(!inst.spec.blocked&&inst.hooks?.keepRunning?.()){
    inst.node.remove();inst.parked=true;return
   }
   // No hidden DOM is kept for the owner. Recreate it on the next visit.
   release(inst)
  }
  checkClips()
 }
 const attach=()=>{
  if(inst.abort.signal.aborted)return
  if(win.closed)return returned()
  if(!win.document.body||win.location.href==='about:blank'){setTimeout(attach,30);return}
  win.document.title=title(panel)+' | VJRIG'
  win.document.body.append(inst.node)
  win.addEventListener('keydown',links.handleKey,{signal:inst.abort.signal})
  win.addEventListener('blur',()=>sdk.session?.matrix.live?.release(),{signal:inst.abort.signal})
  win.addEventListener('keyup',e=>{if(e.key==='Shift')document.body.classList.remove('erase')},{signal:inst.abort.signal})
  inst.body?.append(back)
  win.addEventListener('pagehide',returned,{once:true})
 }
 attach()
}
