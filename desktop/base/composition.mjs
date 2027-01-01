import {usesMixNodes,usesLocalInputs} from '../sdk/compatibility.mjs'
import {assignDeck,isMix,mixKeys,mixSlotLabel,slot} from './mix-nodes.mjs'
import {newChannel,routingInfo} from './channel-model.mjs'
import {settingsFor,parseOptions} from './options.mjs'
import {sameData as equal} from './state-changes.mjs'
import {compileVideo,videoPorts,autoRoutes,resolvedLinks,layerPort} from './video-graph.mjs'
import {channelsOf,routeGraph,nextDeck} from './routing.mjs'
import {nameAt} from './graph.mjs'

import {fxSettings} from './fx.mjs'
export const rootOf=path=>path.split('.')[0]
export const source=(g,to)=>g.video?.disconnected?.includes(to)?undefined:
 g.video?.links.find(l=>l.to===to)?.from??autoRoutes(g).get(to)
export function targetName(to,names,g){
 const [id,key]=to.split('.')
 if(id==='mix')return 'MIX ・ '+names.get(key)
 if(id==='program')return 'PROGRAM ・ '+(key==='mix'?'メイン映像':names.get(key))
 const n=moduleAt(g,id)
 if(isMix(n))return names.get(id)+' ・ 入力 '+mixSlotLabel(n,key)
 return names.get(id)+(key==='over'?' ・ 入力 2':'')
}
export const moduleAt=(g,id)=>id?.startsWith('layer:')?g.layers.find(l=>'layer:'+l.id===id):g.video?.nodes.find(n=>'node:'+n.id===id)
export function labels(g,catalog){
 const names=new Map(videoPorts(g).map(([port,title])=>[rootOf(port),title]))
 for(const c of g.channels??[])if(c.name)names.set('deck:'+c.deck,c.name+' · '+c.deck.toUpperCase())
 g.layers.forEach((l,i)=>names.set('layer:'+l.id,(i+1)+' · '+(l.name||catalog.find(a=>a.id===l.addon)?.title||l.addon)))
 return names
}
export function inputs(g,catalog,id,defaults){
 const n=moduleAt(g,id)
 if(usesMixNodes(g.video)&&id==='program')return ['mix',...g.layers.map(l=>'layer:'+l.id)]
 if(usesMixNodes(g.video)&&isMix(n))return mixKeys(n)
 if(id==='mix'||id==='program')return [...(defaults??autoRoutes(g)).keys()].filter(to=>rootOf(to)===id).map(to=>to.split('.')[1])
 if(!n)return []
 if(id.startsWith('layer:'))return layerPort(n,catalog)?['in']:[]
 return catalog.find(a=>a.id===n.addon)?.input??[]
}
// One index per editor draw. Mutations always validate against a fresh graph.
function linkIndex(g){
 const defaults=autoRoutes(g),edges=resolvedLinks(g,defaults)
 const incoming=new Map(),outgoing=new Map(),reachable=new Map()
 for(const edge of edges){
  incoming.set(edge.to,edge)
  const id=rootOf(edge.from)
  if(!outgoing.has(id))outgoing.set(id,[])
  outgoing.get(id).push(edge)
 }
 function allowed(from,to){
  const start=rootOf(to)
  if(!['node','layer','mix','program'].includes(start.split(':')[0]))return false
  const output=from||defaults.get(to)
  if(!output)return true
  // Replacing an incoming edge cannot change reachability from its target.
  // All input ports of that target therefore share the same cycle check.
  if(!reachable.has(start)){
   const seen=new Set([start])
   for(const id of seen)for(const edge of outgoing.get(id)??[])seen.add(rootOf(edge.to))
   reachable.set(start,seen)
  }
  return !reachable.get(start).has(rootOf(output))
 }
 return {defaults,edges,incoming,outgoing,allowed,source:to=>incoming.get(to)?.from}
}
export function connectionIndex(g,catalog){
 const links=linkIndex(g),ports=new Map()
 return {...links,names:labels(g,catalog),inputs(id){
  if(!ports.has(id))ports.set(id,inputs(g,catalog,id,links.defaults))
  return ports.get(id)
 }}
}
export function canLink(g,from,to){
 return linkIndex(g).allowed(from,to)
}
function clearDisconnections(g,match){
 if(!g.video?.disconnected)return
 g.video.disconnected=g.video.disconnected.filter(to=>!match(to))
 if(!g.video.disconnected.length)delete g.video.disconnected
}
// Removing an override restores the default. A cut must suppress it too.
export function disconnect(g,to){
 if(!source(g,to))return
 g.video??={version:1,nodes:[],links:[]}
 g.video.links=g.video.links.filter(l=>l.to!==to)
 ;(g.video.disconnected??=[]).push(to)
}
export function wire(g,to,from){
 if(!canLink(g,from,to))throw Error('循環するため接続できません')
 if(!from&&!g.video)return
 g.video??={version:1,nodes:[],links:[]}
 clearDisconnections(g,port=>port===to)
 g.video.links=g.video.links.filter(l=>l.to!==to)
 if(from)g.video.links.push({from,to})
}
// Reset the receiving slot, preserving nodes that may also feed other branches.
export function restoreTargets(g,to){
 const defaults=autoRoutes(g),found=new Set(),pending=new Set([to])
 for(const port of pending){
  if(defaults.has(port)){found.add(port);continue}
  const id=rootOf(port)
  if(!id.startsWith('node:'))continue
  for(const edge of g.video?.links??[])if(rootOf(edge.from)===id)pending.add(edge.to)
 }
 return [...found]
}
export function insertOnWire(g,id,to){
 const from=source(g,to),previous=source(g,id+'.in')
 if(!from||rootOf(from)===id||rootOf(to)===id)throw Error('この配線には挿入できません')
 if(previous&&previous!==from)throw Error('挿入するノードの入力を先に解除してください')
 wire(g,id+'.in',from)
 wire(g,to,id+'.out')
}
export function uniqueName(g,base){
 const used=new Set((g.video?.nodes??[]).map(n=>n.name))
 let name=base
 for(let i=2;used.has(name);i++)name=base+' '+i
 return name
}
export const moduleOrigin=(g,id)=>id.startsWith('layer:')?source(g,id+'.in'):id+'.out'
export function moduleConnections(g,id){
 return {upstream:source(g,id+'.in'),outs:g.video?.links.filter(l=>rootOf(l.from)===id)??[]}
}
export function moduleSettings(g,spec,{copy,settings}={}){
 const config=settingsFor(spec,g,{})
 if(spec.input.includes('deck'))config.deck=''
 if(isMix({addon:spec.id}))config.slots=[slot(0),slot(1)]
 if(spec.id==='video.mix'&&usesLocalInputs(g.video))
  for(const s of config.slots)s.blend=g.options?.['matrix.six']?.blend??'source-over'
 if(spec.id==='video.blend')config.amount=50
 Object.assign(config,structuredClone(copy?.settings),settings)
 return spec.id==='video.fx'?fxSettings(config,!!copy):config
}
export function duplicateModule(g,spec,id){
 const copy=moduleAt(g,id)
 if(!copy)throw Error('参照先の映像処理がありません')
 // Preserve explicit inputs. Automatic routes stay automatic.
 const sources=Object.fromEntries((g.video?.links??[]).filter(l=>rootOf(l.to)===id)
  .map(l=>[l.to.slice(id.length+1),l.from]))
 return createModule(g,spec,{copy,sources,name:copy.name})
}
export function createModule(g,spec,{sources={},settings={},targets=[],name,position,copy}={}){
 const uuid=crypto.randomUUID(),layer=spec.kind==='layer'
 const id=(layer?'layer:':'node:')+uuid
 if(!spec.multiple&&(layer?g.layers:g.video?.nodes??[]).some(n=>n.addon===spec.id))
  throw Error('複数追加できません　'+spec.title)
 const n={id:uuid,addon:spec.id,settings:moduleSettings(g,spec,{copy,settings})}
 if(layer&&spec.layerInput)n.layerInput=spec.layerInput
 if(layer)g.layers.push(n)
 else{
  g.video??={version:1,nodes:[],links:[]}
  n.name=uniqueName(g,name||spec.title)
  n.resolution=copy?.resolution??'full'
  g.video.nodes.push(n)
  if(usesMixNodes(g.video)&&isMix(n)){
   g.video.autoMix??=uuid
   if(n.addon==='video.blend')g.video.primary??=uuid
  }
 }
 if(position)(g.nodeView.positions??={})[id]=position
 for(const [key,from] of Object.entries(sources))if(from)wire(g,id+'.'+key,from)
 for(const to of targets){
  if(!sources.in||source(g,to)!==sources.in)throw Error('挿入先の接続が変更されました')
  wire(g,to,id+'.out')
 }
 return id
}
export function removeModule(g,id,bypass=false){
 const n=moduleAt(g,id)
 if(!n)throw Error('削除できないノードです')
 const {upstream,outs}=moduleConnections(g,id)
 const from=bypass&&upstream
 if(g.video){
  clearDisconnections(g,to=>rootOf(to)===id||to==='program.'+id)
  if(n.id===g.video.autoMix)delete g.video.autoMix
  if(n.id===g.video.primary)delete g.video.primary
  if(!from&&usesMixNodes(g.video))for(const {to} of outs)disconnect(g,to)
  g.video.nodes=g.video.nodes.filter(a=>a!==n)
  g.video.links=g.video.links.filter(l=>rootOf(l.to)!==id&&rootOf(l.from)!==id&&l.to!=='program.'+id)
  if(from)for(const {to} of outs)if(autoRoutes(g).get(to)!==from)wire(g,to,from)
 }
 g.layers=g.layers.filter(a=>a!==n)
 if(g.nodeView?.positions)delete g.nodeView.positions[id]
}
export function appendDeck(g){
 const channels=channelsOf(g),deck=nextDeck(g,channels,nameAt)
 if(usesMixNodes(g.video))assignDeck(g.video,deck,g.decks.length+1)
 g.decks.push(deck)
 channels.push(newChannel(g,deck))
 g.channels=channels
 return deck
}
export function validateComposition(g,catalog){
 const names=labels(g,catalog),used=new Set()
 for(const [id,label] of names){
  const n=moduleAt(g,id)
  if(!n)continue
  const spec=catalog.find(a=>a.id===n.addon)
  try{
   if(!spec||spec.unavailable||g.disabled.includes(n.addon))throw Error('利用できない処理です')
   if(spec.kind==='video'){
    if(!n.name?.trim()||used.has(n.name))throw Error('出力名を確認してください')
    used.add(n.name)
   }
   if(usesMixNodes(g.video)&&isMix(n))continue
   for(const key of inputs(g,catalog,id)){
    const to=id+'.'+key
    if(!source(g,to)&&!g.video?.disconnected?.includes(to))throw Error((key==='over'?'重ねる映像':'入力映像')+'が未接続です')
   }
   if(n.addon==='video.fx')fxSettings(n.settings,true)
   else parseOptions(spec,n.settings??{},g.decks)
   if(spec.kind==='layer'&&['width','height'].some(k=>n.settings[k]<=0))throw Error('サイズを確認してください')
  }catch(e){throw Error(label+'　'+e.message)}
 }
 if(g.video)compileVideo(g,catalog)
}
const extract=g=>structuredClone({layers:g.layers,video:g.video,decks:g.decks,channels:g.channels,nodeView:g.nodeView??{positions:{}}})
// Only merge authored fields. Mixer, transport and live grid updates can arrive during editing.
export function composition(read,catalog){
 let base,work,revision=0
 const past=[],future=[]
 const current=()=>work??extract(read())
 const graph=()=>({...read(),...current()})
 function changed(key){return !!work&&!equal(base[key],work[key])}
 // A panel and the processing it creates form one step. The revision is
 // monotonic for in-flight saves, independent of the undo cursor.
 function remember(layout){
  past.push({work,layout,snapshot:layout?.capture()})
  if(past.length>40)past.shift()
  future.length=0;revision++
 }
 function edit(fn,layout){
  const before=current(),next={...read(),...structuredClone(before)}
  const result=fn(next)
  const after=extract(next)
  if(equal(before,after)){
   if(layout)remember(layout)
   return result
  }
  remember(layout)
  if(!work)base=before
  work=after
  return result
 }
 function move(a,b){
  if(!a.length)return
  const entry=a.at(-1),{layout}=entry
  b.push({work,layout,snapshot:layout?.capture()})
  a.pop();work=entry.work;revision++
  layout?.restore(entry.snapshot)
 }
 function merge(latest,mix){
  if(!work)return {...latest}
  let next={...latest}
  const keys=['layers','video','channels','decks']
  for(const k of keys)if(!equal(base[k],latest[k]))
   throw Error('編集中に映像構成が変更されました。下書きを破棄して開き直してください')
  if(changed('channels'))next=routeGraph(next,work.channels,latest.inputs,undefined,routingInfo(latest).fade?mix:undefined)
  for(const k of ['layers','video','nodeView'])if(changed(k))next[k]=structuredClone(work[k])
  if(changed('video')||changed('layers'))validateComposition(next,catalog)
  return next
 }
 return {graph,edit,merge,recordLayout:remember,undo:()=>move(past,future),redo:()=>move(future,past),
  rebindLayout(layout){
   for(const entry of [...past,...future])if(entry.layout)entry.layout=layout
  },
  get canUndoLayout(){return !!past.at(-1)?.layout},
  get revision(){return revision},get canUndo(){return !!past.length},get canRedo(){return !!future.length},
  get processing(){return changed('layers')||changed('video')||changed('channels')},
  get dirty(){return this.processing||changed('nodeView')},
  reset(){work=base=null;past.length=future.length=0;revision++}}
}
