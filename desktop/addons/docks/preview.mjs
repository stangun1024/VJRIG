import {connect,tick} from './shared.mjs'
import {videoPorts} from '../sdk.mjs'
import {sameData} from '../sdk.mjs'
export function activate(ctx){
 ctx.root.innerHTML='<div class="line"><strong></strong></div><canvas width="400" height="225"></canvas>'
 const extra=[['program','PROGRAM']]
 const target=connect(ctx,extra)
 ctx.root.oncontextmenu=e=>ctx.links.menus.deck(e,target())
 const select=ctx.root.querySelector('select')
 const open=document.createElement('button')
 open.textContent='配線 ↗';open.title='映像ノードを表示'
 open.onclick=()=>{
  const d=target()
  ctx.sdk.openVideo(!d?undefined:d.startsWith('video:')?d.slice(6,-4):d==='program'?d:'deck:'+d)
 }
 select.parentElement.append(open)
 let wiring
 const canvas=ctx.root.querySelector('canvas'),label=ctx.root.querySelector('strong')
 ctx.preview(canvas,target)
 canvas.title='ダブルクリックで拡大'
 canvas.ondblclick=()=>{const d=target();if(d&&!d.startsWith('video:'))ctx.links.openScreen(d==='program'?'output':d)}
 canvas.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-vj'))e.preventDefault()}
 canvas.ondrop=e=>{
  const id=+e.dataTransfer.getData('application/x-vj'),d=target()
  if(!id||!ctx.sdk.state.deck[d])return
  e.preventDefault();e.stopPropagation()
  ctx.links.load(id,null,d)
 }
 let prev
 tick(ctx,state=>{
  const nodes=state.graph.video?.nodes??null
  if(!sameData(nodes,wiring)){
   wiring=nodes
   extra.splice(1)
   for(const opt of [...select.options])if(opt.value.startsWith('video:'))opt.remove()
   for(const [id,name] of videoPorts(state.graph))if(id==='mix.out'||id.startsWith('node:')){
    const key='video:'+id
    extra.push([key,name]);select.add(new Option(name,key))
   }
   if(typeof ctx.settings.target==='string'&&ctx.settings.target.startsWith('video:')){
    if(!extra.some(([id])=>id===ctx.settings.target))select.add(new Option('接続先なし',ctx.settings.target))
    select.value=ctx.settings.target
   }
   prev=null
  }
  const d=target(),a=state.deck[d],key=[d,a?.id,a?.onAir,state.fx.black].join()
  if(key===prev)return
  prev=key
  canvas.title=d?.startsWith('video:')?'映像配線のプレビュー':'ダブルクリックで拡大'
  label.textContent=d?.startsWith('video:')?select.selectedOptions[0]?.text:d==='program'?(state.fx.black?'暗転':'PROGRAM'):!a?.id?'未ロード':(a.onAir?'ON AIR · ':'待機 · ')+(ctx.links.asset(a.id)?.name??'')
  if(!a?.id&&d!=='program')canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height)
 })
}
