import {signals} from './signals.mjs'
import {eventMessage} from './input.mjs'
export {decodeMessage} from './input.mjs'
export function feedbackBytes(out,value){
 const amount=Math.round(out.off+(out.on-out.off)*(out.mode==='fixed'?1:out.mode==='gate'?Number(value>=out.threshold):value))
 return [(out.type==='CC'?176:144)+out.channel-1,out.number,amount]
}
export function validateMapping(m){
 if(!m||(!m.input&&!m.output)||typeof m.path!=='string'||!m.path&&m.mode!=='shift')throw Error('操作先と入出力を確認してください')
 if(m.input){
  if(typeof m.input!=='string'||!/^CH([1-9]|1[0-6]) (Note|CC|Bend|Program|Pressure|Poly) (\d|[1-9]\d|1[01]\d|12[0-7])$/.test(m.code)||
    !['press','release','toggle','hold','shift','value','relative','long','double'].includes(m.mode))
   throw Error('信号をラーニングしてください')
  if(m.code.includes(' Program ')&&!['press','toggle','value'].includes(m.mode))throw Error('Program Change は押したとき・トグル・値のいずれかを指定してください')
  if(m.step!=null&&(!Number.isFinite(m.step)||m.step<=0||m.step>1))throw Error('相対値の刻みが不正です')
  signals.transform(m.transform)
 }
 if(m.output){
  const {id,type,channel,number,on,off,mode,threshold}=m.output
  if(typeof id!=='string'||!id||!['Note','CC'].includes(type)||!Number.isInteger(channel)||channel<1||channel>16||
   ![number,on,off].every(x=>Number.isInteger(x)&&x>=0&&x<=127)||!['fixed','gate','follow'].includes(mode)||
   !Number.isFinite(threshold)||threshold<0||threshold>1)throw Error('MIDI OUT の設定を確認してください')
 }
}
export function createMapping({controls,midi,ready,notice,onConnection}){
 let access,watch,stopLearn,rows=[],feedbackRows=[],blocks=[],generation=0
 const routes=new Map()
 const pending=new Map()
 const monitors=new Set()
 function monitor(direction,id,bytes){
  for(const fn of monitors)try{fn(direction,id,bytes)}catch(e){warn(e)}
 }
 const held=new Map(),shifts=new Set(),outputs=new Map(),observers=new Set()
 const warn=e=>notice(e.message)
 // Relative ticks and repeated toggles can arrive before the engine replies.
 const read=path=>controls.inspect?.(path)?.base??pending.get(path)?.value??controls.read(path)
 function send(path,value){
  const token={value}
  if(value!==undefined)pending.set(path,token)
  controls.dispatch(path,value).catch(warn).finally(()=>{
   if(pending.get(path)===token)pending.delete(path)
  })
 }
 function release(row){
  const owners=held.get(row.path)
  if(owners?.delete(row)&&!owners.size){
   held.delete(row.path)
   if(owners.release)owners.release()
   else send(row.path,owners.base)
  }
  shifts.delete(row)
  clearTimeout(row.timer);row.down=false
 }
 function reset(){
  for(const row of rows){release(row);row.last=null;row.convert(null)}
 }
 const kindOf=path=>controls.kind?controls.kind(path):controls.list().find(x=>x.path===path)?.kind
 function invoke(row){
  const {path}=row
  const kind=kindOf(path)
  if(kind==='trigger')send(path)
  else if(kind==='boolean')send(path,!read(path))
 }
 function input(port,msg){
  if(!msg)return
  const matches=routes.get(port)?.get(msg.code)
  if(!matches)return
  const ok=ready()&&!stopLearn
  let used=false
  for(const row of matches){
   const {mode,path}=row
   if(mode==='value'||mode==='relative'){
    if(!ok||!!row.shift!==!!shifts.size||!msg.continuous&&!msg.down)continue
    const kind=kindOf(path)
    if(!kind)continue
    used=true
    const relative=msg.raw>=64?msg.raw-128:msg.raw
    let value=mode==='relative'?Math.min(1,Math.max(0,(read(path)??0)+relative*(row.step??.01))):row.convert(msg.value)
    if(kind==='boolean')value=typeof value==='boolean'?value:value>=.5
    send(path,value)
    continue
   }
   if(!msg.down){
    if(row.down){
     release(row);used=true
     if(ok&&mode==='release')invoke(row)
    }
    continue
   }
   if(row.down){used=true;continue}
   if(!ok||mode!=='shift'&&!!row.shift!==!!shifts.size)continue
   if(msg.pulse){
    if(mode==='toggle'||mode==='press')invoke(row)
    used=true;continue
   }
   row.down=true;used=true
   if(mode==='shift')shifts.add(row)
   else if(mode==='hold'){
    if(!held.has(path)){
     const owners=new Set()
     owners.base=!!read(path)
     held.set(path,owners)
     owners.release=controls.hold?.(path)
     if(!owners.release)send(path,true)
    }
    held.get(path).add(row)
   }else if(mode==='long')row.timer=setTimeout(()=>{if(row.down&&ready())invoke(row)},500)
   else if(mode==='double'){
    const now=performance.now()
    if(row.last!=null&&now-row.last<=300){invoke(row);row.last=null}
    else row.last=now
   }else if(mode!=='release')invoke(row)
  }
  return used
 }
 function feedback(){
  if(!access)return
  for(const row of feedbackRows){
   const out=row.output
   const port=access.outputs?.get(out.id)
   if(!port||port.state==='disconnected')continue
   try{
    const v=controls.read(row.path)
    if(v==null&&out.mode!=='fixed')continue
    const bytes=feedbackBytes(out,Number(v))
    if(outputs.get(row)===bytes[2])continue
    port.send(bytes);outputs.set(row,bytes[2]);monitor('OUT',out.id,bytes)
   }catch(e){warn(e)}
  }
 }
 function wire(){
  for(const off of blocks)off()
  blocks=[];outputs.clear()
  if(!access)return
  for(const port of access.inputs.values()){
   if(port.state==='disconnected')continue
   blocks.push(midi.input(port,e=>{
    monitor('IN',port.id,e.data)
    for(const fn of observers)try{fn(port.id,e.data,e.timeStamp)}catch(err){warn(err)}
    if(stopLearn&&stopLearn.port===port.id){
     const msg=eventMessage(e)
     if(msg&&(msg.down||msg.continuous)){
      const {done}=stopLearn;stopLearn=null;done(msg)
     }
     return true
    }
    return input(port.id,eventMessage(e))
   },2))
  }
  feedback()
 }
 function configure(list){
  const next=list.filter(m=>!m.disabled).map(m=>{validateMapping(m);return {...m,convert:signals.transform(m.transform)}})
  reset();rows=next;outputs.clear();routes.clear()
  feedbackRows=rows.filter(m=>m.output)
  for(const row of rows)if(row.input){
   if(!routes.has(row.input))routes.set(row.input,new Map())
   const port=routes.get(row.input)
   if(!port.has(row.code))port.set(row.code,[])
   port.get(row.code).push(row)
  }
  feedback()
 }
 async function connect(){
  if(access)return access
  const current=generation
  const next=await midi.connect()
  if(current!==generation)throw Error('MIDI 接続を取り消しました')
  if(access)return access
  access=next
  watch=midi.watch(access,({port})=>{
   if(port.state==='disconnected'){
    if(stopLearn?.port===port.id)stopLearn=null
    for(const row of rows)if(row.input===port.id){release(row);row.last=null}
   }
   if(port.state==='disconnected'||port.connection!=='open')wire()
   else feedback()
  })
  wire()
  onConnection?.()
  return access
 }
 function disconnect(){
  generation++;reset();pending.clear();watch?.();watch=null;access=null;stopLearn=null;wire()
  onConnection?.()
 }
 return Object.freeze({
  get access(){return access},connect,disconnect,configure,reset,feedback,
  learn(port,done){reset();stopLearn={port,done}},
  cancel(){stopLearn=null},
  monitor(fn){monitors.add(fn);return ()=>monitors.delete(fn)},
  subscribe(fn){observers.add(fn);return ()=>observers.delete(fn)},
  send(id,bytes,time){
   const port=access?.outputs?.get(id)
   if(!port||port.state==='disconnected')throw Error('MIDI OUT が未接続です')
   port.send(bytes,time)
   monitor('OUT',id,bytes)
  }
 })
}
