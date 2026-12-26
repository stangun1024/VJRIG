import {connect,tick,command,clock,esc} from './shared.mjs'
export function activate(ctx){
 const r=ctx.root
 r.innerHTML='<div class="line"><small title="Shift ＋ クリックで削除">右クリックで編集</small></div><div class="pads"></div>'
 const target=connect(ctx),pads=r.querySelector('.pads')
 let key
 pads.oncontextmenu=e=>ctx.links.menus.deck(e,target(),+e.target.closest('button')?.dataset.slot)
 pads.onclick=e=>{
  const slot=+e.target.closest('button')?.dataset.slot,d=target(),a=ctx.sdk.state.deck[d]
  if(!slot||!a?.id)return
  const cue=ctx.links.asset(a.id)?.cues.find(c=>c.slot===slot)
  if(e.shiftKey||!cue)ctx.links.pad(d,slot,e.shiftKey)
  else if(cue.approved)command(ctx,'play',cue,d)
  else ctx.links.notice('未承認のキューです')
 }
 tick(ctx,state=>{
  const d=target(),a=state.deck[d],x=a?.id&&ctx.links.asset(a.id)
  const next=[d,a?.id,x?.revision].join()
  if(key===next)return
  key=next
  pads.innerHTML=Array.from({length:ctx.settings.count===4?4:8},(_,i)=>{
   const c=x?.cues?.find(c=>c.slot===i+1)
   return '<button '+(x?'':'disabled')+' data-slot="'+(i+1)+'" title="'+esc(c?.name??'現在位置を登録')+'">'+(i+1)+' · '+(c?.approved?clock(c.pos):c?'未承認':'＋')+'</button>'
  }).join('')
 })
}
