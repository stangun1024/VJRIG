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
export function advance(plan,beats,seconds){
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
  actions.push([row.path,row.kind==='trigger'?undefined:value])
 }
 return actions
}
export function player(sdk,report,progress){
 let current
 function stop(){
  clearTimeout(current?.timer)
  current=null
  progress(null)
 }
 async function tick(s){
  if(s!==current)return
  try{
   const beats=sdk.clock.read().beat-s.beat,seconds=(performance.now()-s.start)/1000
   progress(beats)
   for(const [path,value] of advance(s.plan,beats,seconds)){
    if(s!==current)return
    await sdk.controls.dispatch(path,value)
   }
   if(s!==current)return
   if(s.plan.every(r=>r.done))stop()
   else s.timer=setTimeout(()=>tick(s),25)
  }catch(e){if(s===current){stop();report(e.message)}}
 }
 return {stop,get running(){return !!current},
  start(rows){
   if(current)return
   const plan=compile(rows,sdk.controls)
   current={plan,beat:sdk.clock.read().beat,start:performance.now()}
   return tick(current)
  }}
}
