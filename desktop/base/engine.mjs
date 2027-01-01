import {usesMixNodes} from '../sdk/compatibility.mjs'
import {engineLink} from './engine-link.mjs'
import {graphChanges,sameData} from './state-changes.mjs'
import {engineAddons,mixerConfiguration,prepareInitialMixer} from './engine-addons.mjs'
import {canvas,engineRenderer,startRendering} from './engine-render.mjs'
import {protectLoad} from './protection.mjs'
import {components} from './components.mjs'
import {bindVideo,createSurfacePool} from './video-graph.mjs'
import {createAudio} from './audio.mjs'
import {createAudioFeed} from './audio-feed.mjs'
import {createTransport} from './transport.mjs'
import {defaults,validate,readWorkspaceGraph} from './graph.mjs'
import {catalog,reportPackage} from '../addons/catalog.mjs'
import {settingsFor} from './options.mjs'
import {liveCommands} from './engine-commands.mjs'
import {mixValueKey} from './mix-nodes.mjs'

const notice=host.message,db=await host.engineSettings()
let warning=''
let graph=readWorkspaceGraph(db.graph??defaults(),catalog,{recover:true,warn:message=>warning=message})
let sendAnalysis
const enabled=id=>!graph.disabled.includes(id)
const mixer=()=>addons.get(graph.mixer)
let routes
const gain=d=>output.black?0:video?.routing?.gain(d)??mixer().gain(d,routes)
const layerFor=l=>video?.layers.get(l.id)??boundLayers.get(l.id)??addons.get(l.addon)
const {moduleValues,fxState,output,perform,advanceFaders,resetValues,primaryValue}=liveCommands(()=>graph)
const effective=l=>moduleValues.has('layer:'+l.id)?{...l.settings,opacity:moduleValues.get('layer:'+l.id)}:l.settings
const slotActive=d=>mixer().onAir?.(d,routes)??gain(d)>0
const onAir=d=>!output.black&&(video?video.onAir(d,slotActive):slotActive(d)||
 graph.layers.some(l=>enabled(l.addon)&&!failed.has(l)&&layerFor(l)?.onAir?.(d,effective(l))))
const feed=createAudioFeed(analysis=>sendAnalysis?.(analysis))
const audioMixer=createAudio(db,gain,notice,feed)
const transport=createTransport({audio:audioMixer,notice,db,active:onAir,
 protect:d=>protectLoad(transport.snapshot(),d,graph.channels)})
const ctx=canvas(),base=canvas()
let outputPixels,video,boundLayers
const failed=new Set(),statusErrors=new WeakSet()
const surfaces=createSurfacePool((width,height)=>{
 const c=document.createElement('canvas')
 c.width=width;c.height=height
 return c.getContext('2d')
})
const paint=(...args)=>renderer.paint(...args)
const sdk={components,audio:feed.api,transport,source:transport.source,paint,notice,sendPixels:host.spout,capture:host.capture,
 videoIO:host.videoIO,recording:host.recording,onFinishRecording:host.onFinishRecording,
 settings:id=>settingsFor(catalog.find(m=>m.id===id),graph)}
const {addons,unavailable,prepare,bindLayers}=engineAddons(sdk,{
 pixels:()=>outputPixels??=ctx.getImageData(0,0,1920,1080).data,
 program:()=>ctx.canvas,warn:message=>{warning=message}
})
const renderer=engineRenderer({
 ctx,base,addons,unavailable,enabled,transport,notice,bindLayers,surfaces,layerFor,failed,
 mixer,slotActive,effective,fxState,audioMixer,db,moduleValues,advanceFaders,clearPixels:()=>{outputPixels=null},
 get graph(){return graph},get routes(){return routes},get video(){return video},
 get boundLayers(){return boundLayers},get black(){return output.black},get projector(){return output.projector}
})
const {previewGraph}=renderer
await prepareInitialMixer(graph,{prepare,unavailable},selection=>{
 ;({graph,routes}=selection)
 transport.configure(graph.decks)
})
mixer().configure?.(graph,true)
boundLayers=bindLayers(graph,true)
function videoFor(next,bindings=boundLayers){
 if(!next.video&&!next.layers.some(l=>l.addon==='route'))return
 const v=bindVideo(next,catalog,{
  source:transport.source,addons,notice,moduleValues,boundLayers:bindings,
  row:d=>mixer().row?.(d),master:()=>mixer().master,
  onError:(addon,error)=>reportPackage(catalog.find(s=>s.id===addon),error),
  canvas:id=>output.black?null:(id==='mix'?base:ctx).canvas,
  allocate:surfaces.acquire,release:surfaces.release
 })
 if(v.missing.length)notice('未接続の映像ノード　'+v.missing.join('、'))
 return v
}
try{video=videoFor(graph)}catch(e){warning='映像配線を無効にしました　'+e.message}
async function configure(next,workspace){
 validate(next,catalog)
 await prepare(next)
 if(unavailable.has(next.mixer))throw Error('ミキサーを起動できません')
 const changes=graphChanges(graph,next,workspace)
 const nextLayers=changes.bindings?bindLayers(next):boundLayers
 const nextVideo=changes.video?videoFor(next,nextLayers):video
 const previousVideo=video
 try{
  if(nextVideo&&nextVideo!==video&&!output.black){
   nextVideo.begin(renderer.frameId,performance.now())
   nextVideo.check(workspace?null:video,!workspace&&routes.some(d=>transport.loaded(d)&&onAir(d)))
  }
  commitConfiguration(next,workspace,nextLayers,nextVideo,changes)
 }finally{
  if(previousVideo!==video)previousVideo?.dispose()
  if(nextVideo!==video)nextVideo?.dispose()
 }
}
function commitConfiguration(next,workspace,nextLayers,nextVideo,changes){
 for(const id of next.disabled)if(enabled(id)){
  try{addons.get(id)?.dispose?.()}catch(e){notice(id+'　'+e.message)}
  addons.delete(id)
 }
 const target=addons.get(next.mixer)
 if(changes.inheritMix)target.mix(mixer().value)
 if(changes.mixer)target.configure?.(next,changes.reset)
 if(workspace){
  for(const m of catalog)if(m.liveInput)addons.get(m.id)?.dispose()
  for(const key of ['audio','programDevice','phonesDevice','phonesVolume','preview','protect','layers'])db[key]=workspace[key]
  audioMixer.restore()
 }
 if(workspace||next.mixer!==graph.mixer||!next.channels&&next.ui!==graph.ui)mixer().live?.reset()
 if(changes.values)resetValues(next,workspace)
 if(nextVideo?.routing&&next.video!==graph.video){
  for(const n of next.video.nodes){
   const id='node:'+n.id,signal=nextVideo.routing.mixes.get(id)
   if(!signal)continue
   const key=mixValueKey(n)
   signal.setSlots(n.settings.slots)
   if(sameData(moduleValues.get(key),n.settings.slots))moduleValues.delete(key)
  }
 }
 nextVideo?.routing?.invalidate()
 ;({graph,routes}=mixerConfiguration(next))
 boundLayers=nextLayers;video=nextVideo;failed.clear()
 if(audioMixer.analysis?.source.startsWith('deck:')&&!graph.decks.includes(audioMixer.analysis.source.slice(5)))audioMixer.stopAnalysis()
 transport.configure(graph.decks,!!workspace)
 audioMixer.gains()
}
function state(){
 const io={}
 for(const [id,addon] of addons){
  if(typeof addon.ioStatus!=='function'||statusErrors.has(addon))continue
  try{io[id]=addon.ioStatus()}catch(e){
   statusErrors.add(addon);reportPackage(catalog.find(m=>m.id===id),e);notice(id+' の状態を取得できません　'+e.message)
  }
 }
 return {graph,fx:fxState(),moduleValues:Object.fromEntries(moduleValues),warning,io,
  mixerLive:graph.channels||graph.mixer!=='mixer'?mixer().live?.snapshot():null,mix:usesMixNodes(graph.video)?primaryValue():mixer().value,deck:transport.snapshot(),audio:audioMixer.snapshot(),
  active:[...addons].filter(([,a])=>a.active).map(([id])=>id),projecting:!!output.projector&&!output.projector.closed}
}
async function command(op,value,d){
 switch(op){
  case 'diagnostics':return {...metrics,transfer,now:performance.now(),surfaces:surfaces.size,
   nodes:video?.stats??[],missing:[...unavailable,...video?.missing??[]]}
  case 'previewGraph':return previewGraph(value)
  case 'configure':await configure(value);break
  case 'checkWorkspace':{
   const next=readWorkspaceGraph(value,catalog)
   await prepare(next)
   if(unavailable.has(next.mixer))throw Error('ミキサーを起動できません')
   videoFor(next,bindLayers(next))?.dispose()
   break
  }
  case 'workspace':{
   previewGraph(null)
   const settings=await host.engineSettings()
   warning=''
   await configure(readWorkspaceGraph(settings.graph??defaults(),catalog),settings)
   if(warning)notice(warning)
   break
  }
  default:{
   const routing=video?.routing
   routing?.invalidate()
   return perform(op,value,d,{addons,enabled,mixer,routes,db,audioMixer,transport,routing})
  }
 }
 audioMixer.gains()
}
const transfer={graphs:0,polls:0,sent:0,reused:0,bytes:0}
sendAnalysis=engineLink({command,state,transport,paint,feed,canvas,stats:transfer,
 reset(){previewGraph(null);mixer().live?.release()}
})
setInterval(()=>{
 const data=Object.entries(transport.snapshot()).map(([deck,a])=>({
  deck,assetId:a.id||null,positionUs:Math.round(a.pos*1e6),playing:a.playing&&a.rate>0,onAir:a.onAir
 }))
 host.status(data)
},200)
window.addEventListener('pagehide',()=>video?.dispose())
const metrics=startRendering(renderer.render)
host.link()
export {transport,audioMixer,ctx,db,state,metrics}
