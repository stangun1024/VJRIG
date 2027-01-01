import {connect,tick,command,clock} from './shared.mjs'
export function activate(ctx){
 const r=ctx.root
 r.innerHTML='<div class="line"><strong></strong></div><div class="wavebar"><div></div><input type="range" min="0" step=".001" aria-label="シーク"></div>'
 const target=connect(ctx,[['browser','素材選択']],'left'),seek=r.querySelector('input')
 r.oncontextmenu=e=>{
  const d=target(),picked=ctx.sdk.board.read('browser')
  if(d==='browser')ctx.links.menus.asset(e,picked?.assetId,picked?.cueId)
  else ctx.links.menus.deck(e,d)
 }
 seek.oninput=()=>{
  const d=target(),a=ctx.sdk.state.deck[d]
  if(!seek.disabled&&a?.id&&!(a.lock&&a.onAir))command(ctx,'seek',+seek.value,d)
 }
 let key
 tick(ctx,state=>{
  const d=target(),a=state.deck[d],picked=d==='browser'?ctx.sdk.board.read('browser'):null
  const id=a?.id||picked?.assetId,x=id?ctx.links.asset(id):null
  seek.disabled=!x||!a||a.lock&&a.onAir
  const next=[x?.id,x?.revision].join()
  if(next!==key){
   key=next
   const graph=r.querySelector('.wavebar div')
   graph.innerHTML=x?.wave?.length?ctx.links.wave(x):''
   for(const cue of x?.cues??[])if(cue.approved&&x.len){
    const mark=document.createElement('i')
    mark.style.left=(100*cue.pos/x.len)+'%'
    mark.style.backgroundColor=cue.color
    graph.append(mark)
   }
   seek.max=x?.len||1
  }
  const pos=a?.pos??x?.cues.find(c=>c.id===picked?.cueId)?.pos??0
  seek.value=pos
  r.querySelector('strong').textContent=x?clock(pos)+' / '+clock(x.len)+(!a?' · 参照':seek.disabled?' · ロック':''):'未ロード'
 })
}
