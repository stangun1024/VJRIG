import {usesLocalInputs} from '../sdk/compatibility.mjs'
// Workspace settings and snapshots consist of primitives, arrays and plain
// records. Property insertion order is irrelevant, array order is significant.
export function sameData(a,b){
 if(a===b)return true
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
 if(Array.isArray(a)){
  if(!Array.isArray(b)||a.length!==b.length)return false
  for(let i=0;i<a.length;i++)if(!sameData(a[i],b[i]))return false
  return true
 }
 if(Array.isArray(b))return false
 const keys=Object.keys(a)
 if(keys.length!==Object.keys(b).length)return false
 for(const k of keys)if(!Object.hasOwn(b,k)||!sameData(a[k],b[k]))return false
 return true
}

// Compute this once before preparing the next configuration. In particular,
// saving a page must not reset live FX, rebuild video or cancel an AUTO fade.
export function graphChanges(before,next,workspace){
 const changed=key=>!sameData(before[key],next[key])
 const reset=!!workspace||next.mixer!==before.mixer||!!next.channels!==!!before.channels
 const layers=!!workspace||changed('layers')
 const bindings=layers||changed('disabled')
 const videoChanged=changed('video')
 // Fader moves and stack order do not change the ports or their wiring.
 const topology=v=>({...v,nodes:v.nodes.map(n=>n.addon==='video.mix'||n.addon==='video.blend'?
  {...n,settings:{...n.settings,slots:Object.fromEntries(n.settings.slots.map(s=>[s.key,s.deck]))}}:n)})
 const strips=videoChanged&&usesLocalInputs(before.video)&&usesLocalInputs(next.video)&&sameData(topology(before.video),topology(next.video))
 const values=layers||videoChanged&&!strips
 const inputs=!next.channels&&changed('inputs')
 // MIX slots are keyed by deck ID. Reordering a legacy pair keeps its slots.
 const routesChanged=next.channels
  ?!sameData(before.channels?.map(c=>[c.deck,c.bus]),next.channels.map(c=>[c.deck,c.bus]))
  :!!before.channels||inputs&&!sameData([...(before.inputs??[])].sort(),[...(next.inputs??[])].sort())
 // Providers can own additional top-level state. Ignore presentation-only writes.
 const modelChanged=!!next.channels&&[...new Set([...Object.keys(before),...Object.keys(next)])]
  .some(k=>!['layouts','layers','video','nodeView','mappings','tempo','disabled'].includes(k)&&changed(k))
 return {
  reset,bindings,values,
  video:bindings||values||changed('decks')||routesChanged,
  inheritMix:!next.channels&&(next.mixer!==before.mixer||inputs),
  mixer:reset||inputs||modelChanged
 }
}

export function restoreSnapshot(next,previous){
 if(!next.graph)next.graph=previous.graph
 if(previous){
  if(sameData(next.audio,previous.audio))next.audio=previous.audio
  if(sameData(next.fx,previous.fx))next.fx=previous.fx
 }
 return next
}
