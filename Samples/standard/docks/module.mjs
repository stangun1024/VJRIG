import {moduleAt,labels,source} from '../sdk.mjs'
import {fxPanel} from './effects.mjs'
import {tick,command} from './shared.mjs'
import {mixPanel} from '../matrix-six/layers.mjs'
export function activate(ctx){
 const {sdk,root,settings}=ctx,id=settings.module
 const g=sdk.state.graph,n=moduleAt(g,id)
 if(!n){root.textContent='接続先なし';return}
 if(g.video?.localInputs&&['video.mix','video.blend'].includes(n.addon))return mixPanel(ctx,id)
 const layer=id.startsWith('layer:')
 root.innerHTML='<div class="line"><strong></strong><button>配線 ↗</button></div>'
 const names=labels(g,sdk.catalog)
 root.querySelector('strong').textContent=names.get(id)
 root.querySelector('button').onclick=()=>sdk.openVideo(id)
 const port=layer?source(g,id+'.in'):id+'.out'
 if(port||n.settings.deck){
  const c=document.createElement('canvas')
  const video=port?'video:'+port:n.settings.deck
  c.className='module-preview'
  root.append(c);ctx.preview(c,()=>video)
 }
 if(n.addon==='video.fx')return fxPanel(ctx,id,n)
 const key=layer?'opacity':n.addon==='video.blend'?'amount':''
 if(!key||layer&&!Object.hasOwn(n.settings,key))return
 root.classList.add('amount-panel')
 const field=document.createElement('label'),out=document.createElement('output')
 field.className='line'
 const label=document.createElement('span')
 label.textContent=layer?'不透明度':'A/B MIX ・ B'
 const input=document.createElement('input')
 input.type='range'
 input.title=label.textContent
 input.setAttribute('aria-label',label.textContent)
 field.append(label,input,out);root.append(field)
 let busy=0
 input.oninput=async()=>{
  const value=Number(input.value)
  out.textContent=value+'%'
  busy++
  try{await command(ctx,'moduleValue',{id,key,value})}finally{busy--}
 }
 tick(ctx,state=>{
  if(busy)return
  const v=state.moduleValues?.[id]??n.settings[key]??50
  input.value=v
  out.textContent=v+'%'
 })
}
