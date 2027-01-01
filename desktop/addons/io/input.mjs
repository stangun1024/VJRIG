export function activate({videoIO,key,notice}){
 const camera=key==='camera'
 let current,opacity=100
 function dispose(){
  const s=current
  if(!s)return
  current=null
  clearTimeout(s.timer)
  if(camera){
   for(const track of s.stream?.getTracks()??[])track.stop()
   s.image.srcObject=null
  }else videoIO(key,'stop',s.token).catch(()=>{})
 }
 function fail(s,error){
  if(current!==s)return
  dispose()
  notice(key+' 入力停止　'+error.message)
 }
 async function receive(s){
  try{
   const frame=await videoIO(key,'read',s.token)
   if(current!==s)return
   if(frame){
    const {width,height,data}=frame
    if(s.image.width!==width||s.image.height!==height){
     s.image.width=width;s.image.height=height
    }
    s.image.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer,data.byteOffset,data.byteLength),width,height),0,0)
    s.ready=true;s.last=performance.now()
   }else if(s.ready&&performance.now()-s.last>1500)s.ready=false
   s.timer=setTimeout(()=>receive(s),frame?20:35)
  }catch(e){fail(s,e)}
 }
 async function command({action,id='',level=100}){
  if(action==='list'){
   if(!camera)return videoIO(key,'list')
   return (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput')
    .map((d,i)=>[d.deviceId,d.label||'カメラ '+(i+1)])
  }
  if(action==='stop')return dispose()
  if(!Number.isFinite(level)||level<0||level>100)throw Error('不透明度が不正です')
  if(action==='opacity'){opacity=level;return}
  if(action!=='start'||current)throw Error('先に入力を停止してください')
  opacity=level
  const s=current={id,image:document.createElement(camera?'video':'canvas'),token:crypto.randomUUID()}
  try{
   if(camera){
    const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{...(id?{deviceId:{exact:id}}:{}),width:{ideal:1920},height:{ideal:1080}}})
    if(current!==s){stream.getTracks().forEach(t=>t.stop());return}
    s.stream=stream
    const track=stream.getVideoTracks()[0]
    track.onended=()=>fail(s,Error('カメラ切断'))
    s.image.muted=true;s.image.srcObject=stream
    await s.image.play()
    s.ready=true
   }else{
    await videoIO(key,'start',{id,token:s.token})
    if(current===s)receive(s)
   }
  }catch(e){if(current===s){dispose();throw e}}
 }
 function paint(ctx){
  if(!current?.ready)return false
  const el=current.image
  if(camera&&(el.readyState<2||current.stream.getVideoTracks()[0].muted))return false
  const w=camera?el.videoWidth:el.width,h=camera?el.videoHeight:el.height
  if(!w||!h)return false
  const {width,height}=ctx.canvas,k=Math.min(width/w,height/h)
  ctx.drawImage(el,(width-w*k)/2,(height-h*k)/2,w*k,h*k)
 }
 return {dispose,[key]:command,get active(){return !!current},
  ioStatus:()=>({ready:!!current?.ready,level:opacity,id:current?.id}),
  create:()=>({target})=>paint(target),
  draw(ctx){if(current&&opacity){ctx.globalAlpha=opacity/100;paint(ctx)}}}
}
