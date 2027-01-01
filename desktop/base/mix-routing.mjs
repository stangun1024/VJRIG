import {mixSlots} from './mix-nodes.mjs'

// Compile the gain paths alongside the image graph. A deck strip is applied once,
// at its first mixer. FX pass through the signal and layer overlays are video-only.
export function mixRouting(graph,plan,nodes,env){
 const signals=new Map(),mixes=new Map()
 const source=to=>signals.get(plan.sourceOf(to))
 const row=d=>env.row?.(d)
 const master=()=>env.master?.()??1
 const stages=[]
 for(const id of plan.order){
  const node=nodes.get(id)
  if(node.deck){
   const d=node.deck
   signals.set(id+'.out',{deck:d,levels:new Map([[d,1]])})
   continue
  }
  if(id==='program'||node.missing)continue
  const sources=Object.keys(node.inputs).map(k=>source(id+'.'+k))
  if(!node.mix&&sources.some(s=>!s))continue
  if(!node.mix&&sources.length===1&&!node.layer){
   signals.set(id+'.out',sources[0])
   continue
  }
  const levels=new Map()
  const branches=sources.map(s=>{
   for(const d of s?.levels.keys()??[])levels.set(d,0)
   return s
  })
  const ab=node.config.addon==='video.blend'
  let slots=node.mix?node.config.settings.slots:null
  const indices=new Map(slots?.map((s,i)=>[s.key,i]))
  let previous,levelsByIndex
  const signal={levels,branches,ab,flashed:new Set(),amount:()=>env.moduleValues?.get(id)??node.config.settings?.amount??0,
   strip:i=>row(branches[i]?.deck),
   index:key=>indices.get(key),
   setSlots:next=>{slots=next},
   get slots(){return mixSlots(node.config,env.moduleValues,slots)},
   weight(i,visual=true){
    const list=this.slots
    if(list!==previous){
     const solo=list.some(s=>s.solo)
     levelsByIndex=[]
     for(const s of list)levelsByIndex[indices.get(s.key)]=s.mute||solo&&!s.solo?null:s.opacity/100
     previous=list
    }
    const strip=this.strip(i)
    if(levelsByIndex[i]==null)return 0
    const alpha=(strip?.alpha??1)*(visual&&strip?.flash?1:levelsByIndex[i])
    return alpha*(ab?(i?this.amount():100-this.amount())/100:1)
   }}
  if(node.mix)mixes.set(id,signal)
  signals.set(id+'.out',signal)
  stages.push(()=>{
   signal.flashed.clear()
   for(const d of levels.keys())levels.set(d,0)
   let total=0
   for(let i=0;i<branches.length;i++){
    const s=branches[i]
    if(!s)continue
    const weight=node.mix?signal.weight(i,false):s.deck?row(s.deck)?.alpha??1:1
    // A momentary FLASH affects load protection and pixels, never the audio mix.
    if(node.mix&&s.deck&&signal.strip(i)?.flash&&signal.weight(i))signal.flashed.add(s.deck)
    if(weight&&s.flashed?.size)for(const d of s.flashed)signal.flashed.add(d)
    let loaded=false
    for(const [d,value] of s.levels){
     if(value&&env.source?.(d))loaded=true
     levels.set(d,levels.get(d)+value*weight)
    }
    if(loaded)total+=weight
   }
   if(!ab&&total>1)for(const [d,value] of levels)levels.set(d,value/total)
  })
 }
 const main=source('program.mix')
 const overlays=graph.layers.filter(l=>!graph.disabled.includes(l.addon)).map(l=>[l,source('program.layer:'+l.id)])
 let dirty=true
 function level(s,d){
  if(dirty){for(const update of stages)update();dirty=false}
  return (s?.levels.get(d)??0)*(s?.deck?row(d)?.alpha??1:1)
 }
 return {
  mixes,invalidate(){dirty=true},
  gain(d){return Math.min(1,level(main,d)*master()*(row(d)?.volume??100)/100)},
  onAir(d){
   if(master()&&(level(main,d)>0||main?.flashed?.has(d)))return true
   return overlays.some(([l,s])=>(env.moduleValues?.get('layer:'+l.id)??l.settings.opacity??100)>0&&
    (level(s,d)>0||s?.flashed?.has(d)))
  },
  targets(id,side){
   const branches=mixes.get(id)?.branches
   const other=branches?.[1-side]
   return [...branches?.[side]?.levels.keys()??[]].filter(d=>!other?.levels.has(d))
  }
 }
}
