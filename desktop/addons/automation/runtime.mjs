import {player,compile} from './player.mjs'
export function pulse(beat,interval,width){
 return (beat/interval)%1<width?1:0
}

export function generator(sdk,settings,name,emit){
 let run,release,previous
 function configure(){
  release?.();release=previous=undefined
 }
 function publish(value){
  if(value===previous)return
  previous=value;sdk.board.signal(name,value)
  if(value===null){release?.();release=null}
  else if(settings.target){
   if(release)release.update(value)
   else release=sdk.controls.modulate(settings.target,'replace',value,run.signal)
  }
  emit()
 }
 function stop(){
  if(!run)return
  run.abort();run=null;sdk.board.signal(name,null);configure();emit()
 }
 function toggle(){
  if(run)return stop()
  run=new AbortController()
  configure()
  const tick=()=>publish(pulse(sdk.clock.read().beat,Number(settings.source??1),(settings.amount??30)/100))
  const timer=setInterval(tick,10)
  run.signal.addEventListener('abort',()=>clearInterval(timer));tick()
 }
 return {toggle,configure,dispose:stop,get running(){return !!run},get value(){return previous}}
}

// Older workspaces stored the signal name directly in trigger.
export function triggerSource(settings){
 const {trigger,signalName}=settings
 if(!trigger||trigger==='manual'||trigger==='beat')return {mode:trigger||'manual',name:signalName??''}
 return {mode:'signal',name:trigger==='signal'?signalName??'':trigger}
}
export function automationPaths(id){
 return {path:'/vj/cmd/plugin/automation/'+id,gatePath:'/vj/set/plugin/automation/'+id}
}
export function automation(sdk,settings,id,emit){
 const {path,gatePath}=automationPaths(id)
 let watch,unregister,unregisterGate,progress=null,frame=null,gate
 const play=player(sdk,message=>{releaseGate();sdk.notice(message)},(beats,next)=>{
  progress=beats;frame=next??null;emit()
 })
 function rows(){
  return Array.from({length:Math.min(32,settings.length??0)},(_,i)=>JSON.parse(settings['row'+i]))
 }
 function releaseGate(){
  gate?.abort();gate=null
  emit()
 }
 function stop(){
  watch?.abort();watch=null
  play.stop();releaseGate()
 }
 function start(){
  if(gate||!sdk.inputReady())return
  return play.start(rows(),{quantize:settings.quantize,retrigger:settings.retrigger===true})
 }
 function setGate(on){
  if(on===!!gate)return
  if(!on){
   play.stop();releaseGate()
   return
  }
  if(!sdk.inputReady())return
  const plan=rows()
  compile(plan,sdk.controls)
  play.stop()
  gate=new AbortController()
  return play.start(plan,{quantize:settings.quantize,gate:gate.signal})
 }
 function arm(){
  if(watch)return stop()
  const {mode,name}=triggerSource(settings)
  if(mode==='manual')return
  const key=mode==='beat'?'beat':name
  const threshold=mode==='beat'?50:settings.threshold??50
  if(typeof key!=='string'||!/^[a-z][a-z0-9.-]{0,63}$/.test(key))throw Error('信号名は英小文字で始まる英小文字・数字・ハイフン・ピリオドの64文字以内です')
  if(!Number.isFinite(threshold)||threshold<1||threshold>100)throw Error('しきい値は1〜100%です')
  compile(rows(),sdk.controls)
  watch=new AbortController()
  let first=true,high=false,opened
  sdk.board.subscribe('signal:'+key,s=>{
   const now=(s?.value??0)>=threshold/100
   if(!first&&now!==high)try{
    if(settings.signalMode==='gate'){
     if(now&&!gate){setGate(true);opened=gate}
     if(!now&&opened===gate)setGate(false)
    }else if(now)start()
   }catch(e){sdk.notice(e.message)}
   high=now;first=false
  },watch.signal)
  emit()
 }
 function unregisterBoth(){unregister?.();unregisterGate?.()}
 function configure(){
  stop();unregisterBoth()
  const title='Automation · '+(settings.name||id.slice(0,4))
  unregister=sdk.controls.register({path,title:title+' · Trigger',kind:'trigger',run:start,read:()=>!gate&&play.running})
  unregisterGate=sdk.controls.register({path:gatePath,title:title+' · Gate',kind:'boolean',run:setGate,read:()=>!!gate})
 }
 configure()
 return {start,stop,arm,configure,setGate,path,gatePath,dispose(){stop();unregisterBoth()},
  get gated(){return !!gate},get armed(){return !!watch},get progress(){return progress},get frame(){return frame}}
}
