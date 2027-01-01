const fs=require('node:fs/promises'),path=require('node:path')
const {spawn}=require('node:child_process')
// Finalize duration and seek cues on disk without decoding the VP8 stream.
async function mux(name){
 const exe=require('./media-tools.cjs').bin('ffmpeg')
 await fs.access(exe)
 const proc=spawn(exe,['-v','error','-n','-protocol_whitelist','pipe','-f','webm','-i','pipe:0',
  '-map','0:v:0','-c:v','copy','-f','webm',name],{windowsHide:true,stdio:['pipe','ignore','pipe']})
 let message=''
 proc.stderr.on('data',b=>{message=(message+b.toString()).slice(-500)})
 proc.stdin.on('error',()=>{})
 const result=new Promise(resolve=>{
  proc.once('error',e=>{message=e.message;resolve(false)})
  proc.once('close',code=>resolve(code===0))
 })
 return {
  write(data){
   return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{proc.kill();reject(Error('録画の書き込みがタイムアウトしました'))},10000)
    proc.stdin.write(data,e=>{
     clearTimeout(timeout)
     if(e)reject(e);else resolve()
    })
   })
  },
  async close(){
   const timer=setTimeout(()=>proc.kill(),6000)
   proc.stdin.end()
   const ok=await result
   clearTimeout(timer)
   if(!ok)throw Error('録画の保存に失敗しました　'+message)
  }
 }
}
module.exports=function recording(choose){
 let file,opening=false
 async function close(){
  const current=file
  file=null
  await current?.close()
 }
 async function action(op,chunk){
  if(op==='start'){
   if(opening||file)throw Error('録画中です')
   opening=true
   try{
    const dir=await choose()
    if(!dir)return null
    const name=path.join(dir,'VJ-'+new Date().toISOString().replace(/[:.]/g,'-')+'.webm')
    file=await mux(name)
    return name
   }finally{opening=false}
  }
  if(op==='stop')return close()
  if(op!=='write'||!file||!ArrayBuffer.isView(chunk)||chunk.byteLength>32*1024*1024)
   throw Error('録画データを保存できません')
  await file.write(chunk)
 }
 return {action,close,get active(){return !!file}}
}
