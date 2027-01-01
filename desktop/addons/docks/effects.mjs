import {tick,command} from './shared.mjs'
import {fxFields,fxSettings,neutralFx,fxPath} from '../sdk.mjs'

export function fxPanel(ctx,id,{settings,name}){
 const {root,sdk}=ctx,initial=fxSettings(settings,true)
 const prefix=fxPath(sdk.state.graph,id.slice(5))
 root.classList.add('fx-panel')
 const controls=new Map()
 const line=document.createElement('div')
 line.className='line'
 root.append(line)
 let pending=0
 async function change(key,value){
  pending++
  try{
   if(key==='reset')await command(ctx,'fx',neutralFx,id)
   else if(key==='effect')await command(ctx,'fx',{on:true,effect:value},id)
   else{
    const path=prefix+key
    if(value===undefined)await sdk.controls.toggle(path)
    else await sdk.controls.dispatch(path,value/fxFields[key].max)
   }
  }catch(e){ctx.links.notice(e.message)}
  finally{pending--}
 }
 for(const [key,f] of Object.entries(fxFields)){
  const toggle=f.type==='boolean',color=f.type==='select'
  const el=document.createElement(toggle?'button':color?'select':'input')
  el.dataset.key=key
  if(!color)el.dataset.control=prefix+key
  controls.set(key,el)
  if(toggle){
   el.textContent=key==='on'?name||'FX':f.label
   if(key==='on')el.title=(name||'FX')+' のオン・オフ'
   el.onclick=()=>change(key)
   line.append(el)
  }else if(color){
   el.setAttribute('aria-label',f.label)
   for(const [v,t] of Object.entries(f.choices))el.add(new Option(t,v))
   el.onchange=()=>change(key,el.value)
   line.append(el)
  }else{
   const label=document.createElement('label')
   label.className='line'
   el.type='range';el.min=f.min;el.max=f.max
   el.oninput=()=>{el.nextElementSibling.textContent=el.value;change(key,+el.value)}
   label.append(f.label.replace('（%）',''),el,document.createElement('output'))
   root.append(label)
  }
 }
 const reset=document.createElement('button')
 reset.textContent='リセット';reset.onclick=()=>change('reset')
 line.append(reset)
 tick(ctx,state=>{
  if(pending)return
  const fx=state.moduleValues?.[id]??initial
  for(const [key,el] of controls){
   const value=fx[key]
   if(el.tagName==='BUTTON'){
    el.classList.toggle('on',!!value)
    el.setAttribute('aria-pressed',String(!!value))
   }else{
    el.value=value
    if(el.tagName==='INPUT')el.nextElementSibling.textContent=Math.round(value)
   }
  }
 })
}
