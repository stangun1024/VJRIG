import {deckState} from './graph.mjs'
function waitFor(el,event){
 return new Promise((resolve,reject)=>{
  const done=e=>{
   clearTimeout(timer);el.removeEventListener(event,done);el.removeEventListener('error',done)
   if(e?.type===event)resolve();else reject(Error('映像を開けません。現在の出力を維持します'))
  }
  const timer=setTimeout(done,15000)
  el.addEventListener(event,done);el.addEventListener('error',done)
 })
}
function release(el){
 if(el instanceof HTMLVideoElement){el.pause();el.removeAttribute('src');el.load()}
}
// Chromium cannot decode continuously below 1/16 speed. Step through frames there.
const minNativeRate=1/16
const playbackRate=a=>a.rate*(1+a.bend/100)

export function createTransport({audio,notice,active,db,protect}){
 const deck=Object.create(null)
 let D=[]
 function configure(ids,reset){
  for(const d of D){
   if(reset||!ids.includes(d)){
    deck[d].serial++
    if(deck[d].bend)setBend(d,0)
   }
   if(!ids.includes(d)){
    audio.detach(d);release(deck[d].video);delete deck[d]
   }
  }
  D=ids
  for(const d of D)deck[d]??={...deckState(),bend:0}
 }
 function snapshot(){
  return Object.fromEntries(D.map(d=>{
   const {video,source,asset,last,bendTimer,...state}=deck[d]
   const routed=active(d)
   return [d,{...state,duration:asset?.len??0,routed,onAir:!!state.id&&routed}]
  }))
 }
 async function load(d,{assetId,cueId,confirmed}){
  const a=deck[d],serial=++a.serial
  const protectedDeck=()=>db.protect!==false&&!confirmed&&(protect?protect(d):a.id&&active(d))
  if(protectedDeck())throw Error('出力中のデッキです')
  let el
  try{
   const {asset:x,url}=await host.resolve(assetId)
   if(serial!==a.serial)return
   if(!url||x.archived){await host.available(assetId);throw Error('完全コピーがありません。出力を維持しました')}
   const region=cueId==null?null:x.cues.find(c=>c.id===cueId&&c.approved)
   if(cueId!=null&&!region)throw Error('承認済みキューを選択してください')
   el=document.createElement(x.photo?'img':'video')
   if(!x.photo){el.muted=true;el.preload='auto';el.playsInline=true}
   const ready=waitFor(el,x.photo?'load':'loadeddata')
   el.src=url;await ready
   const pos=region?.pos||0
   if(!x.photo&&pos){const done=waitFor(el,'seeked');el.currentTime=pos;await done}
   if(serial!==a.serial)return
   const playing=active(d)||db.preview!==false
   if(!x.photo&&a.rate>=minNativeRate){el.playbackRate=a.rate;if(playing)await el.play()}
   if(!await host.available(assetId)||serial!==a.serial)return
   if(protectedDeck())throw Error('照合中に本番出力になったためロードを中止しました')
   clearBend(a)
   audio.detach(d);release(a.video)
   Object.assign(a,{id:x.id,asset:x,pos,playing,region,source:el,video:x.photo?null:el,last:performance.now()})
   audio.attach(d,a.video,x)
   syncTransport(d)
   if(region?.end!=null)a.loop=!!region.loop
   if(a.video)a.video.onerror=()=>{if(a.source===el){a.playing=false;notice('再生を継続できません。保存場所を確認してください')}}
   return true
  }finally{if(el&&a.source!==el)release(el)}
 }
function clearBend(a){
 clearTimeout(a.bendTimer)
 a.bend=0
}
function setBend(d,percent){
 const a=deck[d]
 if(!a.playing||!a.rate)percent=0
 if(a.bend!==percent){
  advancePlayback([d])
  if(!a.playing)percent=0
  a.bend=percent
  syncTransport(d)
 }
 // A stopped wheel or a disconnected controller must never leave a deck bent.
 clearTimeout(a.bendTimer)
 if(percent)a.bendTimer=setTimeout(()=>setBend(d,0),160)
}
function setTempo(d,percent){
 const a=deck[d]
 const rate=(10000+Math.round(Math.max(-a.range,Math.min(a.range,percent))*100))/10000
 if(a.rate!==rate){
  advancePlayback()
  a.rate=rate;a.last=performance.now()
  syncTransport(d)
 }

}
function syncTransport(d){
 const a=deck[d],video=a.video
 if(!a.playing||!a.rate)clearBend(a)
 if(!video)return
 const rate=playbackRate(a)
 if(rate<minNativeRate){video.pause();return}
 video.playbackRate=rate
 if(!a.playing){video.pause();return}
 if(video.paused)video.play().catch(e=>{
  if(e.name==='AbortError'||a.video!==video||!a.playing||playbackRate(a)<minNativeRate)return
  a.playing=false;notice('再生を開始できません')
 })
}
function seek(d,pos,region=null){
 const a=deck[d]
 if(!a.id)return
 a.region=region;a.pos=pos;a.last=performance.now()
 if(a.video)a.video.currentTime=pos

}
function play(d,region){
 const a=deck[d]
 if(!a.id)return
 if(region&&!region.approved)return notice('未承認のキューです')
 if(region){
  seek(d,region.pos,{...region})
  if(region.end!=null)a.loop=!!region.loop
 }else if(a.pos>=(a.region?.end??a.asset.len)||a.video?.ended)seek(d,a.region?.pos||0,a.region)
 a.playing=!!region||!a.playing;a.last=performance.now()
 syncTransport(d)

}
function advancePlayback(ids=D){
 const now=performance.now()
 for(const d of ids){
  const a=deck[d]
  if(!a.id)continue
  if(!a.playing||!a.rate)continue
  const end=a.region?.end??a.asset.len
  const rate=playbackRate(a),native=a.video&&rate>=minNativeRate
  a.pos=native?a.video.currentTime:a.pos+(now-a.last)*rate/1000
  a.last=now
  if(a.pos>=end||(native&&a.video.ended)){
   if(a.loop){
    seek(d,a.region?.end!=null?a.region.pos:0,a.region)
    syncTransport(d)
   }else{a.playing=false;clearBend(a);a.video?.pause();a.pos=end;}
  }else if(a.video&&!native&&!a.video.seeking&&a.pos-a.video.currentTime>=1/(a.asset.fps||30)){
   a.video.currentTime=a.pos
  }

 }
}
 function command(op,d,value){
  const a=deck[d]
  if(!a)throw Error('デッキがありません')
  switch(op){
   case 'start':if(!a.playing)play(d);break
   case 'pause':if(a.playing){a.playing=false;syncTransport(d)}break
   case 'load':return load(d,value)
   case 'seek':
    if(!Number.isFinite(value)||value<0||value>(a.asset?.len||0))throw Error('再生位置が範囲外です')
    return seek(d,value)
   case 'play':
    if(value!=null&&(!value.approved||!Number.isFinite(value.pos)||value.pos<0||value.pos>=a.asset?.len||
       (value.end!=null&&!(value.end>value.pos&&value.end<=a.asset?.len))))throw Error('キューが不正です')
    return play(d,value)
   case 'bend':
    if(!Number.isFinite(value)||Math.abs(value)>16)throw Error('ピッチベンドが範囲外です')
    return setBend(d,value)
   case 'tempo':
    if(!Number.isFinite(value.percent)||![6,10,50,100].includes(value.range))throw Error('速度が不正です')
    a.range=value.range;return setTempo(d,value.percent)
   case 'loop':a.loop=!a.loop;if(a.region)a.region.loop=a.loop;break
   case 'lock':a.lock=!a.lock;break
   default:throw Error('不明な操作です '+op)
  }
 }
 return {configure,snapshot,command,advance:advancePlayback,
  source:d=>deck[d]?.source,loaded:d=>!!deck[d]?.id,start(d){if(!deck[d].playing)play(d)}}
}
