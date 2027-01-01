import {sameData} from './state-changes.mjs'
// Runtime facts only. No subscriber can seek or load a deck by publishing a selection.
export function createBoard(){
 const values=new Map(),listeners=new Map()
 function set(key,value){
  const old=values.get(key)
  if(old&&value&&Object.keys(old).length===Object.keys(value).length&&Object.keys(old).every(k=>old[k]===value[k]))return
  if(!old&&!value)return
  if(value)values.set(key,Object.freeze(value));else values.delete(key)
  for(const fn of listeners.get(key)??[])try{fn(values.get(key)??null)}catch(e){console.error(e)}
 }
 const api=Object.freeze({
  signal(name,value){
   if(!/^[a-z][a-z0-9.-]{0,63}$/.test(name)||value!==null&&(!Number.isFinite(value)||value<0||value>1))throw Error('信号名または値が不正です')
   set('signal:'+name,value===null?null:{value})
  },
  read:key=>values.get(key)??null,
  folder(id){set('folder',{id})},
  subscribe(key,fn,signal){
   if(signal?.aborted)return ()=>{}
   if(!listeners.has(key))listeners.set(key,new Set())
   const group=listeners.get(key)
   group.add(fn)
   const off=()=>{
    signal?.removeEventListener('abort',off)
    group.delete(fn)
    if(!group.size&&listeners.get(key)===group)listeners.delete(key)
   }
   signal?.addEventListener('abort',off,{once:true})
   fn(values.get(key)??null)
   return off
  },
  select(source,assetId,cueId=null){
   const selection=assetId?{source,assetId,cueId}:null
   set('browser:'+source,selection)
   set('browser',selection)
  },
  selectCell(row,column,slot){
   set('matrix',{row,column,assetId:slot?.assetId??slot??null,cueId:slot?.cueId??null})
  }
 })
 let routing
 const players=new Set()
 return {api,
  audio(key,value){set('audio:'+key,value==null?null:{value})},
  clearCell(){set('matrix',null)},
  clear(){routing='';for(const k of [...values.keys()])if(k!=='players'&&!k.startsWith('player:'))set(k,null)},
  player(id,status){
   const changed=players.has(id)!==!!status
   if(status)players.add(id);else players.delete(id)
   set('player:'+id,status)
   if(changed)set('players',players.size?[...players].sort((a,b)=>a-b):null)
  },
  sync({deck,graph,mixerLive,fx},asset){
   set('matrix:logo',mixerLive?.logo?{...mixerLive.logo,onAir:!!mixerLive.logo.assetId&&mixerLive.logo.opacity>0&&!fx.black}:null)
   set('matrix:fx',mixerLive?.fx)
   if(!sameData(routing,graph.channels)){
    routing=graph.channels
    set('channels',graph.channels?.map(c=>Object.freeze(structuredClone(c)))??null)
   }
   set('inputs',{left:graph.inputs[0],right:graph.inputs[1]??null})
   for(const key of values.keys())if(key.startsWith('deck:')&&!deck[key.slice(5)])set(key,null)
   for(const [d,a] of Object.entries(deck)){
    const file=a.id?asset(a.id):null
    set('deck:'+d,{deck:d,assetId:a.id||null,name:file?.name??'',cueId:a.region?.id??null,
     cueName:a.region?.name??'',playing:a.playing,rate:a.rate,onAir:a.onAir})
   }
  }}
}
