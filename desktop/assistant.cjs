const fs=require('node:fs')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {listen}=require('./bridge.cjs')
const file=require('./assistant-path.cjs')

// Independent credentials. The DJ/analysis bridge never receives management access.
module.exports=function assistant(ipc,owner,send){
 let active,starting=false,sequence=0
 const state=()=>({enabled:!!active,direct:!!active?.direct})
 const pending=new Map()
 ipc.on('vj-assistant-reply',(e,id,result,error)=>{
  if(e.sender===owner()&&e.senderFrame===e.sender.mainFrame)pending.get(id)?.({result,error})
 })
 function stop(){
  sequence++
  if(!active)return
  const {server,info}=active
  active=null
  for(const complete of pending.values())complete({error:'連携を停止しました'})
  for(const c of server.clients)c.terminate()
  server.close()
  try{
   if(JSON.parse(fs.readFileSync(file,'utf8')).token===info.token)fs.unlinkSync(file)
  }catch(e){if(e.code!=='ENOENT')console.warn('Codex 連携情報の削除失敗',e.code)}
 }
 async function connect(mode){
  if(mode==='stop'){
   stop()
   send('vj-assistant',null,state())
  }
  if(active&&(mode==='direct'||mode==='review')){
   active.direct=mode==='direct'
   send('vj-assistant',null,state())
  }
  if(mode==='start'&&!active&&!starting){
   starting=true
   const revision=sequence
   try{
    const session=await listen()
    if(revision!==sequence||!owner()||owner().isDestroyed()){session.server.close();return state()}
    active=session
    session.server.on('connection',socket=>{
     socket.on('error',()=>{})
     // Each MCP call owns a single short-lived connection.
     socket.once('message',bytes=>{
      if(active!==session||pending.size>=8)return socket.close(1013)
      let request
      try{request=JSON.parse(bytes)}catch{return socket.close(1007)}
      const id=randomUUID()
      const timer=setTimeout(()=>complete({error:'操作画面から応答がありません'}),8000)
      function complete(reply){
       if(!pending.delete(id))return
       clearTimeout(timer)
       if(socket.readyState===1)socket.send(JSON.stringify(reply))
      }
      pending.set(id,complete)
      socket.once('close',()=>complete({}))
      send('vj-assistant',id,request)
     })
    })
    fs.mkdirSync(path.dirname(file),{recursive:true})
    fs.writeFileSync(file,JSON.stringify(session.info),{mode:0o600})
    send('vj-assistant',null,state())
   }catch(error){stop();throw error}
   finally{starting=false}
  }
  return state()
 }
 return {connect,stop}
}
