// Beats are continuous. Re-anchor on tempo changes so scheduled beats follow them.
export function createTempo(mapping,now=()=>performance.now(),warn=console.error){
 let bpm=120,anchor=now(),offset=0,input='',output='',lastPulse,count=0,firstPulse
 let taps=[],nextPulse=0,lastBeat=0,timer,locked=false,jitter=0,previousInterval
 const listeners=new Set(),jobs=new Set()
 const beatAt=t=>offset+(t-anchor)*bpm/60000
 function read(t=now()){
  const beat=Math.max(0,beatAt(t)),index=Math.floor(beat)
  return {bpm,beat,bar:Math.floor(index/4)+1,beatInBar:index%4+1,input,output,
   synced:locked&&t-lastPulse<1000,pulses:count,jitterMs:jitter,
   ageMs:lastPulse===undefined?null:Math.max(0,t-lastPulse)}
 }
 function tempo(value,t=now()){
  if(!Number.isFinite(value)||value<20||value>300)throw Error('BPM は20〜300で指定してください')
  offset=beatAt(t);anchor=t;bpm=value
 }
 function set(value){
  if(input)throw Error('同期元を内部に切り替えてください')
  tempo(value)
 }
 function tap(){
  if(input)throw Error('同期元を内部に切り替えてください')
  const t=now(),delta=t-taps.at(-1)
  if(delta<200)return bpm
  if(delta>3000)taps=[]
  taps.push(t);taps=taps.slice(-6)
  if(taps.length>1)tempo(Math.round(600000*(taps.length-1)/(t-taps[0]))/10,t)
  return bpm
 }
 function schedule(){
  if(!timer&&(jobs.size||output||listeners.size))timer=setInterval(tick,10)
  if(timer&&!jobs.size&&!output&&!listeners.size){clearInterval(timer);timer=null}
 }
 function tick(){
  const t=now(),snapshot=read(t),index=Math.floor(snapshot.beat)
  if(output){
   const period=60000/(bpm*24)
   if(nextPulse<t-period)nextPulse=t
   while(nextPulse<=t+10){
    try{mapping.send(output,[248],nextPulse)}
    catch(e){output='';warn(e.message);break}
    nextPulse+=period
   }
  }
  if(index!==lastBeat){
   lastBeat=index
   for(const fn of [...listeners])try{fn(snapshot)}catch(e){console.error(e)}
  }
  for(const job of jobs)if(snapshot.beat>=job.beat){
   job.off()
   try{job.fn(snapshot)}catch(e){console.error(e)}
  }
  schedule()
 }
 function subscribe(fn,signal){
  if(signal?.aborted)return ()=>{}
  listeners.add(fn);schedule()
  const off=()=>{listeners.delete(fn);signal?.removeEventListener('abort',off);schedule()}
  signal?.addEventListener('abort',off,{once:true})
  return off
 }
 function after(beats,fn,signal){
  if(!Number.isFinite(beats)||beats<=0)throw Error('拍数が不正です')
  if(signal?.aborted)return ()=>{}
  const job={beat:beatAt(now())+beats,fn,off(){
   jobs.delete(job);signal?.removeEventListener('abort',job.off);schedule()
  }}
  jobs.add(job);schedule()
  signal?.addEventListener('abort',job.off,{once:true})
  return job.off
 }
 const stop=mapping.subscribe((id,bytes,time)=>{
  if(id!==input||bytes[0]!==248)return
  const t=Number.isFinite(time)?time:now()
  if(lastPulse===undefined||t-lastPulse>500||t<lastPulse){
   firstPulse=t;count=0;locked=false;previousInterval=undefined;jitter=0
  }else{
   const interval=t-lastPulse
   if(previousInterval!==undefined)jitter=.875*jitter+.125*Math.abs(interval-previousInterval)
   previousInterval=interval
   if(++count===24){
    const rate=60000/(t-firstPulse)
    locked=rate>=20&&rate<=300
    if(locked)tempo(Math.round(rate*100)/100,t)
    firstPulse=t;count=0
   }
  }
  lastPulse=t
 })
 function ports(from='',to=''){
  const available=port=>port&&port.state!=='disconnected'
  if(from&&!available(mapping.access?.inputs.get(from))||to&&!available(mapping.access?.outputs?.get(to)))throw Error('MIDI ポートがありません')
  if(from&&to&&from===to)throw Error('同じポートへの循環送信はできません')
  input=from;output=to;nextPulse=now();taps=[];lastPulse=undefined;locked=false;count=0;jitter=0;schedule()
 }
 function reset(value=120){
  ports()
  for(const j of [...jobs])j.off()
  tempo(value);offset=0;lastBeat=0
 }
 return {api:Object.freeze({read,tap,set,ports,subscribe,after}),reset,tick,
  dispose(){stop();listeners.clear();reset()}}
}
