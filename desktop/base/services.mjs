// A workspace owns the players and signal sources. Widgets subscribe only while visible.
export function performanceModules(sdk){
 const factories=new Map(sdk.catalog.filter(s=>s.serviceFactory&&s.service).map(s=>[s.service,s]))
 const entries=new Map()
 function acquire(key,initial){
  if(entries.has(key))return entries.get(key)
  const settings={...initial},views=new Set()
  const emit=()=>{for(const fn of views)fn(false)}
  const [name,id]=key.split(':')
  const provider=factories.get(name)
  if(!provider||sdk.state.graph.disabled.includes(provider.id))throw Error('サービスを利用できません　'+name)
  const service=provider.serviceFactory(sdk,settings,id??name,emit)
  const instance={settings,service,
   bind(fn,signal){views.add(fn);signal.addEventListener('abort',()=>views.delete(fn),{once:true})},
   update(patch){Object.assign(settings,patch);service.configure();for(const fn of views)fn(true)}}
  entries.set(key,instance)
  return instance
 }
 // Layout previews may observe an existing player, but must never start one
 // or register its controls. Keep mutable settings and actions out of the view.
 function preview(key,initial){
  const entry=entries.get(key)
  const settings=structuredClone(entry?.settings??initial),service={}
  function read(){
   if(!entry)return
   for(const [key,value] of Object.entries(entry.service))if(typeof value!=='function')service[key]=value
  }
  read()
  return {settings,service,update(){},bind(fn,signal){
   entry?.bind(config=>{
    if(config)Object.assign(settings,structuredClone(entry.settings))
    read();fn(config)
   },signal)
  }}
 }
 function drop(key){entries.get(key)?.service.dispose();entries.delete(key)}
 function clear(){for(const key of entries.keys())drop(key)}
 sdk.signal.addEventListener('abort',clear)
 return {acquire,preview,drop,clear,
  restore(saved){
   for(const [key,value] of Object.entries(saved??{}))
    if(/^[a-z][a-z0-9.-]*(?::[a-zA-Z0-9_-]{1,80})?$/.test(key)&&factories.has(key.split(':')[0])){
     try{acquire(key,value)}catch(e){sdk.notice(e.message)}
    }
  },
  snapshot(){return Object.fromEntries([...entries].map(([key,entry])=>[key,{...entry.settings}]))}}
}
