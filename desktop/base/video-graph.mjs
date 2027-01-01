import {needsInputMigration,usesMixNodes} from '../sdk/compatibility.mjs'
import {available,layerReader,processorReader} from './video-render.mjs'
export {createSurfacePool} from './video-render.mjs'
import {mixRouting} from './mix-routing.mjs'
import {isMix,checkMix,mixKeys,localizeInputs} from './mix-nodes.mjs'
import {connected} from './channel-model.mjs'
import {components} from './components.mjs'

const video={type:'video',contract:'canvas-sdr'}
const outputs={out:video}
const inputs=keys=>Object.fromEntries(keys.map(k=>[k,video]))
const portName=/^[a-zA-Z0-9_-]+$/

export function videoPorts(graph){
 return [...graph.decks.map(id=>['deck:'+id+'.out','デッキ '+id.toUpperCase()]),
  ...(usesMixNodes(graph.video)?[]:[['mix.out','MIX']]),['program.out','PROGRAM'],
  ...(Array.isArray(graph.video?.nodes)?graph.video.nodes.filter(n=>n?.id).map(n=>['node:'+n.id+'.out',n.name||n.id]):[])]
}

// Only overrides are stored. Mixer inputs belong to deck IDs, not row indices.
export function autoRoutes(g){
 const defaults=new Map()
 if(usesMixNodes(g.video)){
  for(const n of g.video.nodes)if(isMix(n))for(const s of n.settings.slots){
   if(s.deck)defaults.set('node:'+n.id+'.'+s.key,'deck:'+s.deck+'.out')
  }
 }else{
  const decks=g.channels?.filter(c=>connected(g,c)).map(c=>c.deck)??g.inputs??g.decks
  for(const d of decks)defaults.set('mix.deck:'+d,'deck:'+d+'.out')
  defaults.set('program.mix','mix.out')
 }
 for(const l of g.layers){
  const id='layer:'+l.id
  if(l.layerInput==='deck'&&l.settings?.deck)defaults.set(id+'.in','deck:'+l.settings.deck+'.out')
  defaults.set('program.'+id,id+'.out')
 }
 return defaults
}
export function resolvedLinks(g,defaults){
 const routes=defaults?new Map(defaults):autoRoutes(g),manual=g.video?.links??[]
 for(const to of g.video?.disconnected??[])routes.delete(to)
 for(const {to} of manual)routes.delete(to)
 return [...manual,...Array.from(routes,([to,from])=>({to,from,auto:true}))]
}
export function layerPort(layer,catalog){
 const spec=catalog.find(s=>s.id===layer.addon)
 return spec?!!spec.layerInput:layer.addon==='route'||!!layer.layerInput
}
export function compileVideo(graph,catalog){
 const spec=graph.video
 if(spec?.version!==1||!Array.isArray(spec.nodes)||!Array.isArray(spec.links))throw Error('映像配線の形式が不正です')
 const nodes=graph.decks.map(deck=>({id:'deck:'+deck,deck,outputs}))
 for(const l of spec.links)if(typeof l?.from!=='string'||typeof l.to!=='string')throw Error('映像配線の端点が不正です')
 const cuts=spec.disconnected??[]
 if(!Array.isArray(cuts)||cuts.some(to=>typeof to!=='string')||new Set(cuts).size!==cuts.length||
  spec.links.some(l=>cuts.includes(l.to)))throw Error('映像配線の未接続指定が不正です')
 const links=resolvedLinks(graph)
 const ports=[...links.map(l=>l.to),...cuts]
 const keys=id=>ports.filter(to=>to.startsWith(id+'.')).map(to=>to.slice(id.length+1))
 const slots=keys('mix')
 if(slots.some(k=>!graph.decks.some(d=>k==='deck:'+d)))throw Error('MIX の接続先デッキがありません')
 if(!usesMixNodes(spec))nodes.push({id:'mix',inputs:inputs(slots),outputs})
 const dependencies=['mix']
 for(const layer of graph.layers){
  const id='layer:'+layer.id
  const connected=layerPort(layer,catalog)
  nodes.push({id,layer:layer.id,config:layer,inputs:inputs(connected?['in']:[]),outputs})
  dependencies.push(id)
 }
 const program=inputs(dependencies)
 if(usesMixNodes(spec))program.mix={...video,optional:true}
 nodes.push({id:'program',inputs:program,outputs})
 for(const n of spec.nodes){
  if(typeof n?.id!=='string'||!portName.test(n.id)||typeof n.addon!=='string')throw Error('映像ノードのIDが不正です')
  if(n.resolution!==undefined&&!['full','half','auto'].includes(n.resolution))throw Error('映像の解像度が不正です')
  const id='node:'+n.id
  const def=catalog.find(m=>m.kind==='video'&&m.id===n.addon)
  const mix=usesMixNodes(spec)&&isMix(n)
  if(mix)checkMix(n,graph)
  const keys=mix?mixKeys(n):def?.input??links.filter(l=>l.to.startsWith(id+'.')).map(l=>l.to.slice(id.length+1))
  const ports=inputs(keys)
  if(mix)for(const key of keys)ports[key]={...video,optional:true}
  nodes.push({id,inputs:ports,outputs,config:n,mix,missing:!def||graph.disabled.includes(n.addon)})
 }
 const byId=new Map(nodes.map(n=>[n.id,n]))
 // Only explicitly detached inputs may be empty in a saved graph.
 for(const to of cuts){
  const [id,key]=to.split('.'),ports=byId.get(id)?.inputs
  if(!ports||!Object.hasOwn(ports,key)||to!==id+'.'+key)throw Error('未接続の入力がありません　'+to)
  ports[key]={...video,optional:true}
 }
 const plan=components.compile({version:1,nodes,links})
 return {plan,nodes:byId}
}

export function migrateMixInputs(g,catalog){
 if(!needsInputMigration(g))return g
 const {plan,nodes}=compileVideo(g,catalog)
 const decks=new Map(),ports=new Map()
 for(const id of plan.order){
  const n=nodes.get(id),keys=Object.keys(n.inputs??{})
  if(n.deck)decks.set(id+'.out',n.deck)
  else if(n.mix){
   for(const key of keys)ports.set(id+'.'+key,decks.get(plan.sourceOf(id+'.'+key)))
  }else if(!n.layer&&keys.length===1)decks.set(id+'.out',decks.get(plan.sourceOf(id+'.'+keys[0])))
 }
 return localizeInputs(structuredClone(g),ports)
}

export function bindVideo(graph,catalog,env){
 const scope=components.lifecycle(undefined,e=>env.notice(e.message))
 try{
  const video=prepareVideo(graph,catalog,env,scope)
  scope.activate()
  return {...video,dispose:scope.dispose}
 }catch(e){scope.dispose();throw e}
}
function prepareVideo(graph,catalog,env,scope){
 const {plan,nodes}=compileVideo(graph,catalog)
 const routing=usesMixNodes(graph.video)?mixRouting(graph,plan,nodes,env):null
 const clock={id:0,now:0}
 const refs=new Map(),layers=new Map(),missing=[],stats=[]
 const manual=new Map(graph.video.links.map(l=>[l.to,l.from]))
 // A chain of standard FX still carries only the MIX background. A direct
 // deck, camera or blend routed to PROGRAM can have its own independent image.
 const mixOutputs=new Set(['mix.out',...graph.video.nodes.filter(isMix).map(n=>'node:'+n.id+'.out')])
 const detached={decks:[],read:()=>null}
 const input=to=>refs.get(plan.sourceOf(to))??detached
 function register(id,decks,read){
  let last=-1,image
  refs.set(id+'.out',{decks,read(){
   if(scope.phase==='disposed')return null
   if(last!==clock.id){
    last=clock.id;image=null
    const el=read()
    if(available(el))image=el
   }
   return image
  }})
 }
 for(const id of plan.order){
  const n=nodes.get(id)
  if(n.deck){register(id,[n.deck],()=>env.source(n.deck));continue}
  if(id==='mix'||id==='program'){register(id,id==='mix'?['mix.out']:[],()=>env.canvas(id));continue}
  const sources=Object.keys(n.inputs).map(key=>[key,input(id+'.'+key)])
  if(!n.mix&&sources.some(([,ref])=>ref===detached)){
   refs.set(id+'.out',detached)
   if(n.layer)layers.set(n.layer,{ready:()=>false,draw(){},onAir:()=>false,detached:true})
   continue
  }
  const decks=[...new Set(sources.flatMap(([,v])=>v.decks))]
  if(n.layer){
   register(id,decks,layerReader({id,n,source:sources[0]?.[1],decks,manual,layers,graph,env,scope,clock}))
   continue
  }
  if(catalog.find(s=>s.id===n.config.addon)?.mixThrough&&mixOutputs.has(plan.sourceOf(id+'.in')))mixOutputs.add(id+'.out')
  register(id,decks,processorReader({id,n,sources,catalog,mix:routing?.mixes.get(id),env,scope,clock,missing,stats}))
 }
 const manualMix=[...manual.keys(),...graph.video.disconnected??[]].some(to=>to.startsWith('mix.'))
 const mixInput=d=>nodes.get('mix')?.inputs['deck:'+d]?input('mix.deck:'+d):undefined
 const programLayers=graph.layers.map(l=>[l,input('program.layer:'+l.id)])
 const slotsByDeck=new Map()
 for(const slot of graph.decks)for(const deck of mixInput(slot)?.decks??[]){
  if(!slotsByDeck.has(deck))slotsByDeck.set(deck,[])
  slotsByDeck.get(deck).push(slot)
 }
 return {routing,layers,missing,stats,manual,manualMix,programFromMix:mixOutputs.has(plan.sourceOf('program.mix')),
  programInput:key=>input('program.'+key).read(),
  mixSource:d=>mixInput(d)?.read(),
  onAir(d,active){
   if(routing)return routing.onAir(d)
   const viaMix=()=>slotsByDeck.get(d)?.some(active)
   const carries=ref=>ref.decks.includes(d)||ref.decks.includes('mix.out')&&viaMix()
   if(carries(input('program.mix')))return true
   return programLayers.some(([l,ref])=>!graph.disabled.includes(l.addon)&&
    (manual.has('program.layer:'+l.id)||(env.moduleValues?.get('layer:'+l.id)??l.settings?.opacity??100)>0)&&carries(ref))
  },
  begin(frame,time){routing?.invalidate();clock.id=frame;clock.now=time},
  check(previous,live=false){
   if(live&&manual.has('program.mix')&&input('program.mix')!==detached&&!input('program.mix').read())
    throw Error('PROGRAM の変更先に映像がありません。元の配線を維持します')
   for(const d of graph.decks){
    const to='mix.deck:'+d
    if(!mixInput(d)||mixInput(d)===detached||!manual.has(to)&&!previous?.manual.has(to))continue
    if(!mixInput(d)?.read()&&(previous?previous.mixSource(d):env.source(d)))
     throw Error('MIX の変更先に映像がありません。元の配線を維持します　'+d.toUpperCase())
   }
   for(const l of graph.layers){
    if(!layers.has(l.id)||layers.get(l.id).detached||!(l.settings.opacity>0))continue
    if(!layers.get(l.id).ready()&&previous?.layers.get(l.id)?.ready())
     throw Error('変更先の映像を描画できません。元の配線を維持します　'+l.id)
   }
   const fault=stats.find(s=>s.error)
   if(fault)throw Error(fault.name+' の描画に失敗しました　'+fault.error)
  },
  read(path){return refs.get(path)?.read()??null}}
}
