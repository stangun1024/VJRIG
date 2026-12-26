import {connect,tick,command,clock} from './shared.mjs'
export function activate(ctx){
 const r=ctx.root
 r.innerHTML='<div class="line"><strong></strong></div><div class="line"><button data-op="home">先頭</button><button data-op="play">再生</button><button data-op="loop">ループ</button><button data-op="listen">CUE</button><button data-op="lock">ロック</button></div><label class="line">速度<input aria-label="速度" type="range" step=".01"><output></output></label>'
 const target=connect(ctx),speed=r.querySelector('input')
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
