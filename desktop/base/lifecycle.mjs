// Synchronous lifecycle for resources owned by a component or a panel.
// Asynchronous acquisitions can attach cleanup even after the panel closed.
export function lifecycle(signal,warn=console.error){
 const cleanups=[]
 let phase='preparing'
 function run(fn){try{fn()}catch(e){warn(e)}}
 function own(fn){
  if(typeof fn!=='function')throw Error('解放処理を指定してください')
  if(phase==='disposed')run(fn)
  else cleanups.push(fn)
 }
 function dispose(){
  if(phase==='disposed')return
  phase='disposed'
  signal?.removeEventListener('abort',dispose)
  while(cleanups.length)run(cleanups.pop())
 }
 function activate(start){
  if(phase==='disposed')return
  if(phase!=='preparing')throw Error('すでに実行中です')
  phase='active'
  try{
   const stop=start?.()
   if(stop!==undefined)own(stop)
  }catch(error){dispose();throw error}
 }
 if(signal?.aborted)dispose()
 else signal?.addEventListener('abort',dispose,{once:true})
 return Object.freeze({get phase(){return phase},own,activate,dispose})
}
