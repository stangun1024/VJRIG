import {usesMixNodes} from '../sdk/compatibility.mjs'
import {routingInfo} from './channel-model.mjs'
import {connectionIndex,rootOf,moduleAt} from './composition.mjs'

export const W=174,H=150
export const busLabel=(bus,graph)=>routingInfo(graph).labels?.[bus]??bus
export function arrangement(g,catalog,names,index=connectionIndex(g,catalog)){
 const positions={},depth=new Map(),rows=[]
 function rank(id){
  if(depth.has(id))return depth.get(id)
  depth.set(id,0)
  let d=id==='mix'?1:0
  for(const key of index.inputs(id)){
   const src=index.source(id+'.'+key)
   if(src&&rootOf(src)!=='program')d=Math.max(d,1+rank(rootOf(src)))
  }
  const layer=moduleAt(g,id)
  if(id.startsWith('layer:')&&layer?.settings.deck)d=Math.max(1,d)
  depth.set(id,d)
  return d
 }
 const ordered=[...names.keys()].filter(k=>!['mix','program'].includes(k))
 let last=2
 for(const id of ordered){
  const d=rank(id)
  last=Math.max(last,d)
  const row=rows[d]??0
  positions[id]=[d*248,row*196];rows[d]=row+1
 }
 if(usesMixNodes(g.video)){
  const center=(g.decks.length-1)*98
  for(const id of ordered){
   const d=rank(id)
   if(d>0&&rows[d]===1)positions[id][1]=center
  }
  positions.program=[Math.max(last+1,rank('program'))*248,center]
  return positions
 }
 const col=rank('mix')
 const y=Math.max((rows[col]??0)*196,(g.decks.length-1)*98)
 positions.mix=[col*248,y]
 // Center a single processing chain between MIX and PROGRAM.
 for(const id of ordered){
  const d=rank(id)
  if(d>col&&rows[d]===1&&id.startsWith('node:'))positions[id][1]=y
 }
 last=Math.max(last,rank('program'),col+1)
 positions.program=[last*248,Math.max(y,(rows[last]??0)*196)]
 return positions
}
export function placeUnpositioned(positions,saved){
 const taken=[]
 for(const [id,p] of Object.entries(saved??{})){
  if(!Object.hasOwn(positions,id)||!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))continue
  positions[id]=[...p];taken.push(p)
 }
 if(!taken.length)return false
 let moved=false
 for(const [id,p] of Object.entries(positions)){
  if(saved[id])continue
  const start=p[1]
  for(let step=1;taken.some(([x,y])=>Math.abs(p[0]-x)<W+24&&Math.abs(p[1]-y)<H+20);step++){
   p[1]=start+Math.ceil(step/2)*(step%2?-196:196);moved=true
  }
  taken.push(p)
 }
 return moved
}

export function insertionLayout(positions,from,to,existing){
 const [ax,ay]=positions[rootOf(from)],[bx]=positions[rootOf(to)]
 const saved=structuredClone(positions)
 if(existing)delete saved[existing]
 let x=(ax+bx)/2,y=ay
 if(bx>ax&&bx-ax<2*(W+38)){
  for(const p of Object.values(saved))if(p[0]>=bx)p[0]+=248
  x=bx
 }
 while(Object.values(saved).some(p=>Math.abs(p[0]-x)<W+28&&Math.abs(p[1]-y)<H+18))y+=196
 return {saved,x,y}
}
