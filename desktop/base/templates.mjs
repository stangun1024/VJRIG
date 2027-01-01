import {seedMix} from './mix-nodes.mjs'
import {modelFor} from './channel-model.mjs'
import {routeGraph} from './routing.mjs'
import {defaults,validate,resize} from './graph.mjs'
import {settingsFor} from './options.mjs'
import {normalize} from './layout-tree.mjs'

import {overview} from './layout-tools.mjs'
export {overview}
export function workspaceTemplates(catalog){
 const entries=[]
 for(const spec of catalog){
  if(spec.kind!=='ui'||!spec.templates)continue
  const {id,templates:t}=spec
  entries.push([id,t.title??spec.title,id,t.defaults,t])
  for(const variant of t.variants??[])entries.push([variant.id,variant.title,id,variant.build,{...t,...variant,startup:false}])
 }
 return entries.sort((a,b)=>Number(!!a[4].last)-Number(!!b[4].last))
}
export function newGraph(catalog,key){
 const list=workspaceTemplates(catalog)
 const entry=key==null?list.find(e=>e[4].startup)??list[0]:list.find(([id])=>id===key)
 if(!entry)throw Error('テンプレートがありません')
 const [,title,ui,build,{setup={},pageName=title}]=entry
 let graph={...defaults(),ui}
 const mixer=catalog.find(m=>m.kind==='mixer'&&m.id===(setup.mixer??graph.mixer))
 if(!mixer?.channelMixer)throw Error('テンプレートのミキサーが見つかりません')
 const model=modelFor(graph,mixer),count=setup.decks??graph.decks.length
 if(!Number.isSafeInteger(count)||count<1)throw Error('テンプレートのデッキ数が不正です')
 graph.inputs=graph.inputs.slice(0,count)
 graph=resize(graph,count)
 const channels=graph.decks.map((deck,i)=>({deck,name:'',bus:setup.buses?.[i]??model.buses[i]??model.defaultBus}))
 graph=routeGraph(graph,channels,graph.decks,setup.mode,setup.mix,mixer)
 if(graph.mixer==='mixer')seedMix(graph,setup.mode==='stack')
 const specs=new Map(catalog.filter(x=>x.kind==='dock'&&(!x.views||x.views.includes(ui)||x.managed&&model.session)).map(x=>[x.id,x]))
 const settings=id=>settingsFor(catalog.find(x=>x.id===id),graph)
 const tree=normalize(build({state:{graph},settings}),specs)
 graph.layouts={[ui]:{version:2,tree,presets:[],pageName}}
 return validate(graph,catalog)
}
