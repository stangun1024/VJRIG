export const counts=[8,12,16,24,32,48,64]
export const defaults={bands:24,gain:1,release:170,flip:false,center:false,mirror:false}
export const key='vj.spectrum.'
export const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))

// Keep at least one FFT bin per band, including the bass bins at 48 kHz.
function boundaries(frame,count){
 const hz=frame.sampleRate/frame.fftSize
 const first=Math.max(1,Math.ceil(30/hz))
 const end=Math.min(frame.spectrum.length,Math.max(first+count,Math.ceil(16000/hz)))
 return Array.from({length:count+1},(_,i)=>first+i+Math.round(
  Math.max(0,end-first-count)*Math.expm1(4*i/count)/Math.expm1(4)))
}

export function envelope(){
 let edges,format,previous,levels
 return (frame,options,now)=>{
  const {bands,gain,release}=options
  const id=[frame.source,frame.sampleRate,frame.fftSize,bands].join('/')
  if(id!==format||now<previous){
   format=id;edges=boundaries(frame,bands)
   levels=new Float32Array(bands);previous=now
  }
  const drop=Math.exp(-(now-previous)/release)
  previous=now
  for(let i=0;i<bands;i++){
   let energy=0
   for(let b=edges[i];b<edges[i+1];b++)energy+=frame.spectrum[b]**2
   // Mild high-frequency compensation and a soft knee for bright transients.
   const power=Math.max(0,Math.sqrt(energy)-.00025)*gain*(1+2*i/bands)
   const value=Math.min(1,Math.log1p(power*150)/Math.log(48))
   levels[i]=Math.max(value,levels[i]*drop)
  }
  return levels
 }
}

export function drawMask(ctx,input,levels,options,amount=1){
 const {width:w,height:h}=ctx.canvas
 const pitch=w/levels.length
 const centered=options.center||options.mirror
 ctx.save()
 try{
  ctx.beginPath()
  for(let i=0;i<levels.length;i++){
   const height=h*(1-amount+amount*levels[i])
   const y=centered?(h-height)/2:options.flip?0:h-height
   ctx.rect(i*pitch,y,pitch*(1-.105*amount),height)
  }
  ctx.clip()
  if(options.mirror){
   // Reflect about the centre of the source so tight masks still show its subject.
   for(let half=0;half<2;half++){
    ctx.save()
    try{
     ctx.beginPath()
     ctx.rect(0,half*h/2,w,h/2)
     ctx.clip()
     if(!!half!==options.flip){
      ctx.translate(0,h);ctx.scale(1,-1)
     }
     input.drawTo(ctx,0,0,w,h)
    }finally{ctx.restore()}
   }
  }else if(options.flip){
   ctx.translate(0,h);ctx.scale(1,-1)
   input.drawTo(ctx,0,0,w,h)
  }else input.drawTo(ctx,0,0,w,h)
 }finally{ctx.restore()}
}

export function activate({audio}){
 return {create(){
  let process=envelope(),start=null
  return ({target,inputs,nowMs})=>{
   const read=k=>audio.result(key+k)
   const frame=read('enabled')?audio.read():null
   if(!frame){
    if(start!==null){start=null;process=envelope()}
    inputs.in.drawTo(target)
    return
   }
   const options={
    bands:counts.includes(read('bands'))?read('bands'):defaults.bands,
    gain:clamp(read('gain')??defaults.gain,.25,4),
    release:clamp(read('release')??defaults.release,40,800),
    flip:!!read('flip'),center:!!read('center'),mirror:!!read('mirror')
   }
   start??=nowMs
   const phase=clamp((nowMs-start)/375,0,1)
   drawMask(target,inputs.in,process(frame,options,nowMs),options,phase*phase*(3-2*phase))
  }
 }}
}

