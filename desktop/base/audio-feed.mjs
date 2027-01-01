import {createBoard} from './board.mjs'

// One authoritative stream in the engine. Only derived scalar values travel back.
export function createAudioFeed(send,board=createBoard(),controller=false){
 const listeners=new Set(),keys=new Set()
 let latest=null,epoch=0
 const read=()=>latest&&{...latest,spectrum:latest.spectrum.slice(),waveform:latest.waveform.slice()}
 function frame(data){
  latest=data
  for(const fn of listeners)try{fn(read())}catch(e){console.error(e)}
 }
 function reset(next){
  epoch=next
  latest=null
  for(const key of keys)board.audio(key,null)
  keys.clear()
  frame(null)
 }
 const result=key=>board.api.read('audio:'+key)?.value??null
 function update(key,value){
  if(value===result(key))return
  if(value==null)keys.delete(key);else keys.add(key)
  if(!controller)send({epoch,key,value})
  board.audio(key,value)
 }
 const api=Object.freeze({
  read,
  get volume(){return latest?.volume??null},
  subscribe(fn,signal){
   if(signal?.aborted)return ()=>{}
   listeners.add(fn)
   const off=()=>{listeners.delete(fn);signal?.removeEventListener('abort',off)}
   signal?.addEventListener('abort',off,{once:true})
   return off
  },
  publish(key,value){
   if(typeof key!=='string'||!/^[a-z][a-z0-9.-]{0,95}$/.test(key)||
      !(value===null||Number.isFinite(value)||typeof value==='boolean'))throw Error('解析結果のキーまたは値が不正です')
   if(!latest)return
   if(controller)send({epoch,key,value})
   else update(key,value)
  },
  result,
  subscribeResult:(key,fn,signal)=>board.api.subscribe('audio:'+key,x=>fn(x?.value??null),signal)
 })
 return {api,
  sync(){
   send({epoch,reset:true})
   if(latest)send({epoch,frame:latest})
   for(const key of keys)send({epoch,key,value:result(key)})
  },
  push(data){
   if(!data){reset(epoch+1);send({epoch,reset:true});return}
   send({epoch,frame:data})
   frame(data)
  },
  receive(message){
   if(controller&&message.reset)return reset(message.epoch)
   if(message.epoch!==epoch)return
   if(controller&&message.frame)return frame(message.frame)
   if(controller)update(message.key,message.value)
   else api.publish(message.key,message.value)
  }
 }
}
