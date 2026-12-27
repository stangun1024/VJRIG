const inRange=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi
export function compile(rows,controls){
 if(!Array.isArray(rows)||!rows.length||rows.length>32)throw Error('操作を1〜32行追加してください')
 return rows.map(row=>{
  const {type,path,value,at,from,duration,every,count}=row
  const kind=controls.kind(path)
  if(!kind||path.includes('/plugin/automation/'))throw Error('操作先を選び直してください')
  if(!['macro','step','ramp'].includes(type)||kind==='normalized'&&!inRange(value,0,1)||
    kind==='boolean'&&typeof value!=='boolean')throw Error('操作値を確認してください')
  if(type!=='macro'&&!inRange(at,0,4096))throw Error('開始位置が不正です')
  if(type==='step'&&(!Number.isInteger(count)||!inRange(count,1,128)||!inRange(every,.25,4096)))throw Error('間隔と回数を確認してください')
  if(type==='ramp'&&(kind!=='normalized'||!inRange(from,0,1)||!inRange(duration,.05,4096)))throw Error('変化量と長さを確認してください')
  return {...row,kind,at:type==='macro'?0:at,next:0}
 })
}
// Collapse late repeats. A blocked destination can hold only one outstanding tick.
export function advance(plan,beats,seconds,gate){
 const actions=[]
 for(const row of plan){
  if(row.done)continue
  const t=(row.type==='ramp'&&row.seconds?seconds:beats)-row.at
  if(t<0)continue
  let value=row.value
  if(row.type==='ramp'){
   const p=Math.min(1,t/row.duration)
   value=p===1?row.value:row.from+(row.value-row.from)*p
   row.done=p===1
  }else if(row.type==='step'){
   const index=Math.floor(t/row.every)
   if(index<row.next)continue
   row.next=index+1
   row.done=row.next>=row.count
  }else row.done=true
  if(gate&&row.type==='macro'&&row.restore===true&&row.kind!=='trigger')
   actions.push([row.path,value,gate])
  else actions.push([row.path,row.kind==='trigger'?undefined:value])
 }
 return actions
}
// Leave one full interval after the last step. Seconds keep their own clock.
export function span(rows){
 let beats=0,seconds=0
 for(const r of rows){
  if(r.type==='step')beats=Math.max(beats,r.at+r.every*r.count)
  if(r.type==='ramp'){
   if(r.seconds)seconds=Math.max(seconds,r.at+r.duration)
   else beats=Math.max(beats,r.at+r.duration)
  }
 }
 return {beats,seconds}
}
export function player(sdk,report,progress){
 let current,pending,timer
 function stop(){
  clearTimeout(timer)
  current=pending=null
  progress(null)
 }
 function schedule(){timer=setTimeout(tick,20)}
 async function tick(){
  const {beat,bpm=120}=sdk.clock.read(),now=performance.now()
  if(pending&&beat>=pending.beat){
   current=pending;pending=null
   current.start=now-(beat-current.beat)*60000/bpm
  }
  const s=current
  if(!s){
   if(!pending)return stop()
   progress(null,{remaining:pending.beat-beat,bpm})
   return schedule()
  }
  try{
   let beats=beat-s.beat,seconds=(now-s.start)/1000
   const length=s.length
   const actions=[]
   if(s.gate&&s.loop&&beats>=length.beats&&seconds>=length.seconds){
    // Skip missed cycles instead of replaying bursts. Keep the later boundary.
    const period=Math.max(length.beats,length.seconds*bpm/60)
    const late=Math.min(length.beats?beats-length.beats:Infinity,length.seconds?(seconds-length.seconds)*bpm/60:Infinity)
    const offset=late%period
    s.cycle+=1+Math.floor(late/period)
    s.beat=beat-offset;s.start=now-offset*60000/bpm
    beats=offset;seconds=offset*60/bpm
    for(const r of s.plan){
     // A delayed ramp must hold its end value until its next start.
     if(r.type==='ramp'&&!r.done&&r.at>(r.seconds?seconds:beats))actions.push([r.path,r.value])
     r.next=0
     r.done=r.done&&r.type==='macro'&&r.restore===true&&r.kind!=='trigger'
    }
   }
   actions.push(...advance(s.plan,beats,seconds,s.gate))
   progress(beats,{beats,seconds,bpm,cycle:s.cycle,remaining:pending?pending.beat-beat:null})
   for(const [path,value,gate] of actions){
    if(s!==current)return
    if(gate)await sdk.controls.temporary(path,value,gate)
    else await sdk.controls.dispatch(path,value)
   }
   if(s!==current)return
   if(s.plan.every(r=>r.done)&&!(s.gate&&s.loop)){
    current=null
    if(!pending)return stop()
   }
   schedule()
  }catch(e){if(s===current){stop();report(e.message)}}
 }
 return {stop,get running(){return !!(current||pending)},
  start(rows,{quantize=0,retrigger=false,gate}={}){
   if((current||pending)&&!retrigger)return
   const plan=compile(rows,sdk.controls),length=span(plan)
   const {beat}=sdk.clock.read()
   const grid=quantize===1||quantize===4?quantize:0
   const target=grid?Math.ceil(beat/grid)*grid:beat
   pending={plan,gate,length,cycle:1,loop:!!(length.beats||length.seconds),beat:target}
   // A scheduled retrigger leaves the old player running up to the boundary.
   if(current&&target>beat)return
   clearTimeout(timer)
   return tick()
  }}
}
