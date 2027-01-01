export function activate({recording,onFinishRecording,program,notice}){
 let current,opening=false
 async function stop(){
  const s=current
  if(!s)return
  if(s.rec.state!=='inactive'&&!s.stopping){
   s.stopping=true
   s.rec.stop()
  }
  await s.finished
 }
 async function start(){
  if(opening)throw Error('録画の準備中です')
  if(current)return stop()
  opening=true
  let stream,file
  try{
   file=await recording('start')
   if(!file)return
   stream=program().captureStream(30)
   const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:10000000})
   const s=current={rec,started:performance.now(),queue:Promise.resolve(),bytes:0}
   function fail(error){
    if(!s.error)notice('録画停止　'+error.message)
    s.error=error
    stop().catch(console.error)
   }
   rec.onerror=e=>fail(e.error)
   rec.ondataavailable=({data})=>{
    if(!data.size||s.error)return
    s.bytes+=data.size
    if(s.bytes>32*1024*1024)return fail(Error('録画先の書き込みが追いつきません'))
    s.queue=s.queue.then(async()=>{
     if(!s.error)await recording('write',new Uint8Array(await data.arrayBuffer()))
     s.bytes-=data.size
    }).catch(fail)
   }
   s.finished=new Promise(resolve=>{
    rec.onstop=async()=>{
     stream.getTracks().forEach(t=>t.stop())
     try{
      await s.queue
      await recording('stop')
      if(!s.error)notice('録画を保存しました　'+file)
     }catch(e){notice(e.message)}
     finally{current=null;resolve()}
    }
   })
   rec.start(500)
  }catch(e){
   current=null
   stream?.getTracks().forEach(t=>t.stop())
   if(file)await recording('stop')
   throw e
  }finally{opening=false}
 }
 const off=onFinishRecording(()=>stop().finally(()=>recording('finished')))
 return {recorder:v=>v?.action==='stop'?stop():start(),dispose(){off?.();return stop()},draw(){},get active(){return !!current},
  ioStatus:()=>current&&{label:current.stopping?'保存中':Math.floor((performance.now()-current.started)/1000)+' 秒'}}
}
