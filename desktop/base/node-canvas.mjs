import {usesMixNodes} from '../sdk/compatibility.mjs'
import {isMix} from './mix-nodes.mjs'
import {routingInfo} from './channel-model.mjs'
import {button,element,inputName} from './node-fields.mjs'
import {rootOf,moduleAt,wire,targetName} from './composition.mjs'
import {fxTitle} from './fx.mjs'
import {W,busLabel} from './node-layout.mjs'

const rowY=(i,n)=>n<=1?78:40+(i+1)*84/(n+1)
// Wide hit areas make thin wires clickable. Where they overlap, prefer
// the closest centre line, including the gaps in a dashed wire.
let hitContext
const hitPaths=new WeakMap()
export function wireAt(e){
 if(!e.target.dataset.to)return
 const hits=document.elementsFromPoint(e.clientX,e.clientY).filter(el=>el.matches('#vnWires [data-to]'))
 if(hits.length<2)return e.target
 const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.target.getScreenCTM().inverse())
 const ctx=hitContext??=document.createElement('canvas').getContext('2d')
 const paths=hits.map(el=>{
  if(!hitPaths.has(el))hitPaths.set(el,new Path2D(el.getAttribute('d')))
  return hitPaths.get(el)
 })
 for(let width=1;width<=18;width++){
  ctx.lineWidth=width
  const index=paths.findIndex(path=>ctx.isPointInStroke(path,point.x,point.y))
  if(index>=0)return hits[index]
 }
 return e.target
}
export function drawWires(svg,g,index,positions,line,drag){
 svg.replaceChildren()
 function path(x,y,u,v,to,auto){
  const k=Math.max(64,Math.abs(u-x)*.46)
  const el=document.createElementNS('http://www.w3.org/2000/svg','path')
  el.setAttribute('d','M'+x+' '+y+' C'+(x+k)+' '+y+' '+(u-k)+' '+v+' '+u+' '+v)
  el.setAttribute('class',auto?'fixed':'')
  if(to){
   const hit=el.cloneNode()
   hit.setAttribute('class',auto?'hit-auto':'hit')
   hit.dataset.to=to
   svg.append(hit)
   if(to.startsWith('mix.deck:'))el.dataset.mixDeck=to.slice(9)
   if(auto&&isMix(moduleAt(g,rootOf(to))))el.dataset.mixDeck=rootOf(index.source(to)).slice(5)
   if(to===line||to===drag?.insert)el.classList.add('selected')
  }
  svg.append(el)
 }
 for(const {from,to,auto} of index.edges){
  const a=positions[rootOf(from)],b=positions[rootOf(to)]
  if(!a||!b)continue
  if(drag?.to===to&&drag.end){
   path(a[0]+W,a[1]+78,...drag.end,null,auto)
   continue
  }
  const list=index.inputs(rootOf(to)),i=list.indexOf(to.split('.')[1])
  if(i>=0)path(a[0]+W,a[1]+78,b[0],b[1]+rowY(i,list.length),to,auto)
 }
 if(drag?.kind==='wire'){
  const [x,y]=positions[drag.id]
  path(x+W,y+78,drag.x,drag.y)
 }
}

export function drawCards(cards,g,catalog,{index,positions,selected,mixInputs,processing,select,update},old){
 const previews={},keys={},faders={},{names,incoming,outgoing}=index
 cards.replaceChildren()
 for(const [id,name] of names){
  const [x,y]=positions[id],n=moduleAt(g,id),layer=id.startsWith('layer:')
  const el=element('div',null,'vn-node'+(id===selected?' selected':''))
  el.dataset.id=id;el.style.left=x+'px';el.style.top=y+'px'
  const title=element('b',name);title.title=name
  const kind=layer||id==='program'?'live':id==='deck:a'?'a':id==='deck:b'?'b':id.startsWith('deck:')||id==='mix'?'source':'fx'
  el.dataset.type=kind;el.tabIndex=0;el.onfocus=()=>select(id)
  const key='draft:'+id
  const c=previews[key]=old[key]??element('canvas')
  c.dataset.previewSize='small'
  const missing=!(usesMixNodes(g.video)&&isMix(n))&&index.inputs(id).some(k=>!index.source(id+'.'+k))
  const hint=element('small')
  if(missing&&id!=='mix'&&id!=='program')hint.textContent='入力待ち'
  else if(layer)hint.textContent='不透明度 '+(n.settings.opacity??100)+'%'
  else if(n?.addon==='video.fx'){
   const title=fxTitle(n.settings,true)
   hint.textContent=title==='FX'?'通常':title
   hint.title=hint.textContent
  }
  else if(n?.addon==='video.blend'){
   const amount=n.settings.amount??50
   faders[id]={hint,amount}
   hint.textContent='A '+(100-amount)+'%  /  B '+amount+'%'
  }
  else if(n?.addon==='video.mix'){
   const slots=n.settings.slots
   hint.textContent='MIX ・ '+slots.filter(s=>index.source(id+'.'+s.key)).length+' / '+slots.length+' 入力'
  }
  else if(n)hint.textContent=catalog.find(s=>s.id===n.addon)?.title??n.addon
  else if(id==='program')hint.textContent=processing?'下書きの合成結果':'合成結果'
  else if(id==='mix'){
   const count=mixInputs.filter(c=>index.source('mix.deck:'+c.deck)).length
   hint.textContent=routingInfo(g).title+' · '+count+' 入力'
  }else{
   const deck=id.slice(5),input=mixInputs.find(c=>c.deck===deck)
   if(usesMixNodes(g.video)){
    const links=outgoing.get(id)??[]
    keys[deck]={hint,route:links.length?links.map(l=>names.get(rootOf(l.to))).join(' / '):'未接続'}
   }else keys[deck]={hint,route:input&&index.source('mix.deck:'+deck)?(g.video?.links.some(l=>l.to==='mix.deck:'+deck)?'MIX 手動':'MIX '+busLabel(input.bus,g)):'MIX未接続'}
  }
  el.append(title,c,hint)
  function port(dir,top,label,to){
   const b=button('',()=>{},label)
   b.className='vn-port '+dir;b.style.top=top+'px'
   if(to){
    if(list.length>4)b.classList.add('dense')
    b.dataset.input=to
    if(n?.addon==='video.blend')b.dataset.side=to.endsWith('.in')?'A':'B'
    if(!index.source(to))b.classList.add('empty')
    else if(incoming.get(to)?.auto)b.classList.add('auto')
    b.ondblclick=()=>update(x=>wire(x,to,''))
   }
   el.append(b)
  }
  const list=index.inputs(id)
  list.forEach((k,i)=>{
   const to=id+'.'+k
   port('in',rowY(i,list.length),id==='mix'||id==='program'?targetName(to,names,g):inputName(k,n),to)
  })
  port('out',78,'映像出力')
  cards.append(el)
 }
 return {previews,keys,faders}
}
