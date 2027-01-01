import {material} from './material.mjs'
import {esc,clock} from './shared.mjs'
export function activate(ctx){
 const {root:r,links}=ctx
 r.innerHTML='<div class="line"><select aria-label="キューの参照先"></select><strong></strong><button>＋ キュー</button></div><div class="cue-list"></div>'
 const list=r.querySelector('.cue-list'),add=r.querySelector('button')
 return material(ctx,(x,id)=>{
  add.disabled=!x
  add.onclick=()=>links.edit(x.id,'cue')
  r.querySelector('strong').textContent='キュー '+(x?.cues.length??0)
  list.innerHTML=(x?.cues??[]).slice().sort((a,b)=>a.pos-b.pos).map(c=>
   '<div class="line"><button data-cue="'+c.id+'" class="'+(c.id===id?'on':'')+'">'+clock(c.pos)+'　'+(c.approved?'':'未承認 · ')+esc(c.name)+'</button><button data-edit="'+c.id+'">編集</button></div>').join('')||'<small>キューなし</small>'
  list.oncontextmenu=e=>{
   const b=e.target.closest('.line')?.querySelector('[data-cue]')
   if(b)links.menus.asset(e,x.id,+b.dataset.cue)
  }
  list.onclick=e=>{
   const data=e.target.dataset
   if(data.edit)links.edit(x.id,'cue',+data.edit)
   if(data.cue)links.select(x.id,+data.cue===id?null:+data.cue)
  }
 })
}
