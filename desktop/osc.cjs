const dgram=require('node:dgram'),{isIPv4}=require('node:net')
const field=s=>{
 const b=Buffer.alloc((s.length+4)&~3)
 b.write(s,'ascii');return b
}
function encode(address,value){
 if(!/^\/vj\/state\/[a-z0-9_.\/-]{1,180}$/i.test(address)||!(typeof value==='boolean'||Number.isFinite(value)))throw Error('OSC 送信値が不正です')
 const data=Buffer.alloc(4)
 data.writeFloatBE(Number(value))
 return Buffer.concat([field(address),field(',f'),data])
}
function decode(b){
 if(b.length>256||b.length%4)return
 let offset=0
 function read(){
  const end=b.indexOf(0,offset)
  if(end<0)return
  const value=b.toString('utf8',offset,end)
  offset=(end+4)&~3
  for(let i=end;i<offset;i++)if(b[i])return
  return value
 }
 const path=read(),type=read()
 if(!/^\/vj\/(cmd|set)\/[a-z0-9_.\/-]{1,180}$/i.test(path))return
 if(type===','&&offset===b.length&&path.startsWith('/vj/cmd/'))return {path}
 if((type===',T'||type===',F')&&offset===b.length)return {path,value:type===',T'?1:0}
 if(offset+4!==b.length||![',i',',f'].includes(type))return
 const value=type===',i'?b.readInt32BE(offset):b.readFloatBE(offset)
 if(Number.isFinite(value)&&value>=0&&value<=1)return {path,value}
}
function createOSC(emit){
 let current
 function stop(){
  if(!current)return
  const {socket}=current
  current=null
  try{socket.close()}catch{}
 }
 async function action(token,op,arg){
  if(op==='start'){
   if(current)throw Error('OSC はすでに接続中です')
   const {peer,input,output}=arg
   if(!isIPv4(peer)||![input,output].every(n=>Number.isInteger(n)&&(n===0||n>=1024&&n<=65535))||!input&&!output)
    throw Error('IPv4 とポート番号 (1024〜65535、停止は 0) を確認してください')
   const socket=dgram.createSocket('udp4')
   const s=current={socket,token,peer,output}
   let since=0,count=0
   socket.on('message',(bytes,remote)=>{
    if(current!==s||!input||remote.address!==peer)return
    const now=Date.now()
    if(now-since>=1000){count=0;since=now}
    if(++count>240)return
    const msg=decode(bytes)
    if(msg)emit(token,'osc',msg)
   })
   try{
    await new Promise((resolve,reject)=>{
     socket.once('error',reject)
     socket.bind(input,peer.startsWith('127.')?'127.0.0.1':'0.0.0.0',()=>{socket.off('error',reject);resolve()})
    })
    socket.on('error',e=>{if(current===s){stop();emit(token,'error',e.message)}})
   }catch(e){if(current===s)stop();throw e}
   return
  }
  if(current?.token!==token||!current)return
  if(op==='stop')return stop()
  if(op==='send'&&current.output){
   const {socket,output,peer}=current
   socket.send(encode(arg.path,arg.value),output,peer)
  }
 }
 return {action,stop}
}
module.exports={createOSC,decode,encode}
