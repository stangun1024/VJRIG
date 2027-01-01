import {previewEncoder} from './preview-transfer.mjs'

// Every controller gets a fresh baseline. The engine always exposes the full
// state locally, even when the wire reply can omit an unchanged graph.
export function engineReplies(channel,state,read,stats){
 let graph,encode=previewEncoder()
 return function reply(id,result,request){
  const snapshot=state()
  const changed=graph!==snapshot.graph
  const next=snapshot.graph
  if(!changed)delete snapshot.graph
  let batch
  try{
   if(request)batch=encode(request.ids,d=>read(d,request))
   channel.postMessage({id,result,state:snapshot,frames:batch?.frames??[]},batch?.buffers??[])
  }catch(error){
   // The receiver never saw this batch. Force a keyframe on the next poll.
   encode=previewEncoder()
   throw error
  }
  graph=next
  if(changed)stats.graphs++
  if(batch){
   stats.polls++;stats.bytes+=batch.bytes
   stats.reused+=batch.reused;stats.sent+=batch.buffers.length
  }
 }
}

export function engineLink({command,state,transport,paint,feed,reset,stats,canvas}){
 const preview=canvas(400,225,true),large=canvas(960,540,true),small=canvas(160,90,true)
 function read(d,request){
  if(d!=='program'&&!d.startsWith('draft:')&&!d.startsWith('video:')&&!transport.loaded(d))return
  const c=request.small?.includes(d)?small:request.large===d?large:preview
  paint(c,d)
  return c.getImageData(0,0,c.canvas.width,c.canvas.height)
 }
 let port
 window.addEventListener('message',e=>{
  if(e.source!==window||e.data!=='vj-link'||!e.ports.length)return
  port?.close()
  reset()
  const channel=port=e.ports[0],reply=engineReplies(channel,state,read,stats)
  feed.sync()
  channel.onmessage=async({data:{id,op,value,deck,analysis}})=>{
   if(channel!==port)return
   if(analysis)return feed.receive(analysis)
   try{
    if(op==='poll')return reply(id,null,value)
    const result=await command(op,value,deck)
    if(channel===port)reply(id,result)
   }catch(e){channel.postMessage({id,error:e.message})}
  }
 })
 return analysis=>port?.postMessage({analysis})
}
