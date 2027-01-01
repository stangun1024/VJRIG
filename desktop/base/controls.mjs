// Addresses name operations, never UI elements. State comes back from the engine.
import {faders} from './mix-nodes.mjs'
import {createParameters} from './parameters.mjs'
import {fxNodes,fxFields,fxPath,fxSettings} from './fx.mjs'
export function createControls(getState,command,crossfade,warn=console.error){
 const custom=new Map(),listeners=new Map(),pending=new Map()
 const address=/^\/vj\/(cmd|set|event|state)\/[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/
 const emit=(path,value)=>{
  for(const fn of [...(listeners.get(path)??[])])try{fn(value)}catch(e){console.error(e)}
 }
 const watch=(path,fn,signal)=>{
  if(signal?.aborted)return ()=>{}
  const group=listeners.get(path)??new Set()
  listeners.set(path,group);group.add(fn)
  const off=()=>{
   group.delete(fn)
   if(!group.size&&listeners.get(path)===group)listeners.delete(path)
   signal?.removeEventListener('abort',off)
  }
  signal?.addEventListener('abort',off,{once:true})
  return off
 }
 let cache,cachedGraph,index
 function list(){
  const {graph}=getState()
  if(cache&&cachedGraph===graph)return cache
  const nodes=fxNodes(graph)
  const items=[]
  function add(path,title,kind,run,read){
   items.push({path:'/vj/'+path,title,kind,run,read})
  }
  for(const deck of getState().graph.decks){
   const d=deck.toUpperCase()+'　'
   const state=()=>getState().deck[deck]
   for(const [op,label] of [['play','再生'],['pause','一時停止'],['toggle','再生／一時停止'],['loop','ループ切替']]){
    add('cmd/deck/'+deck+'/'+op,d+label,'trigger',()=>command(({play:'start',toggle:'play'})[op]??op,null,deck),
     ()=>op==='loop'?state()?.loop:state()?.playing)
   }
   add('set/deck/'+deck+'/position',d+'再生位置','normalized',v=>{
    const a=state()
    if(!a?.id||!a.duration)throw Error('素材がありません')
    if(a.lock&&a.onAir)throw Error('送出中のシークはニードルロックで保護されています')
    return command('seek',v*a.duration,deck)
   },()=>state()?.duration?state().pos/state().duration:0)
  }
  for(const [op,label] of [['cut','CUT'],['auto','AUTO']])
   add('cmd/mixer/'+op,label,'trigger',()=>crossfade[op]())
  add('set/mixer/crossfade','クロスフェーダー','normalized',v=>crossfade.move(v*100),()=>getState().mix/100)
  for(const n of faders(graph)){
   const id='node:'+n.id,path='mixer/'+n.id+'/'
   add('set/'+path+'crossfade',n.name+' · クロスフェーダー','normalized',v=>command('mix',v*100,id),
    ()=>(getState().moduleValues?.[id]??n.settings.amount)/100)
   for(const op of ['cut','auto'])add('cmd/'+path+op,n.name+' · '+op.toUpperCase(),'trigger',
    ()=>command('transition',op==='cut'?0:crossfade.duration,id))
  }
  add('set/fx/black','暗転','boolean',black=>command('fx',{black}),()=>getState().fx.black)
  for(const n of nodes){
   const id='node:'+n.id,initial=fxSettings(n.settings,true)
   const read=()=>getState().moduleValues?.[id]??(graph.fxAlias===n.id?getState().fx:initial)
   const prefix=fxPath(graph,n.id)
   for(const [key,{label,type,max}] of Object.entries(fxFields)){
    if(type==='select')continue
    items.push({path:prefix+key,title:(n.name||n.id)+' · '+label,kind:max?'normalized':'boolean',
     enablePath:key==='on'?null:prefix+'on',
     run:(v,enable=true)=>command('fx',{...(!enable||key==='on'?{}:{on:true}),[key]:max?v*max:v},id),
     read:()=>max?read()[key]/max:read()[key]})
   }
  }
  cache=[...items,...custom.values()]
  cachedGraph=graph
  index=new Map(cache.map(item=>[item.path,item]))
  return cache
 }
 const resolve=path=>{list();return index.get(path)}
 const readBase=path=>pending.get(path)?.value??resolve(path)?.read?.()
 const parameters=createParameters(resolve,warn,readBase,writeBase)
 function fx(values,id){
  const next={...values}
  for(const [k,v] of Object.entries(values)){
   const path=(id?fxPath(getState().graph,id.slice(5)):'/vj/set/fx/')+k,scale=fxFields[k]?.max
   next[k]=scale?parameters.base(path,v/scale)*scale:parameters.base(path,v)
  }
  return command('fx',next,id)
 }
 function register(item,signal){
  if(!address.test(item.path)||!item.path.startsWith('/vj/'+(item.kind==='trigger'?'cmd':'set')+'/plugin/')||
     !['trigger','boolean','normalized'].includes(item.kind)||!item.title||typeof item.run!=='function'||
     (item.read!=null&&typeof item.read!=='function')||resolve(item.path))throw Error('操作定義が不正または重複しています　'+item.path)
  if(signal?.aborted)return ()=>{}
  const spec=Object.freeze({...item})
  custom.set(spec.path,spec);cache=null
  const off=()=>{if(custom.get(spec.path)===spec){custom.delete(spec.path);cache=null}signal?.removeEventListener('abort',off)}
  signal?.addEventListener('abort',off,{once:true})
  return off
 }
 async function dispatch(path,value){
  const item=resolve(path)
  if(!item)throw Error('操作先がありません　'+path)
  if(item.kind==='boolean'?typeof value!=='boolean':item.kind==='normalized'?
   !Number.isFinite(value)||value<0||value>1:value!==undefined)throw Error('操作値が不正です　'+path)
  if(item.kind==='trigger')return void await item.run()
  await writeBase(path,value,v=>item.run(v))
 }
 // A fast second press must see a pending restoration before the engine replies.
 async function writeBase(path,value,run){
  const token={value}
  pending.set(path,token)
  try{await run(parameters.base(path,value))}
  finally{if(pending.get(path)===token)pending.delete(path)}
 }
 function sync(next,prev){
  for(const d of next.graph.decks){
   const a=next.deck[d],b=prev.deck[d]
   if(!b||!a)continue
   for(const key of ['playing','loop','onAir'])if(a[key]!==b[key])emit('/vj/state/deck/'+d+'/'+key,a[key])
   if(a.playing!==b.playing)emit('/vj/event/deck/'+d+(a.playing?'/started':'/stopped'),a.id)
   if(a.id!==b.id&&a.id)emit('/vj/event/deck/'+d+'/loaded',a.id)
  }
  for(const [key,val] of Object.entries(next.fx))if(prev.fx[key]!==val)emit('/vj/state/fx/'+key,val)
  if(next.mix!==prev.mix)emit('/vj/state/mixer/crossfade',next.mix/100)
  if(!listeners.size)return
  const previous=prev.graph===next.graph?null:new Map(fxNodes(prev.graph).map(n=>[n.id,n]))
  for(const n of fxNodes(next.graph)){
   if(n.id===next.graph.fxAlias)continue
   const old=previous?previous.get(n.id):n
   if(!old)continue
   const id='node:'+n.id,path='/vj/state/fx/'+n.id+'/'
   const keys=Object.keys(fxFields).filter(key=>listeners.has(path+key))
   if(!keys.length)continue
   const a=next.moduleValues?.[id]??fxSettings(n.settings,true)
   const b=prev.moduleValues?.[id]??fxSettings(old.settings,true)
   for(const key of keys)if(a[key]!==b[key])emit(path+key,a[key])
  }
 }
 function toggle(path){
  const value=parameters.inspect(path)?.base??readBase(path)
  if(typeof value!=='boolean')return Promise.reject(Error('スイッチを指定してください'))
  return dispatch(path,!value)
 }
 async function temporary(path,value,signal){
  if(signal.aborted)return
  const item=resolve(path)
  if(!item?.read||!(item.kind==='boolean'?typeof value==='boolean':
   item.kind==='normalized'&&Number.isFinite(value)&&value>=0&&value<=1))
   throw Error('復元できる操作先と値を指定してください　'+path)
  // An FX parameter normally enables its node. Preserve a bypassed node too.
  const on=item.enablePath
  if(on&&(parameters.inspect(on)?.base??readBase(on))===false)
   await parameters.temporary(on,true,signal)
  if(!signal.aborted)await parameters.temporary(path,value,signal)
 }
 const api=Object.freeze({register,dispatch,temporary,toggle,inspect:parameters.inspect,modulate:parameters.modulate,
  kind:path=>resolve(path)?.kind,
  hold:(path,signal)=>path.startsWith('/vj/set/fx/')?parameters.hold(path,signal):null,
  list:()=>list().map(({path,title,kind})=>({path,title,kind})),
  read:path=>resolve(path)?.read?.()??null,
  subscribe(path,fn,signal){
   if(!address.test(path)||!/^\/vj\/(event|state)\//.test(path))throw Error('通知先が不正です')
   return watch(path,fn,signal)
  }
 })
 return {api,sync,fx,reset:parameters.reset,active:parameters.active}
}
