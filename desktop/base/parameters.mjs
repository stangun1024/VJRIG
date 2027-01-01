import {signals} from './signals.mjs'

// A parameter has one base, ordered modulations and temporary overrides.
// When the last owner leaves the live engine becomes authoritative again.
export function createParameters(resolve,warn,readBase,restore){
 const active=new Map()
 function effective(p){
  let value=p.base
  for(const {mode,amount} of p.mods.values())value=signals.combine(mode,value,amount)
  for(const amount of p.overrides.values())value=amount
  return p.holds.size?true:value
 }
 function inspect(path){
  const p=active.get(path)
  if(!p)return null
  return {base:p.base,value:effective(p),holds:p.holds.size+p.overrides.size,modulations:p.mods.size}
 }
 function base(path,value){
  const p=active.get(path)
  if(!p)return value
  p.base=value
  return effective(p)
 }
 function own(path,mode,amount,signal){
  if(signal?.aborted)return ()=>{}
  const spec=resolve(path),hold=mode==='hold',temporary=mode==='temporary'
  if(!temporary&&(!spec?.read||spec.kind!==(hold?'boolean':'normalized')||!path.startsWith('/vj/set/fx/')))
   throw Error('対象はFXの'+(hold?'スイッチ':'連続値')+'を選んでください')
  if(!hold&&!temporary)signals.combine(mode,0,amount)
  const p=active.get(path)??{base:readBase(path),mods:new Map(),holds:new Set(),overrides:new Map(),spec}
  if(temporary&&(typeof p.base!==typeof amount||typeof amount==='number'&&!Number.isFinite(p.base)))
   throw Error('元の値を取得できません　'+path)
  const token={}
  active.set(path,p)
  if(hold)p.holds.add(token)
  else if(temporary)p.overrides.set(token,amount)
  else p.mods.set(token,{mode,amount})
  const write=async initial=>spec.run(effective(p),initial)
  function release(){
   signal?.removeEventListener('abort',release)
   if(active.get(path)!==p||!(p.holds.delete(token)||p.mods.delete(token)||p.overrides.delete(token)))return
   if(!p.holds.size&&!p.mods.size&&!p.overrides.size){
    active.delete(path)
    if(temporary&&restore){
     restore(path,p.base,value=>spec.run(value,false)).catch(warn)
     return
    }
   }
   write(false).catch(warn)
  }
  signal?.addEventListener('abort',release,{once:true})
  if(temporary)return write(true)
  write(true).catch(warn)
  if(!hold)release.update=value=>{
   if(active.get(path)!==p||!p.mods.has(token))return
   signals.combine(mode,0,value)
   p.mods.get(token).amount=value
   write(false).catch(warn)
  }
  return release
 }
 function reset(){
  for(const [path,p] of active){
   active.delete(path)
   try{Promise.resolve(p.spec.run(p.base,false)).catch(warn)}catch(e){warn(e)}
  }
 }
 return {inspect,base,reset,active:()=>new Set(active.keys()),hold:(path,signal)=>own(path,'hold',true,signal),
  modulate:(path,mode,amount,signal)=>{
   if(mode==='hold'||mode==='temporary')throw Error('変調方法が不正です')
   return own(path,mode,amount,signal)
  },temporary:(path,value,signal)=>own(path,'temporary',value,signal)}
}
