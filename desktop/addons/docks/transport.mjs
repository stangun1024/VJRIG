import {connect,tick,command,clock} from './shared.mjs'

function bindJog(ctx,target){
 const wheel=ctx.root.querySelector('.jog')
 let drag,rotation=0,active,enabled,displayed
 const angle=e=>{
  const x=e.clientX-drag.x,y=e.clientY-drag.y
  return Math.hypot(x,y)<drag.deadZone?null:Math.atan2(y,x)
 }
 function bend(percent){
  active=target()
  command(ctx,'bend',percent,active)
 }
 function release(){
  if(drag){
   const {pointerId,view}=drag
   drag=null
   view.removeEventListener('blur',release)
   if(wheel.hasPointerCapture(pointerId))wheel.releasePointerCapture(pointerId)
  }
  if(active)command(ctx,'bend',0,active)
  active=null
 }
 wheel.onpointerdown=e=>{
  if(e.button!==0||drag||!enabled)return
  const rect=wheel.getBoundingClientRect(),view=wheel.ownerDocument.defaultView
  const deck=target(),asset=ctx.sdk.state.deck[deck]?.id
  if(!asset)return
  drag={pointerId:e.pointerId,view,deck,asset,x:rect.left+rect.width/2,y:rect.top+rect.height/2,
   deadZone:rect.width*.12,time:e.timeStamp,velocity:0}
  drag.angle=angle(e)
  wheel.setPointerCapture(e.pointerId)
  view.addEventListener('blur',release)
 }
 wheel.onpointermove=e=>{
  if(!drag||drag.pointerId!==e.pointerId)return
  if(drag.deck!==target())return release()
  const next=angle(e),last=drag.angle,ms=e.timeStamp-drag.time
  drag.angle=next;drag.time=e.timeStamp
  if(next===null||last===null){drag.velocity=0;return}
  // Wrap at ±π and smooth angular velocity over roughly 50 ms.
  const delta=Math.atan2(Math.sin(next-last),Math.cos(next-last))
  rotation+=delta
  wheel.style.setProperty('--turn',rotation+'rad')
  if(ms>160||delta*drag.velocity<0)drag.velocity=0
  const dt=Math.max(1,Math.min(ms,50)),weight=1-Math.exp(-dt/50)
  drag.velocity+=(delta*1000/dt-drag.velocity)*weight
  // One revolution per second gives about 7.5% bend.
  bend(Math.max(-16,Math.min(16,Math.round(drag.velocity*12)/10)))
 }
 wheel.onpointerup=wheel.onpointercancel=wheel.onlostpointercapture=e=>{
  if(drag?.pointerId===e.pointerId)release()
 }
 wheel.onkeydown=e=>{
  if(e.key==='Escape')return release()
  if(drag||!enabled||!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key))return
  e.preventDefault()
  bend(['ArrowLeft','ArrowDown'].includes(e.key)?-4:4)
 }
 wheel.onblur=release
 ctx.signal.addEventListener('abort',release,{once:true})
 return (d,a)=>{
  const percent=a?.bend||0,playing=!!a?.playing&&a.rate>0
  if(enabled!==playing){
   enabled=playing
   wheel.tabIndex=enabled?0:-1
   wheel.setAttribute('aria-disabled',String(!enabled))
  }
  if(drag&&(!playing||drag.deck!==d||drag.asset!==a.id))release()
  if(active&&active!==d)release()
  if(!percent&&!drag)active=null
  if(displayed===percent)return
  displayed=percent
  wheel.setAttribute('aria-valuenow',percent)
  const label=(percent>0?'+':'')+percent.toFixed(1)+'%'
  wheel.setAttribute('aria-valuetext',label)
  wheel.classList.toggle('bending',!!percent)
  wheel.textContent=percent?label:'JOG'
 }
}

export function activate(ctx){
 const r=ctx.root
 r.className='transport'
 r.innerHTML='<div class="line"><strong></strong></div><div class="line"><button data-op="home">先頭</button><button data-op="play">再生</button><button data-op="loop">ループ</button><button data-op="listen">CUE</button><button data-op="lock">ロック</button></div><label class="line">速度<input aria-label="速度" type="range" step=".01"><output></output></label>'
 r.insertAdjacentHTML('beforeend','<div class="jog" role="slider" aria-label="ジョグ ピッチベンド" aria-valuemin="-16" aria-valuemax="16" title="再生中に回転してピッチベンド · 時計回りで加速、反時計回りで減速（← / → でも微調整）"></div>')
 const target=connect(ctx),speed=r.querySelector('input'),updateJog=bindJog(ctx,target)
 r.oncontextmenu=e=>ctx.links.menus.deck(e,target())
 const range=document.createElement('select')
 range.setAttribute('aria-label','速度レンジ')
 for(const n of [6,10,50,100])range.add(new Option('±'+n+'%',n))
 speed.before(range)
 range.onchange=()=>{
  const n=+range.value,d=target()
  if(d)command(ctx,'tempo',{range:n,percent:Math.max(-n,Math.min(n,+speed.value))},d)
 }
 speed.ondblclick=()=>{if(target())command(ctx,'tempo',{percent:0,range:+speed.max},target())}
 const route=document.createElement('select')
 route.setAttribute('aria-label',ctx.sdk.state.graph.channels?'操作対象':'ミキサー入力')
 route.onchange=()=>ctx.links.route(+route.dataset.port,route.value)
 for(const d of ctx.sdk.state.graph.decks)route.add(new Option('DECK '+d.toUpperCase(),d))
 if(ctx.sdk.state.graph.ui==='standard'&&route.options.length>2)r.querySelector('select').after(route)
 const btn=op=>r.querySelector('[data-op="'+op+'"]')
 r.onclick=e=>{
  const op=e.target.dataset.op,d=target()
  if(!op||!ctx.sdk.state.deck[d]?.id)return
  if(op==='listen')ctx.links.listen(d)
  else if(op==='home')command(ctx,'seek',0,d)
  else if(op==='play'||op==='loop')ctx.sdk.controls.dispatch(e.target.dataset.control).catch(err=>ctx.links.notice(err.message))
  else command(ctx,op,null,d)
 }
 speed.oninput=()=>{const d=target();if(d)command(ctx,'tempo',{percent:+speed.value,range:+speed.max},d)}
 tick(ctx,state=>{
  const d=target(),a=state.deck[d]
  updateJog(d,a)
  for(const op of ['play','loop']){
   const path=d?'/vj/cmd/deck/'+d+'/'+(op==='play'?'toggle':op):''
   if(btn(op).dataset.control!==path)btn(op).dataset.control=path
  }
  if(route.isConnected){
   const side=r.querySelector('select').value
   route.hidden=side!=='left'&&side!=='right'
   const i=side==='left'?0:1
   route.dataset.port=String(i)
   for(const opt of route.options)opt.disabled=opt.value===state.graph.inputs[1-i]
   route.value=d
  }
  r.querySelector('strong').textContent=a?.id?clock(a.pos)+' · '+(ctx.links.asset(a.id)?.name??''):'未ロード'
  for(const b of r.querySelectorAll('button'))b.disabled=!a?.id
  btn('play').textContent=a?.playing?'一時停止':'再生'
  for(const k of ['loop','lock','listen'])btn(k).classList.toggle('on',k==='listen'?state.audio.enabled.includes(d):!!a?.[k])
  range.disabled=speed.disabled=!a
  if(a){
   range.value=a.range
   speed.min=-a.range;speed.max=a.range;speed.value=(a.rate-1)*100
   r.querySelector('output').textContent=a.rate.toFixed(2)+'×'
  }
 })
}
