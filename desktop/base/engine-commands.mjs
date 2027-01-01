import {usesMixNodes,usesLocalInputs} from '../sdk/compatibility.mjs'
import {primary,faders,changeInput,isMix,mixValueKey,mixSlots} from './mix-nodes.mjs'
import {transitionValue} from './graph.mjs'
import {modelFor,routingInfo} from './channel-model.mjs'
import {catalog} from '../addons/catalog.mjs'
import {fxFields,fxSettings,neutralFx,aliasFx} from './fx.mjs'

const audioCommands={
 refreshAudioDevices(graph,value,d,{audioMixer}){
  return audioMixer.refreshDevices()
 },
 analysis(graph,value,d,{audioMixer}){
  if(value!==''&&value!=='master'&&value!=='input:default'&&
     !graph.decks.some(deck=>'deck:'+deck===value)&&!audioMixer.inputs.some(input=>'input:'+input.deviceId===value))
   throw Error('解析入力が見つかりません')
  return audioMixer.analyze(value)
 },
 audio(graph,value,d,{db,audioMixer}){
  for(const key of ['audio','programDevice','phonesDevice','protect','preview'])db[key]=value[key]
  if(d&&audioMixer.channels[d])audioMixer.enabled.add(d)
  audioMixer.route()
 },
 listen(graph,value,d,{audioMixer}){audioMixer.toggle(d)},
 volume(graph,value,d,{audioMixer}){audioMixer.volume(value)}
}

// Preserve provider precedence and the return value of forwarded commands.
function forward(graph,op,value,d,{addons,enabled,mixer,transport}){
 if(graph.channels&&modelFor(graph).commands?.includes(op)&&typeof mixer()[op]==='function')
  return mixer()[op](value)
 const addon=catalog.find(m=>addons.has(m.id)&&m.commands.includes(op))
 if(!addon)return transport.command(op,d,value)
 if(!enabled(addon.id))throw Error('アドオンが無効です')
 return addons.get(addon.id)[op](value)
}

// Live values are local to the renderer and never mutate the saved graph.
export function liveCommands(read){
 const output={black:false,projector:null}
 const moduleValues=new Map(),fades=new Map()
 const position=n=>n?(moduleValues.get('node:'+n.id)??n.settings.amount):0
 function advanceFaders(now){
  for(const [id,f] of fades){
   const v=transitionValue(f.from,f.to,now-f.at,f.duration)
   moduleValues.set(id,v)
   if(v===f.to)fades.delete(id)
  }
 }
 function resetValues(next,workspace){
  const keep=new Map(),previous=faders(read())
  if(!workspace)for(const n of faders(next)){
   const id='node:'+n.id
   if(moduleValues.has(id)&&previous.some(old=>old.id===n.id&&old.settings.amount===n.settings.amount))
    keep.set(id,moduleValues.get(id))
  }
  moduleValues.clear()
  for(const [id,value] of keep)moduleValues.set(id,value)
  for(const id of fades.keys())if(!keep.has(id))fades.delete(id)
 }
 // Compatibility projection for old controllers and external effect add-ons.
 function fxState(){
  const n=aliasFx(read())
  return {...(n?moduleValues.get('node:'+n.id)??fxSettings(n.settings,true):{...neutralFx,on:false}),black:output.black}
 }
 function updateFx(id,values){
  const node=read().video?.nodes.find(n=>'node:'+n.id===id&&n.addon==='video.fx')
  if(!node)throw Error('FX の接続先がありません')
  const next={...moduleValues.get(id)??fxSettings(node.settings,true)}
  for(const [key,v] of Object.entries(values)){
   const f=fxFields[key]
   if(!Object.hasOwn(fxFields,key)||(f.type==='boolean'?typeof v!=='boolean':
    f.type==='select'?!Object.hasOwn(f.choices,v):!Number.isFinite(v)||v<f.min||v>f.max))
    throw Error('FX の値が不正です')
   next[key]=v
  }
  moduleValues.set(id,next)
 }

 function setValue(id,value){
  fades.delete(id)
  moduleValues.set(id,value)
 }
 function selectedMix(graph,d){
  const node=d?faders(graph).find(n=>'node:'+n.id===d):primary(graph)
  if(!node)throw Error('操作する A/B MIX がありません')
  return node
 }
 const mixCommands={
  mix(graph,value,d,{mixer}){
   if(!usesMixNodes(graph.video)){
    if(!Number.isFinite(value))throw Error('フェーダーの値が不正です')
    if(graph.channels&&!routingInfo(graph).fade)throw Error('現在の合成方法ではフェーダーを使用できません')
    mixer().mix(value)
    return
   }
   const n=selectedMix(graph,d)
   if(!Number.isFinite(value)||value<0||value>100)throw Error('フェーダーの値が不正です')
   setValue('node:'+n.id,value)
  },
  transition(graph,value,d,{mixer,routes,routing,transport}){
   if(!usesMixNodes(graph.video)){
    if(!Number.isFinite(value)||value<0)throw Error('フェード時間が不正です')
    mixer().transition(value,routes)
    return
   }
   const n=selectedMix(graph,d)
   if(!Number.isFinite(value)||value<0)throw Error('フェーダーの値が不正です')
   const id='node:'+n.id,from=position(n),to=from<50?100:0
   const targets=routing.targets(id,Number(!!to))
   const loaded=targets.filter(deck=>transport.loaded(deck))
   if(targets.length&&!loaded.length)throw Error('切替先に素材をロードしてください')
   for(const deck of loaded)transport.start(deck)
   if(value)fades.set(id,{from,to,duration:value,at:performance.now()})
   else setValue(id,to)
  },
  mixInput(graph,{id,key,field,value}){
   const n=graph.video?.nodes.find(n=>'node:'+n.id===id)
   if(!usesLocalInputs(graph.video)||!isMix(n))throw Error('操作する MIX がありません')
   moduleValues.set(mixValueKey(n),changeInput(n,mixSlots(n,moduleValues),key,field,value))
  }
 }
 const videoCommands={
  moduleValue(graph,{id,key,value}){
   const layer=graph.layers.find(l=>'layer:'+l.id===id)
   const node=graph.video?.nodes.find(n=>'node:'+n.id===id)
   if(node?.addon==='video.fx')return updateFx(id,key==='reset'?neutralFx:{on:true,[key]:value})
   const allowed=layer?'opacity':node?.addon==='video.blend'?'amount':null
   if(!allowed||key!==allowed||!Number.isFinite(value)||value<0||value>100)
    throw Error('映像処理の値が不正です')
   setValue(id,value)
  },
  fx(graph,{black,...patch},d){
   if(Object.keys(patch).length)updateFx(d??'node:'+graph.fxAlias,patch)
   if(typeof black==='boolean')output.black=black
  },
  caption(graph,value,d,{db}){db.layers=value}
 }
 const projectorCommands={
  async project(graph,value){
   await host.target(value)
   if(!output.projector||output.projector.closed)output.projector=window.open('projector.html','program')
  },
  endProject(){output.projector?.close()}
 }
 const commands={...mixCommands,...videoCommands,...audioCommands,...projectorCommands}
 async function perform(op,value,d,env){
  const graph=read()
  if(!Object.hasOwn(commands,op))return forward(graph,op,value,d,env)
  const pending=commands[op](graph,value,d,env)
  // Synchronous controls must update gains before the next event arrives.
  if(pending)await pending
  env.routing?.invalidate()
  env.audioMixer.gains()
 }
 return {output,moduleValues,fxState,perform,advanceFaders,resetValues,primaryValue:()=>position(primary(read()))}
}
