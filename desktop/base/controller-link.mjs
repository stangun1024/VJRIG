import {createAudioFeed} from './audio-feed.mjs'
import {previewDecoder} from './preview-transfer.mjs'
import {restoreSnapshot} from './state-changes.mjs'

export async function controllerLink({board,update,release,targets,canvases}){
 const connected=new Promise(resolve=>{
  window.addEventListener('message',function accept(e){
   if(e.source!==window||e.data!=='vj-link'||!e.ports.length)return
   window.removeEventListener('message',accept)
   resolve(e.ports[0])
  })
 })
 host.link()
 const port=await connected
 const feed=createAudioFeed(analysis=>port.postMessage({analysis}),board,true)
 const pending=new Map(),decode=previewDecoder()
 let seq=0,state,timer,closed=false
 function command(op,value,deck){
  if(closed)return Promise.reject(Error('映像エンジンとの接続が終了しました'))
  if(op==='workspace')release()
  return new Promise((resolve,reject)=>{
   const id=++seq
   pending.set(id,{resolve,reject,op})
   try{port.postMessage({id,op,value,deck})}
   catch(error){pending.delete(id);reject(error)}
  })
 }
 port.onmessage=({data})=>{
  if(data.analysis)return feed.receive(data.analysis)
  const task=pending.get(data.id)
  if(!task)return
  pending.delete(data.id)
  if(data.error)return task.reject(Error(data.error))
  try{
   const previous=state
   state=restoreSnapshot(data.state,previous)
   const frames=data.frames.length?decode(data.frames):[]
   update(state,previous,task.op)
   task.resolve(data.result)
   if(!frames.length)return
   const views=targets(false)
   for(const [id,frame] of frames){
    for(const c of new Set([views[id],...canvases(id)])){
     if(!c)continue
     if(c.width!==frame.width||c.height!==frame.height){c.width=frame.width;c.height=frame.height}
     c.getContext('2d').putImageData(frame,0,0)
    }
   }
  }catch(error){task.reject(error);console.error(error)}
 }
 // Only one automatic preview request can be outstanding. Commands and audio
 // analysis never have to wait for the polling timer.
 async function poll(){
  try{
   const views=targets(true),ids=Object.keys(views).filter(d=>views[d])
   const large=ids.find(d=>views[d].clientWidth>560)
   const small=ids.filter(d=>views[d].dataset?.previewSize==='small')
   await command('poll',{ids,large,small})
  }catch(e){if(!closed)console.error(e)}
  if(!closed)timer=setTimeout(poll,33)
 }
 window.addEventListener('pagehide',()=>{
  closed=true;clearTimeout(timer);port.close()
  for(const task of pending.values())task.reject(Error('操作画面を閉じました'))
  pending.clear()
 },{once:true})
 return {command,poll,audio:feed.api}
}
