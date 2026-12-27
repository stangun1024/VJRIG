import {usesMixNodes} from '../sdk.mjs'
import {tick} from './shared.mjs'

export function activate(ctx){
 const r=ctx.root,fade=ctx.sdk.crossfade
 r.className='fader'
 r.innerHTML='<div class="line"><b></b><input type="range" aria-label="クロスフェーダー" min="0" max="100"><b></b></div><div class="line"><button>CUT</button><button>AUTO</button><select aria-label="フェード時間"></select></div>'
 const [left,right]=r.querySelectorAll('b'),[cut,auto]=r.querySelectorAll('button')
 const duration=r.querySelector('select'),slider=r.querySelector('input')
 for(const ms of [500,1000,2000,4000])duration.add(new Option((ms/1000).toFixed(1)+' s',String(ms)))
 const reason=document.createElement('button')
 const target=document.createElement('select')
 target.setAttribute('aria-label','操作する A/B MIX')
 target.onchange=()=>{ctx.change({fader:target.value});refresh(ctx.sdk.state)}
 slider.parentElement.prepend(target)
 reason.onclick=()=>ctx.sdk.openVideo('program')
 reason.style.cssText='color:#c9baff;font-size:11px'
 r.prepend(reason)
 const failed=e=>ctx.links.notice(e.message)
 duration.onchange=()=>fade.setDuration(+duration.value)
 let last
 slider.oninput=()=>ctx.sdk.controls.dispatch(slider.dataset.control,+slider.value/100).catch(failed)
 for(const btn of [cut,auto])btn.onclick=()=>ctx.sdk.controls.dispatch(btn.dataset.control).catch(failed)
 function refresh({graph,mix,moduleValues}){
  const info=ctx.sdk.routingInfo(graph)
  const nodes=usesMixNodes(graph.video)?graph.video.nodes.filter(n=>n.addon==='video.blend'):[]
  if(last!==graph){
   last=graph
   target.replaceChildren(new Option('メイン',''),...nodes.map(n=>new Option(n.name,n.id)))
   if(ctx.settings.fader&&!nodes.some(n=>n.id===ctx.settings.fader))target.add(new Option('接続先なし',ctx.settings.fader))
   target.value=ctx.settings.fader??''
  }
  const n=nodes.find(n=>n.id===target.value)
  const stack=!info.fade||!!target.value&&!n
  target.hidden=nodes.length<2&&!target.value
  const path=n?'mixer/'+n.id+'/':'mixer/'
  slider.dataset.control='/vj/set/'+path+'crossfade'
  cut.dataset.control='/vj/cmd/'+path+'cut'
  auto.dataset.control='/vj/cmd/'+path+'auto'
  if(n)mix=moduleValues?.['node:'+n.id]??n.settings.amount
  reason.textContent='A/B MIX を追加 ↗'
  reason.hidden=info.fade
  slider.parentElement.hidden=!info.fade
  slider.disabled=cut.disabled=auto.disabled=stack
  slider.title=n?.name??info.title
  left.textContent=graph.channels?'A':graph.inputs[0].toUpperCase()
  right.textContent=graph.channels?'B':graph.inputs[1]?.toUpperCase()??'—'
  if(!slider.matches(':active'))slider.value=mix
  duration.value=fade.duration
 }
 tick(ctx,refresh)
}
