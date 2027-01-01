const fs=require('node:fs'), path=require('node:path'), {createHash}=require('node:crypto')
const {execFile,spawn}=require('node:child_process')
const run=require('node:util').promisify(execFile)
const {bin}=require('./media-tools.cjs')
const flags=['-v','error','-protocol_whitelist','file,pipe']
const options={windowsHide:true,timeout:90000,maxBuffer:4*1024*1024}
const photos=/\.(png|jpe?g|webp|bmp)$/i
async function* walk(paths){
 for(const p of paths){
  let st
  try{st=await fs.promises.lstat(p)}catch{continue}
  if(st.isDirectory()){
   let children
   try{children=await fs.promises.readdir(p)}catch{continue}
   yield* walk(children.map(name=>path.join(p,name)))
  }else if(st.isFile()&&(photos.test(p)||/\.(mp4|mov|webm|m4v|mkv|ogv)$/i.test(p)))yield p
 }
}
async function hash(p){
 const h=createHash('sha256')
 for await(const chunk of fs.createReadStream(p))h.update(chunk)
 return h.digest('hex')
}
function waveform(p,duration){
 const bars=Array(495).fill(0)
 return new Promise((resolve,reject)=>{
  const proc=spawn(bin('ffmpeg'),[...flags,'-nostdin','-threads','2','-i',p,'-map','0:a:0','-ac','1','-ar','4000','-f','s16le','pipe:1'],{...options,stdio:['ignore','pipe','ignore']})
  let i=0,tail=Buffer.alloc(0)
  proc.on('error',reject)
  proc.stdout.on('data',b=>{
   if(tail.length)b=Buffer.concat([tail,b])
   for(let j=0;j+1<b.length;j+=2){
    const n=Math.floor((i++ * bars.length)/(duration*4000))
    if(n<bars.length)bars[n]=Math.max(bars[n],Math.abs(b.readInt16LE(j)))
   }
   tail=b.subarray(b.length-b.length%2)
  })
  proc.on('close',code=>resolve(code===0?bars.map(v=>Math.round(100*v/32768)):[]))
 })
}
async function probe(p){
 const {stdout}=await run(bin('ffprobe'),[...flags,'-of','json','-show_streams','-show_format',p],options)
 const {streams,format}=JSON.parse(stdout)
 const v=streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic)
 const photo=photos.test(p),len=photo?10:Number(v?.duration||format.duration)
 if(!v||!Number.isFinite(len)||len<=0)throw Error('未対応の映像')
 const [num,den]=v.avg_frame_rate.split('/').map(Number)
 const hasAudio=!photo&&streams.some(s=>s.codec_type==='audio')
 const wave=hasAudio?await waveform(p,len):[]
 return {width:v.width,height:v.height,len,photo,codec:v.codec_name,fps:den?Math.round(num/den*100)/100:0,wave,hasAudio}
}
// Limit subprocess concurrency even when opening a library containing many thumbnails.
let queue=Promise.resolve()
const pending=new Map()
function frame(cache,x,us){
 if(!Number.isSafeInteger(us)||us<0||us>=Math.round(x.len*1e6))throw Error('範囲外')
 if(x.photo)us=0
 const out=path.join(cache,x.hash+'-'+us+'.jpg')
 if(fs.existsSync(out))return fs.promises.readFile(out)
 if(!pending.has(out)){
  const job=queue.then(async()=>{
   const p=await x.resolve()
   if(!p)throw Error('offline')
   const t=Math.min(us/1e6,Math.max(0,x.len-1/(x.fps||24)))
   const {stdout}=await run(bin('ffmpeg'),[...flags,'-nostdin','-threads','2',...x.photo?[]:['-ss',String(t)],'-i',p,'-map','0:V:0','-frames:v','1','-vf','scale=320:180:force_original_aspect_ratio=decrease,pad=320:180:(ow-iw)/2:(oh-ih)/2','-c:v','mjpeg','-f','image2pipe','pipe:1'],{...options,encoding:'buffer'})
   if(!stdout.length)throw Error('画像を取得できません')
   await fs.promises.writeFile(out,stdout)
   return stdout
  }).finally(()=>pending.delete(out))
  pending.set(out,job)
  queue=job.catch(()=>{})
 }
 return pending.get(out)
}
module.exports={walk,hash,probe,frame}
