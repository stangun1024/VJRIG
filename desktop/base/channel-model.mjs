import {usesMixNodes} from '../sdk/compatibility.mjs'
// One catalog per renderer. The array is updated in place after package approval.
// API 1 mixers without a model retain the original layered channel contract.
import {primary} from './mix-nodes.mjs'
let catalog=[],compatibility
export function registerChannelModels(list,legacy){
 catalog=list;compatibility=legacy
}
export function modelFor(graph,spec=catalog.find(m=>m.id===graph.mixer)){
 return spec?.channelModel??compatibility
}
export function routingInfo(graph){
 if(usesMixNodes(graph.video)){
  const ab=primary(graph)
  return {title:ab?.name??'映像ノード',fade:!!ab,buses:[],detail:'映像ノードで合成'}
 }
 const model=modelFor(graph)
 return model?.describe(graph)??{title:graph.mixer,buses:[],fade:false}
}
export function connected(graph,channel){
 const model=modelFor(graph)
 return model?channel.bus!==model.disconnected:channel.bus!=='off'
}
export function newChannel(graph,deck){
 return usesMixNodes(graph.video)?{deck,name:''}:{deck,name:'',bus:modelFor(graph).defaultBus}
}

// Portable default model. Mixer state is independent of the channel order.
// Slots and per-channel data always follow their deck, including in the editor.
export function createChannelModel({buses,columns=0,defaultBus=buses?.[0],title='カスタム合成',initial={},channel={},fade=false,disconnected}){
 if(!Array.isArray(buses)||!buses.length||new Set(buses).size!==buses.length||
    buses.some(id=>typeof id!=='string'||!id.trim()||id.length>64)||!buses.includes(defaultBus)||disconnected!==undefined&&!buses.includes(disconnected)||
    !Number.isSafeInteger(columns)||columns<0||columns>4096)throw Error('バスまたは列数が不正です')
 const record=o=>o&&typeof o==='object'&&!Array.isArray(o)
 const validId=id=>Number.isSafeInteger(id)&&id>0
 const validSlot=s=>s===null||validId(s)||record(s)&&validId(s.assetId)&&validId(s.cueId)
 const state=structuredClone(initial),row=structuredClone(channel)
 if(!record(state)||!record(row))throw Error('ミキサーの初期値が不正です')
 return {
  buses:[...buses],defaultBus,disconnected,
  describe:()=>({title,buses,fade}),
  route({graph,channels,previous}){
   return {mixState:structuredClone(graph.mixState??state),channels:channels.map((c,i)=>{
    const old=graph.channels?.[previous[i]]
    return {...c,state:structuredClone(c.state??old?.state??row),
     slots:structuredClone(c.slots??old?.slots??Array(columns).fill(null))}
   })}
  },
  saveGrid(graph,{slots}){
   if(!Array.isArray(slots)||slots.length!==graph.channels.length)throw Error('クリップの行数が不正です')
   return {...graph,channels:graph.channels.map((c,i)=>({...c,slots:structuredClone(slots[i])}))}
  },
  validate(graph){
   if(!record(graph.mixState)||graph.channels.some(c=>!record(c.state)||!Array.isArray(c.slots)||c.slots.length!==columns||!c.slots.every(validSlot)))
    throw Error('チャンネルの保存データまたは列数が不正です')
  }
 }
}
