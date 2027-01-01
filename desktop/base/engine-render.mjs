import {catalog,reportPackage} from '../addons/catalog.mjs'
import {bindVideo} from './video-graph.mjs'

export function canvas(width=1920,height=1080,read=false){
 const c=document.createElement('canvas')
 c.width=width;c.height=height
 return c.getContext('2d',{alpha:false,willReadFrequently:read})
}

export function engineRenderer(scene){
 const {addons,unavailable,enabled,transport,notice,bindLayers,surfaces,layerFor,failed,
  mixer,slotActive,effective,fxState,audioMixer,db,ctx,base}=scene
 let frameId=0
 const outputs=catalog.filter(m=>m.kind==='output')
 const overlays=catalog.filter(m=>m.kind==='overlay'||m.liveInput)
 const effects=catalog.filter(m=>m.kind==='effect')
 function draw(id,ctx,settings,isolated=true,layer=null){
  const {boundLayers,video}=scene
  if(!enabled(id)||failed.has(layer??id)||unavailable.has(id))return
  if(isolated)ctx.save()
  try{
   if(layer&&(boundLayers.has(layer.id)||video?.layers.has(layer.id)))layerFor(layer).draw(ctx,settings,frameId)
   else addons.get(id).draw(ctx,settings)
  }
  catch(e){failed.add(layer??id);reportPackage(catalog.find(m=>m.id===id),e);notice((layer?.id??id)+' を停止しました　'+e.message)}
  finally{if(isolated)ctx.restore()}
 }
 // The preview branch taps the image before layers. It never invokes outputs,
 // opens a device or changes the live transport.
 let draft
 function previewGraph(value){
  const {graph}=scene
  draft?.video.dispose();draft=null
  if(!value)return
  const next={...graph,...value}
  const allowed=new Set(catalog.filter(m=>m.preview).map(m=>m.id))
  if([...next.layers,...next.video.nodes].some(n=>!allowed.has(n.addon)))throw Error('下書きプレビューに未対応のアドオンがあります')
  const layers=bindLayers(next),output=canvas(480,270),mix=canvas(480,270)
  const liveFaders=new Set(next.video.nodes.filter(n=>n.addon==='video.blend'&&
   graph.video?.nodes.some(old=>old.id===n.id&&old.settings?.amount===n.settings?.amount)).map(n=>'node:'+n.id))
  const video=bindVideo(next,catalog,{source:transport.source,addons,notice,boundLayers:layers,
   row:d=>mixer().row?.(d),master:()=>mixer().master,
   moduleValues:{get:id=>liveFaders.has(id)?scene.moduleValues.get(id):undefined},
   canvas:id=>(id==='mix'?mix:output).canvas,
   allocate:(w,h)=>surfaces.acquire(Math.max(1,Math.round(w/4)),Math.max(1,Math.round(h/4))),release:surfaces.release})
  draft={graph:next,video,output,mix,last:-Infinity,pending:true}
 }
 function drawPreview(now){
  const d=draft
  if(!d||!d.pending||now-d.last<80)return
  d.last=now;d.pending=false;d.video.begin(frameId,now)
  const out=d.output
  out.reset()
  out.fillStyle='#000';out.fillRect(0,0,480,270)
  drawBase(out,d.mix,d.video,now,d)
  for(const l of d.graph.layers)drawLayerOutput(out,d.video,l)
  mixer().live?.overlay(out)
  if(db.layers?.visible){
   out.save();out.scale(.25,.25);addons.get('text').draw(out,db.layers);out.restore()
  }
 }
 function previewImage(id){
  if(!draft||scene.black)return
  draft.pending=true
  if(id==='program')return draft.output.canvas
  return draft.video.read(id+'.out')
 }
 function paint(c,d,alpha=1,read=transport.source){
  const {black,video}=scene
  const {width:w,height:h}=c.canvas,el=d==='program'?ctx.canvas:
   d.startsWith('draft:')?previewImage(d.slice(6)):
   d.startsWith('video:')?(black?null:d==='video:mix.out'?base.canvas:video?.read(d.slice(6))):read(d)
  const width=el?.videoWidth||el?.naturalWidth||el?.width,height=el?.videoHeight||el?.naturalHeight||el?.height
  c.globalAlpha=alpha;c.fillStyle='#000'
  if(d.startsWith('video:')||d.startsWith('draft:'))c.fillRect(0,0,w,h)
  if(!width||!height||el.readyState<2)c.fillRect(0,0,w,h)
  else{
   // Blend each letterbox only once, including the bars at the edges.
   const s=Math.min(w/width,h/height),x=(w-width*s)/2,y=(h-height*s)/2
   if(x>0){c.fillRect(0,0,x,h);c.fillRect(w-x,0,x,h)}
   if(y>0){c.fillRect(0,0,w,y);c.fillRect(0,h-y,w,y)}
   c.drawImage(el,x,y,width*s,height*s)
  }
  c.globalAlpha=1
 }
 function drawLayerOutput(target,v,l){
  const key='layer:'+l.id
  const image=v.programInput(key)
  if(image)target.drawImage(image,0,0,target.canvas.width,target.canvas.height)
 }
 function drawBase(target,mix,v,now,preview=false){
  const {routes,video}=scene
  const read=v?.manualMix?v.mixSource:transport.source
  if(!v?.routing&&preview&&!v.manualMix&&!video?.manualMix)mix.drawImage(base.canvas,0,0,mix.canvas.width,mix.canvas.height)
  else if(!v?.routing)mixer().draw(mix,routes,read)
  const override=v?.manual.get('program.mix')
  const image=v?v.programInput('mix'):mix.canvas
  if(image&&(v?.routing||(override&&!v.programFromMix)||!mixer().onAir||routes.some(d=>slotActive(d)&&read(d)))){
   target.save()
   if(!preview)for(const m of effects)draw(m.id,target,fxState(),false)
   mixer().live?.background(target)
   if(v?.routing)target.globalAlpha=mixer().master??1
   target.drawImage(image,0,0,target.canvas.width,target.canvas.height);target.restore()
  }
  for(const m of overlays){
   if(!preview)draw(m.id,target,now)
   else if(m.preview){
    target.save()
    if(!m.liveInput)target.scale(.25,.25)
    try{if(enabled(m.id))addons.get(m.id)?.draw(target,now)}finally{target.restore()}
   }
  }
 }
 function render(now){
  const {video,graph,black,projector}=scene
  frameId++
  video?.begin(frameId,now)
  transport.advance();mixer().advance(now);scene.advanceFaders(now);audioMixer.gains()
  ctx.fillStyle='#000';ctx.fillRect(0,0,1920,1080)
  if(!black){
   drawBase(ctx,base,video,now)
   if(draft)try{drawPreview(now)}catch(e){previewGraph(null);notice('下書きの描画に失敗　'+e.message)}
   for(const layer of graph.layers){
    if(graph.video?.disconnected?.includes('program.layer:'+layer.id))continue
    if(video?.manual.has('program.layer:'+layer.id))drawLayerOutput(ctx,video,layer)
    else draw(layer.addon,ctx,effective(layer),true,layer)
   }
   mixer().live?.overlay(ctx)
   if(db.layers?.visible)draw('text',ctx,db.layers)
  }
  if(projector&&!projector.closed)
   projector.document.querySelector('canvas')?.getContext('2d').drawImage(ctx.canvas,0,0)
  for(const m of outputs)draw(m.id,ctx,now)
  scene.clearPixels()
 }
 return {get frameId(){return frameId},paint,previewGraph,render}
}

export function startRendering(render){
 // A hidden window's animation callbacks may drop to 1 Hz. Use a monotonic
 // deadline in the engine and skip missed slots instead of replaying them.
 const framePeriod=1000/60
 let nextFrame=performance.now(),lastFrame=nextFrame
 const metrics={frames:0,maxGap:0,missed:0,renderMs:0}
 function tick(){
  const now=performance.now()
  if(now<nextFrame-0.5){
   setTimeout(tick,Math.ceil(nextFrame-now))
   return
  }
  try{
   render(now)
   metrics.frames++
   metrics.renderMs+=performance.now()-now
   metrics.missed+=Math.max(0,Math.round((now-lastFrame)/framePeriod)-1)
   metrics.maxGap=Math.max(metrics.maxGap,now-lastFrame)
   lastFrame=now
  }finally{
   const end=performance.now()
   nextFrame+=framePeriod
   if(nextFrame<end-framePeriod)nextFrame=end
   setTimeout(tick,Math.max(0,Math.ceil(nextFrame-end)))
  }
 }
 tick()
 return metrics
}
