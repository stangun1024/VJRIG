import {tick} from './shared.mjs'

export function activate(ctx){
 const r=ctx.root,fade=ctx.sdk.crossfade
 r.className='fader'
 r.innerHTML='<div class="line"><b></b><input type="range" aria-label="クロスフェーダー" min="0" max="100"><b></b></div><div class="line"><button>CUT</button><button>AUTO</button><select aria-label="フェード時間"></select></div>'
 const [left,right]=r.querySelectorAll('b'),[cut,auto]=r.querySelectorAll('button')
 const duration=r.querySelector('select'),slider=r.querySelector('input')
 for(const ms of [500,1000,2000,4000])duration.add(new Option((ms/1000).toFixed(1)+' s',String(ms)))
 const reason=document.createElement('button')
 reason.textContent='全段合成中 · デッキ管理で A/B に変更'
 reason.onclick=()=>ctx.links.manageDecks()
 reason.style.cssText='color:#c9baff;font-size:11px'
 r.prepend(reason)
 const failed=e=>ctx.links.notice(e.message)
 duration.onchange=()=>fade.setDuration(+duration.value)
 slider.dataset.control='/vj/set/mixer/crossfade'
 cut.dataset.control='/vj/cmd/mixer/cut'
 auto.dataset.control='/vj/cmd/mixer/auto'
 slider.oninput=()=>ctx.sdk.controls.dispatch(slider.dataset.control,+slider.value/100).catch(failed)
 for(const btn of [cut,auto])btn.onclick=()=>ctx.sdk.controls.dispatch(btn.dataset.control).catch(failed)
 tick(ctx,({graph,mix})=>{
  const info=ctx.sdk.routingInfo(graph),stack=!info.fade
  if(stack)reason.textContent=info.modes?.ab?'全段合成中 · デッキ管理で A/B に変更':info.title+' · フェーダーなし'
  reason.hidden=!stack
  slider.parentElement.hidden=!!stack
  slider.disabled=cut.disabled=auto.disabled=!!stack
  slider.title=stack?reason.textContent:''
  left.textContent=graph.channels?'A':graph.inputs[0].toUpperCase()
  right.textContent=graph.channels?'B':graph.inputs[1]?.toUpperCase()??'—'
  if(!slider.matches(':active'))slider.value=mix
  duration.value=fade.duration
 })
}
