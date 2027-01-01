const fs=require('node:fs'),path=require('node:path')
const {createHash,randomUUID}=require('node:crypto')
const {pipeline}=require('node:stream/promises')
const yauzl=require('yauzl')
const url='https://github.com/GyanD/codexffmpeg/releases/download/9.0.1/ffmpeg-9.0.1-essentials_build.zip'
const sha='fec81ae03971d9dd4be3ebe02e263bd2ec1d789483f931bdba5f5715e65da2e9'
const expected={
 'ffmpeg.exe':'72a489eccd008c2ec2c0a5856c5c75bc3d8bbfa90166c4566865c246445e6aa3',
 'ffprobe.exe':'19202b23c0043f15ad1b7bce2344f406fd52bd6efd8f995ce02e7392a1cec52f'
}
const manual=path.resolve(__dirname,'../runtime/ffmpeg')
let active=manual
const bin=name=>path.join(active,name+'.exe')
async function digest(file){
 const hash=createHash('sha256')
 for await(const chunk of fs.createReadStream(file))hash.update(chunk)
 return hash.digest('hex')
}
async function valid(dir){
 for(const [name,sha] of Object.entries(expected)){
  if(await digest(path.join(dir,name)).catch(()=>null)!==sha)return false
 }
 return true
}
function extract(file,dir){
 return new Promise((resolve,reject)=>yauzl.open(file,{lazyEntries:true},(error,zip)=>{
  if(error)return reject(error)
  const fail=e=>{zip.close();reject(e)}
  zip.on('error',fail)
  zip.on('end',resolve)
  zip.on('entry',entry=>{
   const name=path.posix.basename(entry.fileName)
   if(!Object.hasOwn(expected,name))return zip.readEntry()
   zip.openReadStream(entry,(error,stream)=>{
    if(error)return fail(error)
    pipeline(stream,fs.createWriteStream(path.join(dir,name),{flags:'wx'})).then(()=>zip.readEntry(),fail)
   })
  })
  zip.readEntry()
 }))
}
async function install(cache,request=fetch,progress=()=>{}){
 const work=await fs.promises.mkdtemp(path.join(cache,'setup-'))
 const file=path.join(work,'download.zip'),dest=path.join(cache,'ffmpeg-9.0.1')
 try{
  const response=await request(url,{signal:AbortSignal.timeout(600000)})
  if(!response.ok)throw Error('HTTP '+response.status)
  let bytes=0
  await pipeline(response.body,async function*(input){
   for await(const chunk of input){
    bytes+=chunk.length
    if(bytes>111253802)throw Error('配布ファイルのサイズが違います')
    progress(bytes/111253802)
    yield chunk
   }
  },fs.createWriteStream(file,{flags:'wx'}))
  if(await digest(file)!==sha)throw Error('ZIPのSHA-256が一致しません')
  await extract(file,work)
  if(!await valid(work))throw Error('実行ファイルのSHA-256が一致しません')
  await fs.promises.unlink(file)
  if(fs.existsSync(dest))await fs.promises.rename(dest,dest+'.backup-'+randomUUID())
  await fs.promises.rename(work,dest)
  return dest
 }finally{
  // Only this invocation's temporary directory is removed.
  await fs.promises.rm(work,{recursive:true,force:true})
 }
}
async function prepare(cache){
 const {app,BrowserWindow,dialog}=require('electron')
 for(const dir of [manual,path.join(cache,'ffmpeg-9.0.1')]){
  if(await valid(dir)){active=dir;return true}
 }
 const {response}=await dialog.showMessageBox({type:'info',message:'素材の読み込みに FFmpeg と FFprobe が必要です',
  detail:'Gyan の GitHub 配布ページから 9.0.1 essentials（約111 MB）を取得し、SHA-256 を確認して保存します。手動で配置する場合は「終了」を選び、はじめに.html を参照してください。',
  buttons:['取得して起動','終了'],cancelId:1,noLink:true})
 if(response!==0)return false
 const win=new BrowserWindow({width:510,height:168,resizable:false,autoHideMenuBar:true,closable:false,
  webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true}})
 const show=percent=>{win.setTitle('VJRIG — FFmpeg '+percent+'%');win.setProgressBar(percent/100)}
 try{
  await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<meta charset="utf-8"><style>body{background:#15181e;color:#fff;padding:18px;font:15px sans-serif}</style>FFmpeg を準備しています。<p>取得と整合性の確認が終わると起動します。</p>'))
  show(0)
  let last=0
  active=await install(cache,fetch,n=>{const i=Math.floor(100*n);if(i!==last)show(last=i)})
  return true
 }catch(e){
  dialog.showErrorBox('FFmpeg を準備できません',e.message+'\n通信を確認して再起動するか、はじめに.html の手順で手動配置してください。')
  return false
 }finally{
  // Closing the progress window must not quit before the controller is created.
  app.once('window-all-closed',()=>{})
  win.destroy()
 }
}
module.exports={bin,prepare,install,valid,url,sha,expected}
