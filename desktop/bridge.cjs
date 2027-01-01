const {randomUUID}=require('node:crypto')
const {WebSocketServer}=require('ws')
const sdk=require('./sdk.cjs')
async function listen(){
 const token=randomUUID()
 const server=new WebSocketServer({host:'127.0.0.1',port:0,maxPayload:262144,perMessageDeflate:false,
  verifyClient:({req})=>!req.headers.origin&&req.headers.authorization==='Bearer '+token})
 await new Promise((ok,fail)=>{server.once('listening',ok);server.once('error',fail)})
 return {server,info:{url:'ws://127.0.0.1:'+server.address().port,token}}
}
module.exports=async function connect(lib,notify,onPlayer=()=>{}){
 const {server,info}=await listen()
 const api=sdk(lib,'external.local')
 function broadcast(event,data){
  for(const c of server.clients)if(c.readyState===1&&c.bufferedAmount<1048576)c.send(JSON.stringify({event,data}))
 }
 const unsubscribe=api.onChange(data=>broadcast('library.changed',data))
 const players=new Map()
 function forget(client){
  for(const [id,entry] of players)if(!client||client===entry.client){
   players.delete(id)
   onPlayer(id,null)
  }
 }
 const methods={
  'assets.search':p=>api.assets.search(p),
  'assets.get':p=>api.assets.get(p.assetId),
  'assets.resolve':p=>api.assets.resolve(p.assetId),
  'analysis.publish':p=>{
   if(!Array.isArray(p.items)||p.items.length>128||p.items.some(i=>typeof i.name!=='string'||i.name.length>90))throw Error('候補の形式が不正です')
   const x=api.analysis.publish(p.assetId,p.revision,p.items);notify(x.assetId);return x
  },
  'player.status':(p,client)=>{
   if(!Number.isInteger(p.player)||p.player<1)throw Error('player')
   const status={player:p.player}
   for(const [key,type] of Object.entries({trackId:'string',title:'string',artist:'string',positionUs:'number',effectiveBpm:'number',beatTimeUs:'number',beatInBar:'number',loaded:'boolean',playing:'boolean',onAir:'boolean'})){
    if(p[key]!=null&&typeof p[key]!==type)throw Error(key)
    status[key]=p[key]??null
   }
   players.set(p.player,{client,status})
   onPlayer(p.player,status)
   broadcast('player.status',status);return true
  }
 }
 server.on('connection',client=>{
  client.once('close',()=>forget(client))
  client.on('error',()=>{})
  client.on('message',async msg=>{
   let id
   try{
    const req=JSON.parse(msg);id=req.id
    if(!Object.hasOwn(methods,req.method))throw Error('unknown method')
    const result=await methods[req.method](req.params||{},client)
    client.send(JSON.stringify({id,result}))
   }catch(e){client.send(JSON.stringify({id,error:e.message}))}
  })
 })
 return {info,broadcast,
  replay(){for(const [id,{status}] of players)onPlayer(id,status)},
  stop(){forget();unsubscribe();for(const c of server.clients)c.terminate();server.close()}}
}
module.exports.listen=listen
