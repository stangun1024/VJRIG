// One in-flight frame per sender. Both consumers share the engine's RGBA read.
export function activate({videoIO,key,pixels,notice}){
 let session
 function dispose(){
  if(!session)return
  session=null
  videoIO(key,'stop').catch(e=>notice(e.message))
 }
 async function send(s){
  try{await videoIO(key,'send',pixels());s.sent++}
  catch(e){if(session===s){dispose();notice(key+' 送信停止　'+e.message)}}
  finally{s.busy=false}
 }
 return {
  get active(){return !!session},
  [key](value){
   if(session||value?.action==='stop')return dispose()
   const fps=key==='spout'&&[15,24,30].includes(value?.fps)?value.fps:30
   session={next:0,busy:false,sent:0,dropped:0,fps}
  },
  ioStatus:()=>session&&{label:'送信 '+session.sent+' · 間引き '+session.dropped,
   fps:session.fps,sent:session.sent,dropped:session.dropped},
  draw(ctx,now){
   const s=session
   if(!s||now<s.next)return
   const period=1000/s.fps
   s.next+=period
   if(s.next<=now)s.next=now+period
   if(s.busy){s.dropped++;return}
   s.busy=true
   send(s)
  },dispose
 }
}
