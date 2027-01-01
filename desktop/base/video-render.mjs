export function available(el){
 return el&&!(el.readyState<2)&&(el.videoWidth||el.naturalWidth||el.width)&&(el.videoHeight||el.naturalHeight||el.height)
}
function fit(ctx,el,x,y,width,height){
 const w=el.videoWidth||el.naturalWidth||el.width,h=el.videoHeight||el.naturalHeight||el.height
 const s=Math.min(width/w,height/h)
 ctx.drawImage(el,x+(width-w*s)/2,y+(height-h*s)/2,w*s,h*s)
}

export function createSurfacePool(create,limit=4){
 const free=[]
 return {
  acquire(w,h){
   const i=free.findIndex(c=>c.canvas.width===w&&c.canvas.height===h)
   return i<0?create(w,h):free.splice(i,1)[0]
  },
  release(ctx){
   if(free.length>=limit){ctx.canvas.width=0;return}
   ctx.reset?.()
   free.push(ctx)
  },
  get size(){return free.length}
 }
}

// Each renderer owns at most one surface. Drop the reference before a
// resize so a failed allocation cannot release the previous surface twice.
function renderTarget(env,scope){
 let target,width,height
 function release(){
  const previous=target
  target=null
  if(previous)env.release?.(previous)
 }
 scope.own(release)
 return (w,h)=>{
  if(!target||width!==w||height!==h){
   release()
   target=env.allocate(w,h)
   width=w;height=h
  }
  return target
 }
}

export function layerReader({id,n,source,decks,manual,layers,graph,env,scope,clock}){
 const l=n.config,addon=env.addons.get(l.addon)
 if(source&&manual.has(id+'.in')){
  const renderer=addon?.bindLayers?addon.bindLayers([l],source.read).get(l.id):addon
  layers.set(n.layer,{
   ready:()=>!!source.read(),
   onAir:(d,s)=>s.opacity>0&&decks.includes(d),
   draw(ctx,s,frame){const image=source.read();if(image)renderer?.draw(ctx,s,frame,image)}
  })
 }
 const acquire=renderTarget(env,scope)
 let failed=false
 return ()=>{
  if(failed)return null
  const surface=acquire(1920,1080)
  surface.reset()
  surface.scale(surface.canvas.width/1920,surface.canvas.height/1080)
  const painter=layers.get(l.id)??env.boundLayers?.get(l.id)??addon
  if(!painter||graph.disabled.includes(l.addon))return null
  const opacity=env.moduleValues?.get(id)
  try{
   painter.draw(surface,opacity==null?l.settings:{...l.settings,opacity},clock.id)
   return surface.canvas
  }catch(e){
   failed=true
   env.notice(id+' の描画に失敗しました　'+e.message)
   return null
  }
 }
}

function dimensions(resolution,images){
 if(resolution==='half')return [960,540]
 const source=resolution==='auto'&&images.find(Boolean)
 if(!source)return [1920,1080]
 const w=source.videoWidth||source.naturalWidth||source.width
 const h=source.videoHeight||source.naturalHeight||source.height
 const scale=Math.min(1,1920/w,1080/h)
 return [Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))]
}

function drawFrame(ctx,render,sources,images,clock,stat,env){
 const id=stat.id
 const start=performance.now()
 const {width,height}=ctx.canvas
 const generation=clock.id
 let open=true
 const ports=Object.fromEntries(sources.map(([key],i)=>[key,{drawTo(c,x=0,y=0,w=width,h=height){
  if(!open||generation!==clock.id)throw Error('映像の有効期限が切れています')
  if(images[i])fit(c,images[i],x,y,w,h)
 }}]))
 ctx.save()
 try{
  ctx.clearRect(0,0,width,height)
  const result=render({frameId:clock.id,nowMs:clock.now,inputs:ports,target:ctx,liveValue:env.moduleValues?.get(id)})
  if(result?.then){result.catch(()=>{});throw Error('同期描画が必要です')}
  if(result===false)return null
  return ctx.canvas
 }finally{
  open=false;ctx.restore()
  const ms=performance.now()-start
  stat.frames++;stat.ms+=ms;stat.maxMs=Math.max(stat.maxMs,ms)
 }
}

export function processorReader({id,n,sources,catalog,mix,env,scope,clock,missing,stats}){
 const {addon,settings={}}=n.config
 const factory=env.addons.get(addon)
 if(!factory||n.missing){
  missing.push(id);return ()=>null
 }
 let render
 try{
  render=factory.create(settings,n.config.id,{own:scope.own,mix})
  if(typeof render!=='function')throw Error('映像処理がありません　'+id)
 }catch(error){
  env.onError?.(addon,error)
  if(!catalog.some(s=>s.id===addon&&s.packageId))throw error
  missing.push(id)
  env.notice(id+' の準備に失敗しました　'+error.message)
  return ()=>null
 }
 const stat={id,name:n.config.name||id,frames:0,ms:0,maxMs:0,width:0,height:0,error:''}
 stats.push(stat)
 if(render.dispose)scope.own(()=>render.dispose())
 const acquire=renderTarget(env,scope)
 let failed=false
 return ()=>{
  if(failed)return null
  try{
   const images=sources.map(([,ref],i)=>mix&&!mix.weight(i)?null:ref.read())
   if(!n.mix&&images.some(el=>!el))return null
   const [w,h]=dimensions(n.config.resolution,images)
   const ctx=acquire(w,h)
   stat.width=w;stat.height=h
   return drawFrame(ctx,render,sources,images,clock,stat,env)
  }catch(e){
   failed=true
   env.onError?.(addon,e)
   stat.error=e.message||String(e)
   env.notice(id+' を停止しました　'+stat.error)
   return null
  }
 }
}
