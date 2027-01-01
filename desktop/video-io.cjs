const {spawn,execFile}=require('node:child_process')
const path=require('node:path'),fs=require('node:fs')
const list=require('node:util').promisify(execFile)
const root=path.join(__dirname,'../runtime/spout')
const ndiDir=process.env.NDI_RUNTIME_DIR_V6
const installed=ndiDir&&path.isAbsolute(ndiDir)&&fs.existsSync(path.join(ndiDir,'Processing.NDI.Lib.x64.dll'))
function options(key){
 if(!key.startsWith('ndi')||!installed)return {windowsHide:true}
 const env={...process.env}
 const keyPath=Object.keys(env).find(k=>k.toUpperCase()==='PATH')||'Path'
 env[keyPath]=ndiDir+';'+(env[keyPath]||'')
 return {windowsHide:true,env}
}
function helper(key){
 const ndi=key.startsWith('ndi')
 const exe=path.join(root,ndi?'vj-ndi.exe':'vj-spout.exe')
 if(!fs.existsSync(exe)||ndi&&!installed&&!fs.existsSync(path.join(root,'Processing.NDI.Lib.x64.dll')))
  throw Error((ndi?'NDI 6':'Spout')+' の実行ファイルまたは DLL がありません')
 return exe
}
function request(proc,bytes,input){
 if(proc.pending)throw Error('映像転送中です')
 proc.pending=true
 return new Promise((resolve,reject)=>{
  let header=input,buffer=Buffer.allocUnsafe(input?8:1),offset=0,width,height
  function done(error){
   proc.pending=false
   clearTimeout(timer)
   proc.off('close',fail);proc.stdout.off('data',data)
   if(error){proc.kill();reject(error)}
   else resolve(input?(width?{width,height,data:buffer}:null):true)
  }
  function fail(){done(Error('映像の転送が停止しました。機器と送信元を確認してください'))}
  function data(chunk){
   while(chunk.length){
    const length=chunk.copy(buffer,offset)
    offset+=length;chunk=chunk.subarray(length)
    if(offset!==buffer.length)continue
    if(!header)return chunk.length||!input&&buffer[0]!==1?fail():done()
    width=buffer.readUInt32LE();height=buffer.readUInt32LE(4)
    if(!width&&!height&&!chunk.length)return done()
    if(!width||!height||width>4096||height>4096||width*height>4096*2160)return fail()
    header=false;offset=0;buffer=Buffer.allocUnsafe(width*height*4)
   }
  }
  const timer=setTimeout(fail,4500)
  proc.once('close',fail);proc.stdout.on('data',data)
  proc.stdin.write(bytes)
 })
}
module.exports=function videoIO(){
 const sessions=new Map()
 function stop(key){
  const proc=sessions.get(key)
  if(proc){
   sessions.delete(key)
   proc.stdin.end()
   const kill=setTimeout(()=>proc.kill(),1000)
   proc.once('close',()=>clearTimeout(kill))
  }
 }
 function open(key,mode){
  const proc=spawn(helper(key),[mode],{...options(key),stdio:['pipe','pipe','ignore']})
  proc.on('error',()=>{});proc.stdin.on('error',()=>{})
  proc.once('close',()=>{if(sessions.get(key)===proc)sessions.delete(key)})
  sessions.set(key,proc)
  return proc
 }
 async function action(key,op,value){
  if(!['spoutin','ndiin','spout','ndiout'].includes(key))throw Error('未対応の映像機器です')
  const input=key.endsWith('in'),proc=sessions.get(key)
  if(op==='stop'){
   if(!input||proc?.token===value)stop(key)
   return true
  }
  if(!input&&op==='send'&&ArrayBuffer.isView(value)&&value.byteLength===1920*1080*4)
   return request(proc??open(key,'send'),value,false)
  if(!input)throw Error('映像形式が不正です')
  if(op==='list'){
   const {stdout}=await list(helper(key),['list'],{...options(key),timeout:6000})
   return stdout.split(/\r?\n/).filter(Boolean).map(name=>[name,name])
  }
  if(op==='start'){
   const {id,token}=value
   if(typeof id!=='string'||!id||Buffer.byteLength(id)>1023||/[\0\r\n]/.test(id)||typeof token!=='string')throw Error('送信元を選択してください')
   stop(key)
   const session=open(key,'receive')
   session.token=token;session.stdin.write(id+'\n')
   return
  }
  if(op==='read'&&proc&&proc.token===value)return request(proc,Buffer.from([1]),true)
  throw Error('映像入力が切断されました')
 }
 return {action,dispose(){for(const key of sessions.keys())stop(key)}}
}
