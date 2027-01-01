import {settingControl} from './setting-control.mjs'
import {usesMixNodes} from '../sdk/compatibility.mjs'
import {isMix,resizeMix,primary,changeInput,mixSlotLabel} from './mix-nodes.mjs'
import {modes} from '../sdk/channel-state.mjs'
import {fields} from './options.mjs'
import {moduleAt,wire,disconnect,connectionIndex} from './composition.mjs'
import {fxFields,fxSettings} from './fx.mjs'

export function element(tag,text,cls){
 const el=document.createElement(tag)
 if(text!=null)el.textContent=text
 if(cls)el.className=cls
 return el
}
export function button(text,click,title){
 const el=element('button',text)
 el.type='button';el.onclick=click
 if(title){el.title=title;el.setAttribute('aria-label',title)}
 return el
}
export function select(list,value){
 const el=element('select')
 for(const [v,t] of list)el.add(new Option(t,v))
 el.value=value??''
 return el
}
export function field(box,title,input){
 const label=element('label',null,'vn-field')
 label.append(element('span',title),input);box.append(label)
 return input
}
export function inputName(key,n){
 if(isMix(n))return '入力 '+mixSlotLabel(n,key)
 return ({in:'入力映像',over:'重ねる映像'})[key]??key
}
export function optionsFor(g,catalog,id,key,index=connectionIndex(g,catalog)){
 const {names}=index
 const to=id+'.'+key
 const choices=[['','未接続']]
 if(index.defaults.has(to))choices.push(['auto','自動配線'])
 return [...choices,...[...names].filter(([node])=>index.allowed(node+'.out',to)).map(([node,name])=>[node+'.out',name])]
}
export function settingsFields(box,spec,n,g,update){
 const options=fields(spec.id==='video.fx'?{...spec,settings:fxFields}:spec)
 if(spec.id==='video.blend')options.unshift({key:'amount',type:'number',label:'B の割合 (%)',min:0,max:100})
 for(const f of options){
  let value=n.settings?.[f.key]??f.default
  const decks=f.type==='deck'?[['','未接続'],...g.decks.map(d=>[d,'デッキ '+d.toUpperCase()])]:undefined
  const el=settingControl.create(f,value,decks)
  el.onchange=()=>{
   if(!el.reportValidity()){settingControl.write(el,value);return}
   value=settingControl.read(el)
   update(f.key,value)
  }
  field(box,f.label,el)
 }
}
function mixFields(box,g,catalog,n,id,update,index){
 const edit=(fn,rebuild=true)=>update(fn,rebuild)
 const ab=n.addon==='video.blend',slots=n.settings.slots
 const auto=element('input')
 auto.type='checkbox';auto.checked=g.video.autoMix===n.id
 auto.onchange=()=>edit(x=>{if(auto.checked)x.video.autoMix=n.id;else delete x.video.autoMix})
 field(box,'デッキ追加時の自動接続先',auto)
 if(ab){
  const main=button(primary(g)===n?'メインフェーダーに指定済み':'メインフェーダーに指定',()=>edit(x=>x.video.primary=n.id))
  main.disabled=primary(g)===n
  box.append(main)
 }else{
  const bar=element('div',null,'vn-layer')
  const minus=button('− 入力',()=>edit(x=>{
   const to=id+'.'+slots.at(-1).key
   wire(x,to,'')
   resizeMix(moduleAt(x,id),-1)
  }),'末尾の入力を削除')
  minus.disabled=slots.length===1
  bar.append(element('small',slots.length+' 入力 ・ 下ほど手前'),button('＋ 入力',()=>edit(x=>resizeMix(moduleAt(x,id),1,x.options?.['matrix.six']?.blend))),minus)
  box.append(bar)
 }
 for(const [i,s] of slots.entries()){
  const to=id+'.'+s.key,title=inputName(s.key,n)
  const change=(key,value,rebuild=true)=>edit(x=>{
   const node=moduleAt(x,id)
   node.settings.slots=changeInput(node,node.settings.slots,s.key,key,value)
  },rebuild)
  const el=field(box,title,select(optionsFor(g,catalog,id,s.key,index),index.source(to)))
  el.setAttribute('aria-label',title)
  el.onchange=()=>edit(x=>el.value?wire(x,to,el.value==='auto'?'':el.value):disconnect(x,to))
  const bar=element('div',null,'vn-slot')
  const opacity=element('input'),blend=select(Object.entries(modes),s.blend)
  opacity.type='number';opacity.min=0;opacity.max=100;opacity.step='any';opacity.value=s.opacity;opacity.required=true
  opacity.setAttribute('aria-label',title+' 不透明度 (%)')
  blend.setAttribute('aria-label',title+' ブレンド')
  opacity.onchange=()=>{
   if(!opacity.reportValidity())return
    change('opacity',+opacity.value,false)
  }
  blend.onchange=()=>change('blend',blend.value,false)
  bar.append(opacity,element('small','%'),ab?element('small','A/B'):blend)
  for(const [key,label] of [['mute','ミュート'],['solo','ソロ']]){
   const b=button(key==='mute'?'M':'S',()=>change(key,!s[key]),title+' '+label)
   b.setAttribute('aria-pressed',!!s[key]);bar.append(b)
  }
  if(ab){box.append(bar);continue}
  for(const delta of [-1,1]){
   const b=button(delta<0?'↑':'↓',()=>change('move',delta),title+(delta<0?'を奥へ':'を手前へ'))
   b.disabled=!slots[i+delta];bar.append(b)
  }
  box.append(bar)
 }
}
export function inspector(box,g,catalog,id,edit,index){
 const n=moduleAt(g,id)
 if(!n){
  const hint=id==='program'?'最終出力。ここから分岐した映像はモニター用です。':id==='mix'?'ミキサーの合成映像です。':'元映像はデッキ管理で設定します。'
  box.append(element('p',hint))
  if(id==='program'&&usesMixNodes(g.video)){
   const el=field(box,'メイン映像・音声',select(optionsFor(g,catalog,id,'mix',index),index.source('program.mix')))
   el.onchange=()=>edit(x=>el.value?wire(x,'program.mix',el.value):disconnect(x,'program.mix'))
  }
  return
 }
 const spec=catalog.find(s=>s.id===n.addon)
 if(!spec){box.append(element('p','アドオン未登録'));return}
 const name=element('input')
 name.value=n.name??'';name.maxLength=48;name.placeholder=spec.title
 name.onchange=()=>edit(x=>moduleAt(x,id).name=name.value.trim()||spec.title)
 field(box,spec.kind==='layer'?'レイヤー名':'出力名',name)
 if(usesMixNodes(g.video)&&isMix(n))mixFields(box,g,catalog,n,id,edit,index)
 else for(const key of index.inputs(id)){
  const to=id+'.'+key
  if(spec.input.includes('deck')&&!g.video?.links.some(l=>l.to===to)&&!g.video?.disconnected?.includes(to))continue
  const el=field(box,inputName(key),select(optionsFor(g,catalog,id,key,index),index.source(to)))
  el.onchange=()=>edit(x=>el.value?wire(x,to,el.value==='auto'?'':el.value):disconnect(x,to),spec.input.includes('deck'))
 }
 if(spec.kind==='video'){
  const res=field(box,'解像度',select([['full','1920 × 1080'],['half','960 × 540'],['auto','自動（最大1080p）']],n.resolution??'full'))
  res.onchange=()=>edit(x=>moduleAt(x,id).resolution=res.value)
 }
 if(n.addon==='video.fx'){
  const settings=fxSettings(n.settings,true)
  return settingsFields(box,spec,{settings},g,(key,v)=>edit(x=>{
   const node=moduleAt(x,id)
   node.settings={...fxSettings(node.settings,true),[key]:v}
  }))
 }
 if(n.legacyReactive&&n.settings.opacity===0)box.append(element('p','旧音量連動を解除し、不透明度を0にしました。以前の上限は '+n.legacyReactive.opacity+'% です。'))
 settingsFields(box,spec,n,g,(key,v)=>edit(x=>(moduleAt(x,id).settings??={})[key]=v))
 if(spec.input.includes('deck')&&n.settings.deck&&(g.video?.links.some(l=>l.to===id+'.in')||g.video?.disconnected?.includes(id+'.in'))){
  box.querySelector('[name=deck]').closest('label').hidden=true
 }
}
