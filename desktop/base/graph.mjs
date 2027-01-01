import {legacyDefaults} from '../sdk/compatibility.mjs'
import {newChannel} from './channel-model.mjs'
import {checkChannels,routeGraph,nextDeck,retainedMappings,hasRemovedInput} from './routing.mjs'
import {fields} from './options.mjs'
import {withFxNodes} from './fx.mjs'
import {compileVideo,migrateMixInputs} from './video-graph.mjs'
import {validateMapping} from './midi-map.mjs'
// Serializable workspace topology. The base does not allocate decoders until load.
export function nameAt(n){
 let name=''
 for(n++;n;n=Math.floor((n-1)/26))name=String.fromCharCode(97+(n-1)%26)+name
 return name
}
export function defaults(){
 return withFxNodes({version:1,...legacyDefaults,decks:['a','b'],inputs:['a','b'],disabled:[],layers:[],options:{}})
}
// Opening a saved workspace upgrades FX before resolving mixer inputs.
// Only initial startup may retain a damaged extension or fall back to defaults.
export function readWorkspaceGraph(saved,catalog,{recover=false,warn=()=>{}}={}){
 let graph
 try{
  graph=validate(withFxNodes(saved),catalog,{recover})
  return migrateMixInputs(graph,catalog)
 }catch(error){
  if(!recover)throw error
  warn(graph?error.message:'標準構成で開きました　'+error.message)
  return graph??defaults()
 }
}
export function validate(graph,catalog,{recover=false}={}){
 const {version,ui,decks,inputs,disabled,layers}=graph
 const ids=new Set(decks)
 if(version!==1||!Array.isArray(decks)||ids.size!==decks.length||
   decks.some(d=>typeof d!=='string'||!/^[a-z]+$/.test(d)||d in Object.prototype||d==='program'||d==='output'))
  throw Error('デッキIDが不正または重複しています')
 const mixer=catalog.find(m=>m.kind==='mixer'&&m.id===graph.mixer)
 if(!mixer||!Array.isArray(inputs)||inputs.length<(graph.channels?1:mixer.minInputs??mixer.input.length)||inputs.length>mixer.input.length||new Set(inputs).size!==inputs.length||inputs.some(d=>!ids.has(d)))
  throw Error('ミキサーの入力数と接続先を確認してください')
 if(graph.channels)checkChannels(graph,mixer)
 else if(catalog.some(m=>m.id===ui&&['standard','overview'].includes(m.workspace))&&inputs.length!==2)throw Error('この画面は2入力のミキサーに対応しています')
 if(!catalog.some(m=>m.kind==='ui'&&m.id===ui)&&!(graph.channels&&graph.layouts?.[ui]&&catalog.some(m=>m.kind==='ui'&&m.workspace)))throw Error('操作画面が見つかりません')
 if(!Array.isArray(disabled)||disabled.some(id=>!catalog.some(m=>m.id===id&&m.optional)))
  throw Error('必須モジュールは解除できません')
 if(disabled.includes(ui)||disabled.includes(graph.mixer))throw Error('使用中の画面とミキサーは解除できません')
 const used=new Set(),instances=new Set()
 if(!Array.isArray(layers))throw Error('レイヤー構成が不正です')
 for(const node of layers){
  const spec=catalog.find(m=>m.id===node.addon&&m.kind==='layer')
  if(!spec||!node.id||typeof node.id!=='string'||used.has(node.id)||!node.settings||typeof node.settings!=='object'||Array.isArray(node.settings))
   throw Error('レイヤーの定義を確認してください')
  if(!spec.multiple&&instances.has(spec.id))throw Error('複数配置できないアドオンです')
  instances.add(spec.id)
  if(spec.input.includes('deck')&&!ids.has(node.settings.deck))throw Error('レイヤーのデッキがありません')
  used.add(node.id)
 }
 for(const m of catalog){
  if(m.kind==='dock'||disabled.includes(m.id)||m.kind==='ui'&&m.id!==ui||m.kind==='mixer'&&m.id!==graph.mixer||
    m.kind==='layer'&&!instances.has(m.id))continue
  if(m.requires.some(dep=>disabled.includes(dep)))throw Error(m.title+' の依存先が無効です')
 }
 if(!recover)validateExtensions(graph,catalog)
 return graph
}
export function validateExtensions(graph,catalog){
 const issues=extensionIssues(graph,catalog)
 if(issues.length)throw Error(issues.map(i=>i.message).join('　'))
}
export function extensionIssues(graph,catalog){
 const issues=[]
 try{
  if(graph.video!==undefined||graph.layers.some(l=>l.addon==='route')){
   compileVideo(graph,catalog)
   for(const l of graph.layers)if(l.addon==='route'){
    const {x,y,width,height,opacity,fit='contain'}=l.settings
    if(![x,y,width,height,opacity].every(Number.isFinite)||width<1||height<1||opacity<0||opacity>100||!['contain','stretch'].includes(fit))
     throw Error('映像レイヤーの寸法・不透明度・表示方法を確認してください')
   }
  }
 }catch(e){issues.push({key:'video',message:e.message})}
 if(graph.tempo!==undefined){
  const bpm=graph.tempo?.bpm
  if(!Number.isFinite(bpm)||bpm<20||bpm>300)issues.push({key:'tempo',message:'初期BPMは20〜300で指定してください'})
 }
 try{validateMappings(graph)}catch(e){issues.push({key:'mappings',message:e.message})}
 return issues
}
export function recoverExtensions(graph,issues){
 const next=structuredClone(graph),backup={}
 for(const {key} of issues){
  backup[key]=next[key];delete next[key]
  if(key==='video'){
   backup.layers=next.layers.filter(l=>l.addon==='route')
   next.layers=next.layers.filter(l=>l.addon!=='route')
  }
 }
 next.extensionBackups=[...next.extensionBackups??[],backup]
 return next
}
export function validateMappings(graph){
 if(graph.mappings!==undefined&&!Array.isArray(graph.mappings))throw Error('MIDI割り当ての形式が不正です')
 for(const m of graph.mappings??[]){
  validateMapping(m)
  const deck=/^\/vj\/(?:cmd|set)\/deck\/([^/]+)\//.exec(m.path)?.[1]
  if(deck&&!graph.decks.includes(deck))throw Error('MIDIの接続先がありません　'+deck)
 }
}
export function resize(graph,n){
 if(graph.channels){
  if(!Number.isSafeInteger(n)||n<1)throw Error('デッキ数を確認してください')
  const keep=new Set(graph.decks.slice(0,n))
  const channels=graph.channels.filter(c=>keep.has(c.deck))
  while(channels.length<n)channels.push(newChannel(graph,nextDeck(graph,channels,nameAt)))
  return routeGraph(graph,channels,graph.inputs)
 }
 if(!Number.isSafeInteger(n)||n<graph.inputs.length)throw Error('ミキサーの入力数より少なくできません')
 const decks=graph.decks.slice(0,n)
 const taken=new Set(decks)
 for(let i=0;decks.length<n;i++){
  const id=nameAt(i)
  if(!taken.has(id)&&!(id in Object.prototype)&&id!=='program'&&id!=='output')decks.push(id)
 }
 if(graph.inputs.some(id=>!decks.includes(id))||hasRemovedInput(graph,decks))
  throw Error('先に削除するデッキをミキサー・映像の配線・レイヤーから外してください')
 return {...graph,...retainedMappings(graph,decks),decks}
}
export function deckState(){
 return {id:0,pos:0,playing:false,loop:true,rate:1,range:10,lock:false,serial:0,region:null}
}
export function transitionValue(from,to,elapsed,duration){
 return duration>0?from+(to-from)*Math.min(1,Math.max(0,elapsed/duration)):to
}
export function checkCatalog(list){
 const ids=new Set(),services=new Set()
 for(const m of list){
  if(m.service&&services.has(m.service))throw Error('サービスが重複しています '+m.service)
  if(m.service)services.add(m.service)
  if(!/^[a-z][a-z0-9.-]*$/.test(m.id)||ids.has(m.id)||m.api!==1||
     !['ui','panel','dock','mixer','effect','layer','overlay','output','video'].includes(m.kind)||
     ![m.input,m.output,m.commands,m.requires].every(Array.isArray)||
     !m.settings||typeof m.multiple!=='boolean'||!m.title||!/^\.\/[a-z0-9/-]+\.mjs$/.test(m.entry))
   throw Error('アドオン定義が不正です '+m.id)
  fields(m)
  if(m.kind==='video'&&(m.output.length!==1||m.output[0]!=='out'||new Set(m.input).size!==m.input.length||
    m.input.some(k=>typeof k!=='string'||!/^[a-z][a-z0-9_-]*$/.test(k)||k==='out')))
   throw Error('映像ポートの定義が不正です　'+m.id)
  ids.add(m.id)
 }
 for(const m of list)for(const dep of m.requires)if(!ids.has(dep))throw Error('依存先がありません '+dep)
 return list
}
