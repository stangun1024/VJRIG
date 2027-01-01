export function activate({capture}){
 let video,stream,serial=0
 function dispose(){
  serial++
  stream?.getTracks().forEach(t=>t.stop())
  stream=video=null
 }
 return {
  get active(){return !!video},
  async pickWindow(id){
   const request=++serial
   await capture(id)
   const next=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false})
   try{
    const el=document.createElement('video');el.muted=true;el.srcObject=next
    await el.play()
    if(request!==serial)return
    dispose();stream=next;video=el
    stream.getVideoTracks()[0].onended=()=>{if(next===stream)dispose()}
   }finally{if(stream!==next)next.getTracks().forEach(t=>t.stop())}
  },
  endPip:dispose,dispose,
  draw(ctx){if(video?.readyState>=2)ctx.drawImage(video,1248,36,636,358)}
 }
}
