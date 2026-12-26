import {signals} from '../sdk.mjs'
import {player,compile} from './player.mjs'
const bands={bass:[20,250],mid:[250,2000],high:[2000,16000]}
export function level(frame,band){
 if(!frame)return null
 if(band==='volume'||band==='peak')return frame[band]
 const [min,max]=bands[band],scale=frame.fftSize/frame.sampleRate
 let sum=0
 for(let i=Math.ceil(min*scale);i<Math.min(frame.spectrum.length,max*scale);i++)sum+=frame.spectrum[i]**2
 return Math.min(1,Math.sqrt(sum))
}
export function pulse(beat,interval,width){
 return (beat/interval)%1<width?1:0
}

export function generator(sdk,settings,name,emit){
 const audio=name==='reactive'
 let run,release,transform,previous
 function configure(){
  release?.();release=previous=undefined
  transform=signals.transform({gain:(settings.amount??10)/10,smoothing:60})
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
  if(audio){
   const push=frame=>publish(transform(level(frame,settings.source??'volume')))
   sdk.audio.subscribe(push,run.signal);push(sdk.audio.read())
  }else{
   const tick=()=>publish(pulse(sdk.clock.read().beat,Number(settings.source??1),(settings.amount??30)/100))
   const timer=setInterval(tick,10)
   run.signal.addEventListener('abort',()=>clearInterval(timer));tick()
  }
 }
 return {toggle,configure,dispose:stop,get running(){return !!run},get value(){return previous}}
}

export function automation(sdk,settings,id,emit){
 const path='/vj/cmd/plugin/automation/'+id
 let watch,unregister,progress=null
 const play=player(sdk,e=>sdk.notice(e),beats=>{progress=beats;emit()})
 function rows(){
  return Array.from({length:Math.min(32,settings.length??0)},(_,i)=>JSON.parse(settings['row'+i]))
 }
 function stop(){watch?.abort();watch=null;play.stop();emit()}
 function start(){if(sdk.inputReady())play.start(rows())}
 function arm(){
  if(watch)return stop()
  compile(rows(),sdk.controls)
  watch=new AbortController()
  let first=true,high=false
  sdk.board.subscribe('signal:'+settings.trigger,s=>{
   const now=(s?.value??0)>=(settings.trigger==='beat'?.5:(settings.threshold??50)/100)
   if(!first&&now&&!high&&!play.running)try{start()}catch(e){sdk.notice(e.message)}
   high=now;first=false
  },watch.signal)
  emit()
 }
 function configure(){
  stop()
  unregister?.()
  unregister=sdk.controls.register({path,title:'Automation · '+(settings.name||id.slice(0,4)),kind:'trigger',run:start,read:()=>play.running})
 }
 configure()
 return {start,stop,arm,configure,path,dispose(){stop();unregister?.()},get armed(){return !!watch},get progress(){return progress}}
}
