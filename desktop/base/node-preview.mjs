import {usesMixNodes} from '../sdk/compatibility.mjs'
import {isMix} from './mix-nodes.mjs'
import {connectionIndex,rootOf} from './composition.mjs'

// An incomplete branch must not prevent unrelated, connected previews.
export function previewPlan(g,catalog,index=connectionIndex(g,catalog)){
 const good=new Set([...g.decks.map(d=>'deck:'+d),'mix','program'])
 if(usesMixNodes(g.video))for(const n of g.video.nodes)if(isMix(n))good.add('node:'+n.id)
 const cuts=new Set(g.video?.disconnected)
 const waiting=new Set([...index.names.keys()].filter(id=>!good.has(id)))
 for(let count=-1;count!==waiting.size;){
  count=waiting.size
  for(const id of waiting)if(index.inputs(id).every(k=>{
   const to=id+'.'+k
   return cuts.has(to)||good.has(rootOf(index.source(to)??''))
  })){
   good.add(id);waiting.delete(id)
  }
 }
 const nodes=(g.video?.nodes??[]).filter(n=>good.has('node:'+n.id))
 const layers=g.layers.filter(l=>good.has('layer:'+l.id))
 const valid=to=>good.has(rootOf(to))&&(!to.startsWith('program.layer:')||good.has(to.slice(8)))
 const links=[]
 for(const link of g.video?.links??[]){
  if(!valid(link.to))continue
  if(good.has(rootOf(link.from)))links.push(link)
  // Omitting an unfinished override alone would silently restore its default deck.
  else if(index.defaults.has(link.to))cuts.add(link.to)
 }
 const disconnected=[...cuts].filter(valid)
 return {decks:g.decks,channels:g.channels,layers,video:{...g.video,version:1,nodes,links,disconnected}}
}

export function nodePreview(sdk,view,$,state,notice){
 let previews={},keys={},faders={},lastPreview=0,previewError='',previewKey,generation=0
 function sync(g,cards,index){
  ;({previews,keys,faders}=cards)
  const plan=previewPlan(g,sdk.catalog,index),key=JSON.stringify(plan)
  if(key===previewKey)return
  previewKey=key;previewError=''
  const token=++generation
  for(const c of Object.values(previews))c.getContext('2d').clearRect(0,0,c.width,c.height)
  sdk.command('previewGraph',plan).catch(e=>{
   if(token===generation){previewError=e.message;state()}
  })
 }
 function stop(){
  generation++;previewKey=null;previews={};keys={};faders={}
  sdk.command('previewGraph',null).catch(e=>notice(e.message))
 }
 return {sync,stop,get error(){return previewError},
  get canvases(){return previews},
  targets(request){
   if(!request)return {program:$('Program')}
   $('Live').textContent=sdk.state.fx.black?'暗転中':'適用済みの映像'
   for(const [id,{hint,route}] of Object.entries(keys)){
    const d=sdk.state.deck[id]
    const text=(d?.id?d.onAir?'ON AIR':'待機':'未ロード')+' · '+route
    if(hint.textContent!==text)hint.textContent=text
   }
   for(const [id,{hint,amount}] of Object.entries(faders)){
    const live=sdk.state.graph.video.nodes.find(n=>'node:'+n.id===id)
    const b=Math.round(live?.settings?.amount===amount?sdk.state.moduleValues?.[id]??amount:amount)
    const text='A '+(100-b)+'%  /  B '+b+'%'
    if(hint.textContent!==text)hint.textContent=text
   }
   const views={program:$('Program')},now=performance.now()
   if(now-lastPreview>=90&&!previewError){
    lastPreview=now
    for(const [key,c] of Object.entries(previews)){
     const b=c.getBoundingClientRect()
     if(b.right>0&&b.left<view.clientWidth&&b.bottom>0&&b.top<innerHeight)views[key]=c
    }
   }
   return views
  },
 }
}
