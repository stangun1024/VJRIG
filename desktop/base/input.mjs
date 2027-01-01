const kinds=['Note','Poly','CC','Program','Pressure','Bend']
export function decodeMessage(data){
 const [status,n,v]=data,op=status>>4
 if(op<8||op>14||n==null||n>127||(op!==12&&op!==13&&(v==null||v>127)))return
 const type=kinds[Math.max(0,op-9)],ch=(status&15)+1
 const num=op>12?0:n,raw=op===8?0:op===14?n+128*v:op>=12?n:v
 return {code:'CH'+ch+' '+type+' '+num,raw,value:raw/(op===14?16383:127),
  pulse:op===12,down:op===12|| (op<=9?raw>0:raw>=64),continuous:op!==8&&op!==9&&op!==12}
}

// Share one decode for the synchronous dispatch only. The same event object
// can be dispatched again with different bytes by a controller or test.
const messages=new WeakMap()
export const eventMessage=event=>messages.has(event)?messages.get(event):decodeMessage(event.data)

// Preserve both legacy key formats and the original Note Off velocity.
export function decodeMidi(event){
 const msg=eventMessage(event)
 const kind=event.data[0]&240
 if(!msg||![128,144,176].includes(kind))return
 return {cc:kind===176,down:msg.down,value:event.data[2],code:msg.code,standard:msg.code.replace('CH','Ch ')}
}

export function midiHub(){
 let access
 const ports=new WeakMap()
 function listen(target,property,fn,priority=0){
  let listeners=ports.get(target)
  if(!listeners){
   listeners=new Map()
   ports.set(target,listeners)
   const dispatch=event=>{
    for(const [handler] of [...listeners].sort((a,b)=>b[1]-a[1])){
     if(handler(event)===true)break
    }
   }
   target[property]=property==='onmidimessage'?event=>{
    messages.set(event,decodeMessage(event.data))
    try{dispatch(event)}finally{messages.delete(event)}
   }:dispatch
  }
  listeners.set(fn,priority)
  return ()=>{
   if(!listeners.delete(fn)||listeners.size)return
   target[property]=null
   ports.delete(target)
  }
 }
 return {
  // Keep controller-local selections across a layout host remount, never across a restart.
  selection:new Map(),
  decode:decodeMidi,
  connect:()=>access??=navigator.requestMIDIAccess({sysex:false}).catch(e=>{access=null;throw e}),
  watch:(access,fn)=>listen(access,'onstatechange',fn),
  input:(port,fn,priority)=>listen(port,'onmidimessage',fn,priority)
 }
}

export function shortcuts({inputs,fade,columns,background,search,cues}){
 const keys=new Map()
 function bind(key,label,action,value){keys.set(key,{label,action,value})}
 for(const [i,d] of inputs.slice(0,2).entries()){
  bind('ab'[i],'選択した素材を '+d.toUpperCase()+' にロード','load',d)
  bind('qw'[i],d.toUpperCase()+' の再生・一時停止','play',d)
 }
 if(fade){
  bind(' ','CUT で切り替え','cut')
  bind('enter','AUTO でフェード','auto')
 }
 if(search)bind('/','素材を検索','search')
 bind('o','出力モニター','output')
 if(cues)bind('ctrl+z','直前の Hot Cue 削除を取り消す','undoCue')
 for(let i=0;i<columns;i++)bind(String(i+1),'列 '+(i+1)+' を再生'+(background?'（非表示時も有効）':''),'column',i)
 return keys
}
