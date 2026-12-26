import {groupMuted} from './model.mjs'
import {colors,mixer,icon} from './view.mjs'
import {panel,slider} from './panel.mjs'

export function activate(ctx){
 const {matrix}=ctx
 const {inputs,indices,data}=matrix,{rows}=data
 const {all,watch}=panel(ctx,()=>'<div class="rack layers"><span>'+icon('layers')+' LAYERS</span>'+
  [...indices].reverse().map(i=>mixer(i,inputs[i])).join('')+'</div>')
 const mixers=all('.mixer').reverse()
 for(const i of indices){
  const el=mixers[i]
  el.dataset.index=i
  const channel=data.channels?.[i]
  if(channel){
   const name=channel.name||'DECK '+inputs[i].toUpperCase()
   el.querySelector('.pick span').textContent=name
   el.querySelector('.pick').title=inputs[i].toUpperCase()+' · '+name+(channel.bus?' · '+channel.bus:'')
  }
  el.style.setProperty('--tone',colors[i%colors.length])
  el.querySelector('.pick').onclick=()=>matrix.select(i)
  for(const b of el.querySelectorAll('[data-flag]'))b.onclick=()=>matrix.dispatch(b.dataset.flag+'.'+i)
  el.querySelector('input').oninput=e=>matrix.set(i,'opacity',+e.target.value)
  el.querySelector('select').oninput=e=>matrix.set(i,'blend',e.target.value)
 }
 function paintRow(i){
  const row=rows[i],strip=mixers[i]
  strip.querySelector('select').value=row.blend
  for(const b of strip.querySelectorAll('[data-flag]')){
   const on=row[b.dataset.flag]
   b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)
  }
  slider(strip.querySelector('input'),row.opacity)
  strip.querySelector('output').textContent=row.opacity+'%'
 }
 watch(()=>{
  for(const i of indices){
   const el=mixers[i],row=rows[i]
   const signature=[row.opacity,row.blend,row.mute,row.solo].join()
   if(el.dataset.mix!==signature){paintRow(i);el.dataset.mix=signature}
   el.classList.toggle('selected',matrix.selected()===i)
   el.classList.toggle('groupMuted',groupMuted(data,i))
  }
 })
}
