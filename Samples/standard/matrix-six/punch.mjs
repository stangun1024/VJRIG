import {effects} from './live.mjs'
import {colors} from './view.mjs'

export function activate({matrix,root,sdk,signal}){
 const {live,inputs}=matrix
 root.innerHTML='<div class="line"><strong>HOLD FX</strong><small>押している間だけ</small></div><div class="hits"></div>'+
  '<div class="line"><strong>FLASH</strong><small>映像のみ 100%</small></div><div class="hits layers"></div>'
 const [fx,layers]=root.querySelectorAll('.hits')
 function pad(box,key,label,color){
  const b=document.createElement('button')
  b.dataset.hold=key;b.type='button';b.textContent=label
  b.style.setProperty('--pad',color)
  box.append(b)
  let active=false,owner
  function up(){
   if(!active)return
   owner.removeEventListener('blur',up)
   owner.removeEventListener('pagehide',up)
   active=false;live.press(b,null)
  }
  function down(){
   if(active)return
   active=true;live.press(b,key)
   owner=b.ownerDocument.defaultView
   owner.addEventListener('blur',up)
   owner.addEventListener('pagehide',up)
  }
  b.onpointerdown=e=>{
   if(e.button!==0)return
   b.setPointerCapture(e.pointerId);down()
  }
  b.onlostpointercapture=b.onpointerup=b.onpointercancel=b.onblur=up
  b.onkeydown=e=>{
   if(e.key===' '||e.key==='Enter'){e.preventDefault();if(!e.repeat)down()}
  }
  b.onkeyup=e=>{if(e.key===' '||e.key==='Enter')up()}
  b.oncontextmenu=e=>e.preventDefault()
  signal.addEventListener('abort',up,{once:true})
  sdk.board.subscribe('matrix:fx',x=>b.setAttribute('aria-pressed',!!x?.[key]),signal)
  return b
 }
 for(const [key,label] of Object.entries(effects))pad(fx,key,label,'#c5adff')
 inputs.forEach((d,i)=>{
  const b=pad(layers,'flash.'+i,'L'+(i+1),colors[i%colors.length])
  sdk.board.subscribe('deck:'+d,a=>{
   b.title='L'+(i+1)+' · '+(a?.name||'未ロード')
   b.disabled=!a?.assetId
   if(b.disabled)b.onblur()
  },signal)
 })
}
