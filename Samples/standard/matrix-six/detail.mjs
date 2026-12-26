import {detail,controls,colors,time,icon} from './view.mjs'
import {panel,slider} from './panel.mjs'

export function activate(ctx){
 const {matrix,sdk}=ctx
 const {inputs,files,data:{rows}}=matrix
 const {$,all,button,watch}=panel(ctx,detail)
 for(const b of all('#detail [data-act]'))b.onclick=()=>matrix.action(b.dataset.act)
 for(const el of all('#detail input'))el.oninput=()=>{
  const i=matrix.selected(),d=inputs[i]
  if(el.id==='seek')return matrix.run(()=>sdk.command('seek',+el.value,d))
  if(el.id==='rate')return matrix.run(()=>sdk.command('tempo',{percent:+el.value-100,range:100},d))
  matrix.set(i,el.dataset.fx,+el.value)
 }
 watch(()=>{
  const {deck}=sdk.state,selected=matrix.selected(),i=selected
  $('#detail').style.setProperty('--tone',colors[i%colors.length])
  $('#deckName').textContent='DECK '+inputs[i].toUpperCase()
  for(const [key,,,,unit] of controls){
   const el=$('[data-fx="'+key+'"]')
   slider(el,rows[i][key]);el.nextElementSibling.textContent=rows[i][key]+unit
  }
  button('mirror').classList.toggle('on',rows[i].mirror)
  const a=deck[inputs[selected]],x=files.get(a.id)
  $('#asset').textContent=(a.region?'CUE '+a.region.name+' · ':'')+(x?.name??'未ロード')
  $('#pos').textContent=time(a.pos)
  const seek=$('#seek')
  seek.max=x?.len||1;slider(seek,a.pos)
  seek.disabled=!a.id||!!a.lock&&a.onAir
  for(const k of ['play','home','loop'])button(k).disabled=!a.id
  if(button('play').dataset.state!==String(a.playing)){
   button('play').dataset.state=a.playing
   button('play').innerHTML=icon(a.playing?'pause':'play')
  }
  button('loop').classList.toggle('on',a.loop)
  slider($('#rate'),Math.round(a.rate*100))
  $('.rate output').textContent=a.rate.toFixed(2)+'×'
 })
}
