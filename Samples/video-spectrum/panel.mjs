import {counts,defaults,key,clamp} from './mask.mjs'

const serviceId='vj.spectrum.panel'
const fields=Object.keys(defaults)
const path=k=>'/vj/set/plugin/spectrum/'+k
const ranges={gain:[.25,4],release:[40,800]}

// The engine and the UI have separate audio feeds. Publish only changes,
// then republish once when analysis is reconnected and its epoch changes.
export function serviceFactory(sdk,settings,name,emit){
 const life=new AbortController()
 let enabled=false,connected=false
 function publish(){
  if(!connected)return
  for(const k of fields)sdk.audio.publish(key+k,settings[k])
  sdk.audio.publish(key+'enabled',enabled)
 }
 function configure(){
  if(!counts.includes(settings.bands))settings.bands=defaults.bands
  for(const [k,[lo,hi]] of Object.entries(ranges)){
   const x=settings[k]
   settings[k]=Number.isFinite(x)?clamp(x,lo,hi):defaults[k]
  }
  for(const k of ['flip','center','mirror'])settings[k]=settings[k]===true
  publish()
 }
 function set(k,v){
  if(k==='enabled')enabled=v
  else settings[k]=v
  configure();emit()
 }
 function sync(frame){
  if(connected===!!frame)return
  connected=!!frame;publish();emit()
 }
 configure()
 const labels={enabled:'開始',bands:'帯域数',gain:'感度',release:'減衰',flip:'上下反転',center:'中央対称',mirror:'ミラー'}
 try{
  for(const [k,label] of Object.entries(labels)){
   const range=ranges[k],normalized=range||k==='bands'
   sdk.controls.register({path:path(k),title:'Video Spectrum · '+label,kind:normalized?'normalized':'boolean',
    read:()=>range?(settings[k]-range[0])/(range[1]-range[0]):k==='bands'?counts.indexOf(settings.bands)/(counts.length-1):k==='enabled'?enabled:settings[k],
    run:v=>set(k,range?range[0]+v*(range[1]-range[0]):k==='bands'?counts[Math.round(v*(counts.length-1))]:v)
   },life.signal)
  }
  sdk.audio.subscribe(sync,life.signal)
  sync(sdk.audio.read())
 }catch(error){life.abort();throw error}
 return {configure,set,get enabled(){return enabled},get ready(){return connected},
  dispose(){life.abort();if(connected)sdk.audio.publish(key+'enabled',false)}}
}

export function activate(ctx){
 const {root,sdk,links,signal}=ctx
 const owner=sdk.modules.acquire(serviceId,defaults)
 const state=owner.service
 const find=s=>root.querySelector(s)
 root.innerHTML=`
  <style>
   .vs{background:#151922;gap:9px;padding:12px;font-size:13px}
   .vs .heading{display:flex;align-items:center;gap:8px;padding-right:21px}
   .vs strong{font-size:17px;font-weight:700}
   .vs canvas{flex:1 0 74px;min-height:74px;max-height:54vh;border-radius:5px}
   .vs .bank,.vs .buttons{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
   .vs .bank button{height:auto;overflow:hidden;padding:0 0 4px;white-space:nowrap;text-overflow:ellipsis}
   .vs img{width:100%;display:block;height:clamp(30px,10vh,88px);object-fit:cover;margin-bottom:4px;background:#090d17}
   .vs img:not([src]){display:none}
   .vs .line{flex-wrap:nowrap}
   .vs output{min-width:53px;text-align:right;font-variant-numeric:tabular-nums}
   .vs button.on,.vs .go:not(.on){background:#82f8ce;border-color:#82f8ce;color:#0c2020}
   .vs .go.on{color:#82f8ce;border-color:#82f8ce;background:#1a3235}
   .vs .go{height:33px;font-weight:700}
   .vs small{line-height:1.5}
   .vs [hidden]{display:none}
   .vs select{flex:1;max-width:unset}
  </style>
  <div class="heading"><strong>Video Spectrum</strong><button class="route">配線 ↗</button></div>
  <canvas aria-label="マスク出力"></canvas>
  <small role="status"></small>
  <div class="bank"></div>
  <div class="line"><label for="bands">帯域数</label><select id="bands"></select><button class="reset">初期値</button></div>
  <label class="line">感度<input id="gain" type="range" min=".25" max="4" step=".05"><output></output></label>
  <label class="line">減衰<input id="release" type="range" min="40" max="800" step="10"><output></output></label>
  <div class="buttons"><button id="flip">上下反転</button><button id="center">中央対称</button><button id="mirror">ミラー</button></div>
  <button id="enabled" class="go">開始</button>`
 root.classList.add('vs')
 const node=()=>sdk.state.graph.video?.nodes.find(n=>n.addon==='vj.spectrum.mask')
 const target=()=>node()?'node:'+node().id:null
 const deck=()=>sdk.state.graph.video?.links.find(l=>l.to===target()+'.in')?.from.match(/^deck:([^.]+)\.out$/)?.[1]
 ctx.preview(find('canvas'),()=>target()?'video:'+target()+'.out':undefined)
 find('.route').onclick=()=>sdk.openVideo(target()||undefined)
 const widgets={}
 for(const n of counts)find('#bands').add(new Option(String(n),n))
 for(const k of ['enabled',...fields]){
  const el=widgets[k]=find('#'+k)
  el.dataset.control=path(k)
  if(k==='enabled')el.onclick=()=>state.set(k,!state.enabled)
  else if(el.tagName==='BUTTON')el.onclick=()=>update({[k]:!owner.settings[k]})
  else el.oninput=()=>update({[k]:Number(el.value)})
 }
 function update(patch){owner.update(patch);ctx.change(patch)}
 find('.reset').onclick=()=>update(defaults)
 const slots=Array.from({length:3},(_,index)=>{
  const button=document.createElement('button'),img=new Image(),label=document.createElement('span')
  button.append(img,label);find('.bank').append(button)
  button.onclick=async event=>{
   const asset=links.asset(ctx.settings['clip'+index])
   if(!asset||asset.archived||event.shiftKey){
    const id=sdk.board.read('browser')?.assetId
    if(!id)return links.notice('先に素材ブラウザで素材を選択してください')
    ctx.change({['clip'+index]:id});refresh();return
   }
   const d=deck()
   if(d)try{await links.load(asset.id,null,d)}catch(e){links.notice(e.message)}
  }
  return {button,img,label}
 })
 function refresh(){
  const {settings:s}=owner
  for(const k of fields){
   const el=widgets[k]
   if(typeof defaults[k]==='boolean'){
    el.classList.toggle('on',s[k]);el.setAttribute('aria-pressed',s[k])
   }else el.value=s[k]
  }
  widgets.gain.nextElementSibling.textContent=s.gain.toFixed(2)+'×'
  widgets.release.nextElementSibling.textContent=Math.round(s.release)+' ms'
  const d=deck()
  widgets.enabled.disabled=!node()
  widgets.enabled.textContent=state.enabled?(state.ready?'停止':'待機を解除'):'開始'
  widgets.enabled.classList.toggle('on',state.enabled)
  find('canvas').hidden=!node()
  find('.bank').hidden=!d
  const status=!node()?'エフェクトに Video Spectrum Mask を追加して保存してください。':
   !state.ready?'音声設定で解析入力を選択してください。現在は入力をそのまま表示中。':
   (state.enabled?'● マスク有効':'マスク停止中')+(d?' · デッキ '+d.toUpperCase()+'　空き枠で選択素材を登録、Shift＋クリックで変更':' · 素材は入力元で切替')
  find('small').textContent=status
  if(d)slots.forEach(({button,img,label},i)=>{
   const asset=links.asset(ctx.settings['clip'+i])
   const file=asset&&!asset.archived?asset:null
   label.textContent=file?.name??'＋ 登録'
   button.title=file?.name??'選択素材を登録'
   button.classList.toggle('on',!!file&&file.id===sdk.state.deck[d]?.id)
   if(!file)img.removeAttribute('src')
   else{
    const url='frame://'+file.id+'/'+(file.poster||0)
    if(img.getAttribute('src')!==url)img.src=url
   }
  })
 }
 owner.bind(refresh,signal)
 ctx.subscribe((next,prev)=>{const d=deck();if(next.graph!==prev.graph||d&&next.deck[d]?.id!==prev.deck[d]?.id)refresh()})
 refresh()
 return {refresh}
}

