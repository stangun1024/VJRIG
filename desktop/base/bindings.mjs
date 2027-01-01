// Resolve on every action. A changing input must never leave a stale command target.
export function resolveDeck(target,state,matrix){
 const {graph,deck,fx}=state
 if(target==='left'||target==='right')return graph.inputs[target==='left'?0:1]
 if(target==='layer')return matrix?.inputs[matrix.selected()]
 if(target==='air'){
  if(fx.black)return
  const live=graph.decks.filter(id=>deck[id]?.onAir)
  return live.length===1?live[0]:undefined
 }
 return graph.decks.includes(target)?target:undefined
}
export function createCrossfade(command,initial){
 let duration=Number(initial)
 return Object.freeze({
  get duration(){return duration},
  setDuration(ms){if([500,1000,2000,4000].includes(ms))duration=ms},
  move(percent){return command('mix',percent)},
  cut(){return command('transition',0)},
  auto(){return command('transition',duration)}
 })
}
