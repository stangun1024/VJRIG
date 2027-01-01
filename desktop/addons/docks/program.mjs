import {tick} from './shared.mjs'

export function activate(ctx){
 const r=ctx.root
 r.innerHTML='<div class="line"><strong>PROGRAM</strong><button>暗転</button><button>拡大</button></div><canvas width="400" height="225"></canvas>'
 const [black,full]=r.querySelectorAll('button')
 const nodes=document.createElement('button')
 nodes.textContent='配線 ↗';nodes.onclick=()=>ctx.sdk.openVideo('program')
 full.after(nodes)
 r.oncontextmenu=e=>ctx.links.menus.deck(e,'program')
 ctx.preview(r.querySelector('canvas'),()=>'program')
 black.dataset.control='/vj/set/fx/black'
 black.onclick=()=>ctx.sdk.controls.toggle(black.dataset.control).catch(e=>ctx.links.notice(e.message))
 full.onclick=()=>ctx.links.openScreen('output')
 tick(ctx,({fx})=>{
  black.classList.toggle('on',fx.black)
  const tag=r.querySelector('strong')
  tag.style.color=fx.black?'#ff8ba6':'#77e5be'
  tag.textContent=fx.black?'● BLACK':'● PROGRAM'
 })
}
