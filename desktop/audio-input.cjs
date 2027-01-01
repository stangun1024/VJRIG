const {execFile,spawn}=require('node:child_process')
const {createHash}=require('node:crypto')
const {bin}=require('./media-tools.cjs')

// Use the DirectShow moniker, even when multiple endpoints share a label.
function parseInputs(log){
 const devices=new Map()
 const pattern=/\] "([^\r\n]*)" \(audio\)\r?\n[^\r\n]*?Alternative name "(@device_[^":\r\n]+)"/g
 for(const [,label,name] of log.matchAll(pattern)){
  const id='dshow:'+createHash('sha256').update(name).digest('hex')
  devices.set(id,{label,name})
 }
 return devices
}

function listInputs(run){
 return new Promise((resolve,reject)=>{
  // The dummy source makes FFmpeg exit with a nonzero code after listing.
  run(bin('ffmpeg'),['-nostdin','-hide_banner','-list_devices','true','-f','dshow','-i','dummy'],
   {windowsHide:true,timeout:6000},(error,stdout,stderr)=>{
    if(error?.killed||typeof error?.code==='string')return reject(Error('Windows の録音機器を検索できませんでした'))
    resolve(parseInputs(stderr))
   })
 })
}

function audioInput({list=execFile,open=spawn}={}){
 let devices=new Map(),listing,current
 function dispose(){
  const s=current
  if(!s)return
  current=null
  clearTimeout(s.timer)
  s.child.kill()
  s.pending?.(null)
 }
 function start({id,token}){
  const device=devices.get(id)
  if(!device||typeof token!=='string'||!token)throw Error('録音機器を選び直してください')
  dispose()
  const child=open(bin('ffmpeg'),['-nostdin','-v','error','-f','dshow','-audio_buffer_size','50',
   '-i','audio='+device.name,'-vn','-ac','1','-ar','48000','-f','f32le','-flush_packets','1','pipe:1'],
   {windowsHide:true,stdio:['ignore','pipe','ignore']})
  const s=current={token,child,queue:[],sampleIndex:0}
  const end=()=>{if(current===s)dispose()}
  s.timer=setTimeout(end,6000)
  child.once('error',end)
  child.once('close',end)
  child.stdout.once('error',end)
  let rest=Buffer.alloc(0)
  child.stdout.on('data',bytes=>{
   if(current!==s)return
   rest=rest.length?Buffer.concat([rest,bytes]):bytes
   // Match the analyzer's 1024-sample blocks. Bound latency if rendering stalls.
   while(rest.length>=4096){
    const waveform=new Float32Array(1024)
    rest.copy(Buffer.from(waveform.buffer),0,0,4096)
    rest=rest.subarray(4096)
    const block={waveform,sampleIndex:s.sampleIndex}
    s.sampleIndex+=waveform.length
    if(s.pending){s.pending(block);s.pending=null}
    else{
     if(s.queue.length>=6)s.queue.shift()
     s.queue.push(block)
    }
   }
  })
 }
 async function action(op,value){
  if(op==='list'){
   listing??=listInputs(list).finally(()=>{listing=null})
   devices=await listing
   return Array.from(devices,([deviceId,{label}])=>({deviceId,label:label+'（DirectShow）'}))
  }
  if(op==='start')return start(value)
  const s=current
  if(!s||s.token!==value)return null
  if(op==='stop')return dispose()
  if(op!=='read'||s.pending)throw Error('録音機器の読み取りに失敗しました')
  s.timer.refresh()
  return s.queue.shift()??new Promise(resolve=>{s.pending=resolve})
 }
 return {action,dispose}
}
module.exports={audioInput,parseInputs}
