import {usesMixNodes} from '../sdk.mjs'
import {monitor,colors,icon,num} from './view.mjs'
import {monitorStatus,mixedRows} from './model.mjs'
import {panel} from './panel.mjs'

export function activate(ctx){
 const {matrix,sdk}=ctx
 const {inputs,indices,files,data,position}=matrix
 const {$,watch}=panel(ctx,()=>'<div class="rack sources"><span>'+icon('output')+' SOURCE</span>'+
  [...indices].reverse().map(monitor).join('')+'</div>')
 const monitors=indices.map(i=>{
  const el=$('[data-monitor="'+i+'"]')
  el.style.setProperty('--tone',colors[i%colors.length])
  el.onclick=()=>matrix.select(i)
  el.oncontextmenu=e=>sdk.menus.deck(e,inputs[i])
  ctx.preview(el.querySelector('canvas'),()=>inputs[i])
  return {el,canvas:el.querySelector('canvas'),status:el.querySelector('b'),transport:el.querySelector('em'),label:el.querySelector('span')}
 })
 function paintMonitor(i,a,effective,black){
  const m=monitors[i],file=files.get(a.id)
  const flashing=sdk.board.read('matrix:fx')?.['flash.'+i]&&a.onAir
  const info=monitorStatus(data,effective,i,a,black,file?.photo,usesMixNodes(sdk.state.graph.video)?null:position())
  const {transport,air,reason}=info,status=flashing?'FLASH':info.status
  const bus=usesMixNodes(sdk.state.graph.video)||position()===null?'':(data.channels?({common:'共通',off:'未接続'}[data.channels[i].bus]??data.channels[i].bus):i<3?'A':'B')+' · '
  const label=a.id?(a.region?a.region.name+' · ':'')+(file?.name??'素材 '+a.id):'未ロード'
  const title='L'+num(i+1)+'　'+bus+label+'　'+status+' '+transport+(air&&reason?'（MATRIX '+reason+'）':'')
  if(m.el.title===title)return
  m.el.title=title;m.el.setAttribute('aria-label',title)
  m.el.classList.toggle('air',!!air)
  m.el.classList.toggle('loaded',!!a.id)
  m.canvas.hidden=!a.id
  m.status.textContent=status;m.transport.textContent=transport
  m.label.textContent=bus+label
 }
 watch(()=>{
  const effective=mixedRows(data,inputs.length)
  for(const i of indices){
   monitors[i].el.classList.toggle('selected',matrix.selected()===i)
   if(!matrix.pending)paintMonitor(i,sdk.state.deck[inputs[i]],effective,sdk.state.fx.black)
  }
 })
}

export {pairedGrid as grid} from './paired.mjs'
