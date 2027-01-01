import {usesMixNodes} from '../sdk.mjs'
import {cross} from './view.mjs'
import {panel,slider} from './panel.mjs'

export function activate(ctx){
 const {matrix}=ctx
 const {inputs,position,data}=matrix
 const {$,button,watch}=panel(ctx,cross)
 for(const key of ['ab','toA','toB'])button(key).onclick=()=>matrix.action(key)
 for(const key of ['master','cross'])$('#'+key).oninput=e=>matrix.dispatch(key,+e.target.value)
 $('#cross').ondblclick=()=>matrix.dispatch('cross',50)
 function paintCross(){
  const enabled=position()!==null
  const toggle=button('ab'),fader=$('#cross')
  toggle.disabled=data.channels?false:inputs.length<=3
  toggle.title=data.channels?'グループの割り当てはデッキ管理から変更できます':toggle.disabled?'4段以上で利用できます':'Aは1〜3段、Bは4段目以降'
  if(usesMixNodes(ctx.sdk.state.graph.video)){
   toggle.textContent='配線 ↗';toggle.title='映像ノードエディターを開く'
   toggle.setAttribute('aria-label',toggle.title)
  }
  toggle.setAttribute('aria-pressed',enabled)
  toggle.classList.toggle('on',enabled)
  fader.disabled=button('toA').disabled=button('toB').disabled=!enabled
  const percent=Math.round(data.cross)
  slider(fader,percent)
  fader.setAttribute('aria-valuetext','A '+(100-percent)+'% / B '+percent+'%')
  button('toA').textContent=enabled?'A '+(100-percent):'A'
  button('toB').textContent=enabled?'B '+percent:'B'
 }
 let last
 watch(()=>{
  const next=[position(),data.master,data.cross].join()
  if(next===last)return
  last=next
  paintCross()
  slider($('#master'),data.master)
  $('.master output').textContent=data.master+'%'
 })
}
