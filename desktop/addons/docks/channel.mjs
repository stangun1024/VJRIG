import {usesLocalInputs,controls} from '../sdk.mjs'
import {tick} from './shared.mjs'

export function activate(ctx){
 const {matrix,root}=ctx
 const local=usesLocalInputs(ctx.sdk.state.graph.video)
 const ranges=local?controls:[['opacity','不透明度',0,100,'%'],...controls]
 root.innerHTML='<div class="line"><select aria-label="対象レイヤー"></select><strong></strong></div>'+
  '<div class="line">'+(local?'':'<button data-key="mute">ミュート</button><button data-key="solo">ソロ</button>')+'<button data-key="mirror">ミラー</button></div>'+
  ranges.map(([key,label,min,max])=>'<label class="line">'+label+'<input type="range" min="'+min+'" max="'+max+'" data-key="'+key+'"><output></output></label>').join('')
 const select=root.querySelector('select'),label=root.querySelector('strong')
 select.add(new Option('選択段に追従','follow'))
 matrix.inputs.forEach((d,i)=>select.add(new Option('固定 L'+(i+1)+' · '+d.toUpperCase(),String(i))))
 select.value=ctx.settings.deck?String(matrix.inputs.indexOf(ctx.settings.deck)):ctx.settings.row??'follow'
 const index=()=>select.value==='follow'?matrix.selected():Number(select.value)
 select.onchange=()=>ctx.change({row:select.value,deck:matrix.inputs[Number(select.value)]??null})
 const buttons=root.querySelectorAll('button'),sliders=root.querySelectorAll('input')
 for(const b of buttons)b.onclick=()=>{
  const i=index(),key=b.dataset.key
  if(select.value)matrix.set(i,key,!matrix.row(i)[key])
 }
 for(const s of sliders)s.oninput=()=>{if(select.value)matrix.set(index(),s.dataset.key,+s.value)}
 tick(ctx,()=>{
  if(!select.value){label.textContent='対象段なし';return}
  const i=index(),row=matrix.row(i)
  label.textContent='L'+(i+1)+' · '+matrix.inputs[i].toUpperCase()
  for(const b of buttons)b.classList.toggle('on',!!row[b.dataset.key])
  sliders.forEach((s,j)=>{
   const value=row[s.dataset.key]
   if(+s.value!==value)s.value=value
   s.nextElementSibling.value=value+ranges[j][4]
  })
 })
}
