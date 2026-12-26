const video={type:'video',contract:'canvas-sdr'}
const level={type:'signal',contract:'normalized'}
const filters={mono:'grayscale(1)',invert:'invert(1)',sepia:'sepia(1)'}

// Pull only visible branches. A missing source must never replay a previous frame.
function oncePerFrame(read){
 let last,value
 return frame=>{
  if(last!==frame){
   value=read(frame)
   last=frame
  }
  return value
 }
}

function filterVideo(source,effect){
 let target
 return oncePerFrame(frame=>{
  const el=source(frame)
  if(!el||el.readyState<2)return null
  const w=el.videoWidth||el.naturalWidth||el.width,h=el.videoHeight||el.naturalHeight||el.height
  if(!w||!h)return null
  const scale=Math.min(1,1920/w,1080/h)
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale))
  if(!target)target=document.createElement('canvas').getContext('2d')
  const canvas=target.canvas
  if(canvas.width!==width)canvas.width=width
  if(canvas.height!==height)canvas.height=height
  target.clearRect(0,0,width,height)
  target.filter=effect
  target.drawImage(el,0,0,width,height)
  return canvas
 })
}

function place(image,volume,signals,settings){
 const {gain,curve,invertLevel:invert,smoothing}=settings
 const convert=signals.transform({gain,curve,invert,smoothing})
 return {
  onAir(d,s){return s.deck===d&&s.opacity>0},
  draw(ctx,{x,y,width,height,opacity},frame){
   const alpha=volume?signals.combine('multiply',opacity/100,convert(volume(frame))??0):opacity/100
   if(!alpha)return
   const canvas=image(frame)
   if(!canvas)return
   const scale=Math.min(width/canvas.width,height/canvas.height)
   const w=canvas.width*scale,h=canvas.height*scale
   ctx.globalAlpha=alpha
   ctx.drawImage(canvas,x+(width-w)/2,y+(height-h)/2,w,h)
  }
 }
}

export function activate({components,source,audio}){
 return {bindLayers(layers,read=source){
  const nodes=new Map(),links=[]
  for(const {id,settings} of layers){
   const {deck,filter,reactive,x,y,width,height,opacity}=settings
   if(!Object.hasOwn(filters,filter))throw Error('未知の映像加工です　'+filter)
   if(![x,y,width,height].every(Number.isSafeInteger)||width<1||height<1||
      !Number.isFinite(opacity)||opacity<0||opacity>100||typeof reactive!=='boolean')
    throw Error('映像分岐FX の配置・不透明度・音量連動を確認してください　'+id)
   const input='deck:'+deck,fx='fx:'+deck+':'+filter,sink='layer:'+id
   if(!nodes.has(input))nodes.set(input,{id:input,deck,outputs:{out:video}})
   if(!nodes.has(fx)){
    nodes.set(fx,{id:fx,filter,inputs:{in:video},outputs:{out:video}})
    links.push({from:input+'.out',to:fx+'.in'})
   }
   nodes.set(sink,{id:sink,layer:id,settings,inputs:{in:video,volume:{...level,optional:true}}})
   links.push({from:fx+'.out',to:sink+'.in'})
   if(reactive){
    nodes.set('meter',{id:'meter',outputs:{out:level}})
    links.push({from:'meter.out',to:sink+'.volume'})
   }
  }
  const plan=components.compile({version:1,nodes:[...nodes.values()],links})
  const outputs=new Map(),renderers=new Map()
  for(const id of plan.order){
   const node=nodes.get(id)
   if(node.deck)outputs.set(id+'.out',oncePerFrame(()=>read(node.deck)))
   else if(id==='meter')outputs.set('meter.out',oncePerFrame(()=>audio.volume))
   else{
    const image=outputs.get(plan.sourceOf(id+'.in'))
    if(node.filter)outputs.set(id+'.out',filterVideo(image,filters[node.filter]))
    else renderers.set(node.layer,place(image,outputs.get(plan.sourceOf(id+'.volume')),components.signals,node.settings))
   }
  }
  return renderers
 }}
}
