import {usesMixNodes} from '../sdk/compatibility.mjs'
import {assignDeck,isMix} from './mix-nodes.mjs'
import {modelFor} from './channel-model.mjs'
export function retainedMappings(graph,decks){
 if(!Array.isArray(graph.mappings))return {}
 return {mappings:graph.mappings.filter(m=>{
  const id=/^\/vj\/(?:cmd|set)\/deck\/([^/]+)\//.exec(m?.path)?.[1]
  return !id||decks.includes(id)
 })}
}
export function channelsOf(graph){
 if(graph.channels)return structuredClone(graph.channels)
 const model=modelFor(graph)
 const order=[...new Set([...graph.inputs,...graph.decks])]
 return order.map((deck,i)=>({deck,name:'',bus:model.legacyBus?.(graph,i)??model.defaultBus}))
}
export function nextDeck(graph,channels,nameAt){
 const taken=new Set([...graph.decks,...channels.map(c=>c.deck)])
 for(let i=graph.nextDeck??0;;i++){
  const id=nameAt(i)
  if(!taken.has(id)&&!(id in Object.prototype)&&!['program','output','left','right','air','layer'].includes(id))return id
 }
}
export function checkChannels(graph,mixer){
 const {channels,decks}=graph,model=modelFor(graph,mixer)
 if(!mixer?.channelMixer||!model||!Array.isArray(channels)||!channels.length||channels.length!==decks.length||
    new Set(channels.map(c=>c.deck)).size!==decks.length||channels.some(c=>!decks.includes(c.deck)||!usesMixNodes(graph.video)&&!model.buses.includes(c.bus)||typeof c.name!=='string'||c.name.length>36)||
    graph.inputs.length!==Math.min(mixer.input.length,decks.length))
  throw Error('デッキの接続と合成設定を確認してください')
 model.validate(graph)
}
export function hasRemovedInput(graph,decks){
 return graph.layers.some(l=>l.settings.deck&&!decks.includes(l.settings.deck))||
  graph.video?.links?.some(l=>l.from.startsWith('deck:')&&!decks.includes(l.from.slice(5,-4)))
}
export function routeGraph(graph,channels,ports,mode,mix,spec){
 const model=modelFor(graph,spec)
 const old=graph.channels??[...new Set([...graph.inputs,...graph.decks])].map(deck=>({deck}))
 const decks=graph.decks.filter(d=>channels.some(c=>c.deck===d))
 for(const {deck} of channels)if(!decks.includes(deck))decks.push(deck)
 if(!decks.length)throw Error('デッキを1台以上残してください')
 if(hasRemovedInput(graph,decks))throw Error('削除するデッキを先に映像の配線と合成レイヤーから外してください')
 const inputs=[...new Set([...ports,...decks].filter(d=>decks.includes(d)))].slice(0,spec?.input.length??model.ports??2)
 const previous=channels.map(c=>old.findIndex(x=>x.deck===c.deck))
 channels=structuredClone(channels)
 const patch=model.route({graph,channels,previous,decks,inputs,mode,mix})
 let next=graph.nextDeck??0
 for(const id of [...graph.decks,...decks]){
  let index=0
  for(const letter of id)index=index*26+letter.charCodeAt(0)-96
  if(Number.isSafeInteger(index))next=Math.max(index,next)
 }
 const nextGraph={...graph,channels,...patch,...retainedMappings(graph,decks),mixer:spec?.id??(graph.channels?graph.mixer:model.mixer),decks,inputs,nextDeck:next}
 if(usesMixNodes(graph.video)){
  const video=nextGraph.video=structuredClone(graph.video)
  for(const n of video.nodes)if(isMix(n))for(const s of n.settings.slots){
   if(s.deck&&!decks.includes(s.deck))delete s.deck
  }
  for(const [i,d] of decks.entries())if(!graph.decks.includes(d))assignDeck(video,d,i+1)
  for(const c of nextGraph.channels)delete c.bus
  delete nextGraph.matrixSix.ab
  delete nextGraph.matrixSix.cross
 }else if(graph.video?.disconnected){
  const disconnected=graph.video.disconnected.filter(to=>!to.startsWith('mix.deck:')||decks.includes(to.slice(9)))
  nextGraph.video={...graph.video,disconnected}
 }
 return nextGraph
}
