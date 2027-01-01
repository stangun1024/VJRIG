import {program} from './view.mjs'
import {panel} from './panel.mjs'

export function activate(ctx){
 const {$,watch}=panel(ctx,program)
 if(!ctx.fixed){
  const nodes=document.createElement('button')
  nodes.textContent='配線 ↗';nodes.onclick=()=>ctx.sdk.openVideo('program')
  $('#signal').parentElement.append(nodes)
 }
 ctx.preview($('#program'),()=>'program')
 $('#program').oncontextmenu=e=>ctx.sdk.menus.deck(e,'program')
 if(!ctx.fixed)$('#program').ondblclick=()=>ctx.links.openScreen('output')
 watch(()=>{
  const {fx}=ctx.sdk.state
  $('#signal').textContent=fx.black?'BLACKOUT':'● PROGRAM'
  $('#signal').classList.toggle('black',fx.black)
 })
}

export {pairedGrid as grid} from './paired.mjs'
