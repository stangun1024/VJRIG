import {AudioOutputs} from '../sdk/audio-outputs.mjs'
import {createAnalyzer,fftSize} from './audio-analysis.mjs'

function inputError(error,id){
 switch(error.name){
  case 'NotFoundError':
  case 'OverconstrainedError':
   return id==='default'?'既定の録音機器が見つかりません。Windows の「サウンド → 入力」を確認してください。':
    '選んだ録音機器が見つかりません。接続を確認し、解析入力を選び直してください。'
  case 'NotAllowedError':
   return 'マイクへのアクセスが拒否されました。Windows のマイク設定でデスクトップアプリのアクセス許可を確認してください。'
  case 'NotReadableError':
   return '録音機器を開けません。接続や他のアプリでの使用状況を確認してください。'
  default:return error.message
 }
}

// The engine owns both hardware buses, even when no controller is connected.
export function createAudio(db,gainFor,notice,feed){
class DeckAudio extends AudioOutputs {
 constructor(){
  super()
  this.channels={}
  this.buses={}
  this.webInputs=[]
  this.windowsInputs=[]
  this.analysis=null
  this.revision=0
  this.scan=0
  this.enabled=new Set()
  this.context=null
  this.restore()
  navigator.mediaDevices.addEventListener('devicechange',()=>this.refresh())
 }
 restore(){
  this.stopAnalysis()
  this.enabled.clear()
  this.revision++
  for(const bus of Object.values(this.buses))this.silence(bus)
  this.volume(db.phonesVolume??25)
  this.refresh()
 }
 get inputs(){return this.webInputs.concat(this.windowsInputs)}
 async refreshDevices(){
  await this.refresh()
  if(this.webInputs.length&&!this.tryWindows&&!this.analysis?.token){
   this.windowsInputs=[]
   return
  }
  try{this.windowsInputs=await host.audioInput('list')}
  catch{notice('Windows の録音機器を検索できませんでした')}
 }
 async refresh(){
  const scan=++this.scan
  let devices
  try{devices=await navigator.mediaDevices.enumerateDevices()}
  catch{notice('音声機器の一覧を取得できませんでした')}
  if(scan!==this.scan)return
  // A default or anonymous entry can be the only input visible before permission.
  this.hasInput=devices?.some(d=>d.kind==='audioinput')
  devices??=[]
  this.devices=devices.filter(d=>d.kind==='audiooutput')
  this.webInputs=devices.filter(d=>d.kind==='audioinput'&&d.deviceId&&!['default','communications'].includes(d.deviceId))
  const lost=db.phonesDevice&&!this.device(db.phonesDevice)
  if(lost||this.conflict(db.phonesDevice,db.programDevice,db.audio)){
   if(this.enabled.size)notice('出力先が変わったためヘッドホンCUEを解除しました')
   this.enabled.clear()
  }

  this.route()
 }
 init(){
  if(this.context)return
  const ctx=new AudioContext({sinkId:{type:'none'},latencyHint:'interactive'})
  this.context=ctx
  for(const name of ['program','phones']){
   const stream=ctx.createMediaStreamDestination()
   const output=new Audio()
   output.muted=true
   output.srcObject=stream.stream
   const bus=this.buses[name]={output,stream,id:null,ready:false}
   output.onerror=()=>this.failed(bus)
  }
 }
 stopAnalysis(){
  const active=this.analysis
  if(!active)return
  this.analysis=null
  for(const channel of Object.values(this.channels)){
   if(!channel.tap)continue
   channel.source.disconnect(channel.tap)
   channel.tap.disconnect()
   delete channel.tap
  }
  active.input?.disconnect()
  if(active.token)host.audioInput('stop',active.token).catch(()=>{})
  active.stream?.getTracks().forEach(t=>t.stop())
  if(active.node){
   active.node.port.onmessage=null
   active.node.port.postMessage('stop')
   active.node.disconnect()
  }
  feed.push(null)
 }
 tap(d,channel){
  const active=this.analysis
  if(!active?.node||active.source!=='master'&&active.source!=='deck:'+d)return
  // This branch never touches the PROGRAM or headphones gain nodes.
  channel.tap=this.context.createGain()
  channel.tap.gain.value=active.source==='master'?gainFor(d):1
  channel.source.connect(channel.tap).connect(active.node)
 }
 async windowsInput(active,failed){
  const token=active.token=crypto.randomUUID()
  const analyze=createAnalyzer(active.source,48000)
  try{
   await host.audioInput('start',{id:active.source.slice(6),token})
   while(this.analysis===active){
    const block=await host.audioInput('read',token)
    if(this.analysis!==active)return
    if(!block)return failed('DirectShow 入力が停止しました。接続と他のアプリでの使用状況を確認してください。')
    feed.push(analyze(block))
   }
  }catch{failed('DirectShow で録音機器を開けません。機器を選び直してください。')}
 }
 async analyze(source){
  if(source===(this.analysis?.source??''))return
  this.stopAnalysis()
  if(!source)return
  const active=this.analysis={source}
  const failed=message=>{
   if(this.analysis!==active)return
   this.stopAnalysis()
   notice('音声解析を停止しました　'+message)
  }
  if(source.startsWith('input:dshow:')){
   this.windowsInput(active,failed)
   return
  }
  try{
   this.init()
   const ctx=this.context
   this.worklet??=ctx.audioWorklet.addModule(new URL('./audio-blocks.mjs',import.meta.url))
    .catch(e=>{this.worklet=null;throw e})
   await this.worklet
   if(this.analysis!==active)return
   if(source.startsWith('input:')){
    const id=source.slice(6)
    let stream
    try{
     stream=await navigator.mediaDevices.getUserMedia({audio:{
      ...(id==='default'?{}:{deviceId:{exact:id}}),echoCancellation:false,noiseSuppression:false,autoGainControl:false
     }})
    }catch(e){
     if(this.analysis!==active)return
     this.tryWindows=['NotFoundError','OverconstrainedError','NotReadableError'].includes(e.name)
     failed(inputError(e,id))
     this.refresh()
     return
    }
    if(this.analysis!==active){stream.getTracks().forEach(t=>t.stop());return}
    this.tryWindows=false
    active.stream=stream
    const track=stream.getAudioTracks()[0]
    track.onended=()=>failed('入力機器が切断されました')
    active.input=ctx.createMediaStreamSource(stream)
    this.refresh()
   }
   await ctx.resume()
   if(this.analysis!==active)return
   const analyze=createAnalyzer(source,ctx.sampleRate)
   const node=active.node=new AudioWorkletNode(ctx,'vj-audio-blocks',{
    channelCount:1,channelCountMode:'explicit',outputChannelCount:[1],processorOptions:{size:fftSize}
   })
   node.onprocessorerror=()=>failed('解析処理に失敗しました')
   node.port.onmessage=({data})=>{if(this.analysis===active)feed.push(analyze(data))}
   active.input?.connect(node)
   for(const [d,channel] of Object.entries(this.channels))this.tap(d,channel)
   node.connect(ctx.destination)
  }catch(e){failed(e.message)}
 }
 attach(d,video,asset){
  if(!video||asset.hasAudio===false)return
  try{
   this.init()
   const ctx=this.context
   const source=ctx.createMediaElementSource(video)
   const channel=this.channels[d]={source}
   for(const [name,bus] of Object.entries(this.buses)){
    const gain=channel[name]=ctx.createGain()
    gain.gain.value=0
    source.connect(gain).connect(bus.stream)
   }
   this.tap(d,channel)
   // createMediaElementSource has taken ownership of the media element's audio.
   video.volume=1;video.muted=false
   this.route()
  }catch(e){
   video.muted=true
   this.detach(d)
   notice('音声経路を作成できません。映像のみ再生します')
   console.warn(e)
  }
 }
 detach(d){
  this.enabled.delete(d)
  const channel=this.channels[d]
  if(channel){
   for(const node of Object.values(channel))node.disconnect()
   delete this.channels[d]
  }
  this.route()
 }
 silence(bus){
  bus.output.muted=true
  bus.output.pause()
  bus.ready=false
  bus.id=null
 }
 failed(bus){
  this.silence(bus)
  if(bus===this.buses.phones)this.enabled.clear()
  this.update()
  notice(bus===this.buses.phones?'ヘッドホン出力を停止しました。機器を確認してください':'本番音声を出力できません。機器を確認してください')
 }
 async activate(bus,id,revision){
  if(bus.ready&&bus.id===id&&!bus.output.paused)return
  this.silence(bus)
  try{
   if(id||bus.output.sinkId)await bus.output.setSinkId(id)
   if(revision!==this.revision)return
   await this.context.resume()
   if(revision!==this.revision)return
   await bus.output.play()
   if(revision!==this.revision)return
   if(id&&bus.output.sinkId!==id)throw Error('出力先が一致しません')
   bus.id=id;bus.ready=true
   this.update()
   bus.output.muted=false
  }catch(e){
   if(revision===this.revision)this.failed(bus)
  }
 }
 route(){
  const revision=++this.revision
  const phones=db.phonesDevice,program=db.programDevice||''
  if(!this.canMonitor(db))this.enabled.clear()
  if(this.context){
   const programOn=db.audio&&(!program||this.device(program))&&Object.keys(this.channels).length
   const targets={program:programOn?program:null,phones:this.enabled.size?phones:null}
   for(const [name,bus] of Object.entries(this.buses)){
    const id=targets[name]
    if(id===null){this.silence(bus);continue}
    if(bus.ready&&bus.id===id)continue
    this.silence(bus)
    // Serialize switches so that a late result can't replace a newer device.
    bus.pending=(bus.pending||Promise.resolve()).then(()=>{
     if(revision===this.revision)return this.activate(bus,id,revision)
    })
   }
  }
  this.update()
 }
 gains(){
  const count=this.enabled.size||1
  for(const [d,channel] of Object.entries(this.channels)){
   const master=this.analysis?.source==='master'?channel.tap:null
   const routed=db.audio&&this.buses.program.ready
   const gain=master||routed?gainFor(d):0
   if(master&&master.gain.value!==gain)master.gain.value=gain
   const program=routed?gain:0
   const phones=this.enabled.has(d)&&this.buses.phones.ready?db.phonesVolume/100/count:0
   if(channel.program.gain.value!==program)channel.program.gain.value=program
   if(channel.phones.gain.value!==phones)channel.phones.gain.value=phones
  }
 }
 volume(value){
  db.phonesVolume=Math.max(0,Math.min(100,Math.round(value)))
  this.gains()
 }
 toggle(d){
  if(!this.channels[d])return notice('音声付きの動画をロードしてください')
  if(!this.canMonitor(db)){
   notice('ヘッドホン出力先を確認してください')
   return
  }
  if(this.enabled.has(d))this.enabled.delete(d)
  else this.enabled.add(d)
  this.route()
 }
 update(){this.gains()}
 snapshot(){
  return {devices:this.devices.map(({deviceId,groupId,label})=>({deviceId,groupId,label})),
   inputs:this.inputs.map(({deviceId,label})=>({deviceId,label})),hasInput:this.hasInput,analysis:this.analysis?.source??'',
   enabled:[...this.enabled],channels:Object.keys(this.channels)}
 }
}
return new DeckAudio()
}
