import {overview} from './sdk.mjs'
export const templates={defaults:overview}
export function activate(sdk){
 if(sdk.state.graph.channels)return sdk.workspace()

 const {root}=sdk,options=sdk.settings('compact')
 root.className='compact'
 root.dataset.size=options.size
 root.style.setProperty('--columns',options.columns)
 root.innerHTML=`
 <article id="master">
  <canvas width="400" height="225"></canvas>
  <div class="overviewMix">
   <div class="line"><strong>PROGRAM</strong><span id="route"></span><button class="push" id="black">暗転</button></div>
   <div class="line ports"><select aria-label="左の入力"></select><input id="cross" aria-label="クロスフェーダー" type="range" max="100"><select aria-label="右の入力"></select></div>
   <div class="line"><button id="cut">CUT</button><button id="auto">AUTO</button><button class="push" data-act="add">＋ 素材を追加</button></div>
  </div>
 </article>
 <div class="line overviewTitle"><strong>全デッキ一覧</strong><small></small>
 <button class="push" data-act="graph" data-v="options:compact">一覧の設定</button></div>
 <section id="all"></section>`
 const native=document.createDocumentFragment()
 const $=s=>native.querySelector(s)??root.querySelector(s)
 $('#cross').dataset.control='/vj/set/mixer/crossfade'
 $('#cut').dataset.control='/vj/cmd/mixer/cut'
 $('#auto').dataset.control='/vj/cmd/mixer/auto'
 $('#black').dataset.control='/vj/set/fx/black'
 const operate=(el,value)=>sdk.controls.dispatch(el.dataset.control,value).catch(e=>notice(e.message))
 $('#cross').oninput=e=>operate(e.target,+e.target.value/100)
 for(const id of ['cut','auto'])$('#'+id).onclick=()=>operate($('#'+id))
 $('#black').onclick=()=>sdk.controls.toggle($('#black').dataset.control).catch(e=>notice(e.message))
 const ports=[...root.querySelectorAll('.ports select')]
 for(const [i,el] of ports.entries())el.onchange=()=>{
  const d=el.value,old=sdk.state.graph.inputs[i]
  el.value=old
  if(!sdk.state.graph.channels&&sdk.state.deck[old].onAir&&sdk.library.init().settings.protect!==false)
   return modal('出力中の入力を変更','<p>'+old.toUpperCase()+' から '+d.toUpperCase()+' に切り替えますか？</p>'+actions('切り替える','graph','port:'+i+':'+d))
  graphAction('port:'+i+':'+d).catch(e=>notice(e.message))
 }
 const panels=new Map()
 let files=new Map(),routing=''
 function refresh(){
  files=new Map(sdk.library.init().files.filter(f=>!f.archived).map(f=>[f.id,f]))
  const {decks}=sdk.state.graph
  for(const [d,{card}] of panels)if(!decks.includes(d)){card.remove();panels.delete(d)}
  for(const d of decks){
   if(!panels.has(d)){
    const card=document.createElement('article')
    card.dataset.id=d
    card.innerHTML='<div class="bar"><strong></strong><span class="push"></span></div><canvas width="400" height="225"></canvas><div class="line"><select></select><button>ロード</button><button>再生</button></div>'
    const select=card.querySelector('select'),[load,play]=card.querySelectorAll('button')
    select.setAttribute('aria-label','デッキ '+d.toUpperCase()+' の素材')
    card.querySelector('.line').hidden=!options.controls
    load.onclick=()=>{choose(+select.value);loadDeck(d)}
    play.dataset.control='/vj/cmd/deck/'+d+'/toggle'
    play.onclick=()=>operate(play)
    panels.set(d,{card,select,load,play,canvas:card.querySelector('canvas')})
    $('#all').append(card)
   }
   const {select}=panels.get(d),keep=+select.value
   select.replaceChildren()
   if(!files.size)select.add(new Option('素材がありません',''))
   for(const file of files.values())select.add(new Option((file.offline?'未接続　':'')+file.name,file.id))
   if(files.has(keep))select.value=keep
  }
  $('.overviewTitle small').textContent=decks.length+' 台'
  $('#all').style.setProperty('--columns',Math.min(decks.length,options.columns))
  routing='';draw(sdk.state)
 }
 sdk.previews(()=>{
  if(root.classList.contains('dk-host'))return {}
  const views={program:$('#master canvas')}
  for(const [d,{canvas}] of panels){
   const bounds=canvas.getBoundingClientRect()
   if(bounds.bottom>0&&bounds.top<innerHeight)views[d]=canvas
  }
  return views
 })
 function draw({mix,graph,fx,deck}){
  if(graph.ui!=='compact'||native.childElementCount)return
  const key=graph.decks.join()+':'+graph.inputs.join()
  if(key!==routing){
   for(const [i,el] of ports.entries()){
    el.replaceChildren()
    for(const d of graph.decks)if(d!==graph.inputs[1-i])el.add(new Option(d.toUpperCase(),d))
    el.value=graph.inputs[i]
   }
   routing=key
  }
  $('#cross').value=mix
  $('#black').classList.toggle('on',fx.black)
  $('#route').textContent=fx.black?'BLACK':graph.inputs.map((d,i)=>d.toUpperCase()+' '+(i?Math.round(mix):100-Math.round(mix))+'%').join('　')
  for(const [d,{card,load,play}] of panels){
   const a=deck[d]
   if(!a)continue
   card.querySelector('strong').textContent=d.toUpperCase()+'　'+(files.get(a.id)?.name??'未ロード')
   card.classList.toggle('live',a.onAir)
   card.querySelector('span').textContent=(a.onAir?'ON AIR　':'')+a.pos.toFixed(1)+' s'
   load.disabled=!files.size
   play.disabled=!a.id
   play.textContent=a.playing?'一時停止':'再生'
  }
 }
 sdk.subscribe(draw)
 refresh()
 sdk.layout({
  host:root,name:'全デッキ一覧',defaults:overview,titles:{},
  capture(){
   native.append(...[...root.children].filter(el=>!el.classList.contains('dk-shell')))
   return {nodes:{},release(){root.prepend(native);draw(sdk.state)}}
  }
 })
 return {refresh}
}
