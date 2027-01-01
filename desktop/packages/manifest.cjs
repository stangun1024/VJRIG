const {capabilities}=require('./contract.mjs')
const semver=require('semver')
const {fingerprint}=require('./archive.cjs')
const validId=id=>typeof id==='string'&&/^[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)*$/.test(id)&&id.length<=80&&!(id in Object.prototype)
const validTitle=s=>typeof s==='string'&&s.trim()&&s.length<=100
const record=o=>o&&typeof o==='object'&&!Array.isArray(o)
function identity(m){
 if(!m||!validId(m.id)||!validTitle(m.title)||typeof m.version!=='string'||semver.valid(m.version)!==m.version)
  throw Error('ID・表示名・バージョン（例 1.0.0）を確認してください')
 return {id:m.id,title:m.title,version:m.version}
}
function parse(files,base,checkCatalog){
 const raw=files.get('addon.json')
 if(!raw||raw.length>128*1024)throw Error('ルートに addon.json（128 KiB以下）が必要です')
 const m=JSON.parse(raw.toString('utf8').replace(/^\uFEFF/,''))
 const meta=identity(m)
 if(m.api!==1)throw Error('未対応のAPIです　'+m.api)
 const dependencies=m.dependencies??{}
 if(!record(dependencies)||Object.entries(dependencies).some(([id,v])=>!validId(id)||typeof v!=='string'||!v||!semver.validRange(v)))
  throw Error('依存関係のIDまたはバージョン範囲が不正です')
 const list=m.addons??[m]
 if(!Array.isArray(list)||!list.length||list.length>64)throw Error('アドオン定義は1〜64件です')
 const specs=list.map(s=>{
  const {id,title,kind,entry}=s
  const original=base.find(d=>d.id===id)
  if(s.replaces!==undefined&&s.replaces!==true||s.replaces&&(!original||original.kind!==kind))
   throw Error('差し替え先のIDと種類を確認してください　'+id)
  if(!validId(id)||!validTitle(title)||!s.replaces&&!(id===m.id||id.startsWith(m.id+'.')))throw Error('項目のID・表示名を確認してください　'+id)
  if(!['ui','mixer','dock','panel','video','layer','effect','overlay','output'].includes(kind))throw Error('未対応の種類です　'+kind)
  if(typeof entry!=='string'||!/^\.\/[a-z0-9/-]+\.mjs$/.test(entry)||!files.has(entry.slice(2)))throw Error('読み込み先がありません　'+entry)
  const input=s.input??(kind==='video'?['in']:[]),output=s.output??(kind==='video'?['out']:[])
  const settings=s.settings??{},requires=s.requires??[],commands=s.commands??[]
  if(!record(settings)||Object.keys(settings).some(k=>!validId(k.toLowerCase()))||
    [input,output,requires,commands].some(a=>!Array.isArray(a)||a.some(k=>typeof k!=='string'||!k))||
    s.views!=null&&(!Array.isArray(s.views)||s.views.some(v=>!validId(v))))throw Error('入出力・設定の形式が不正です　'+id)
  if(!['ui','dock','panel'].includes(kind)&&requires.some(id=>base.some(d=>d.id===id&&d.optional)))
   throw Error('任意機能への依存はパネルのみ指定できます　'+id)
  if(s.replaces){
   // A replacement implements the existing slot, including its command namespace.
   for(const [key,value] of Object.entries({input,output,commands,requires,managed:s.managed,clips:s.clips,liveInput:s.liveInput,
     layerInput:s.layerInput,preview:s.preview,mixThrough:s.mixThrough,views:s.views,optional:s.optional??false,multiple:s.multiple??false,
     service:s.service,minInputs:s.minInputs,channelMixer:s.channelMixer,providers:s.providers,workspace:s.workspace})){
    if(JSON.stringify(original[key])!==JSON.stringify(value))throw Error('標準の '+key+' と一致しません　'+id)
   }
  }else if(!['ui','dock','panel'].includes(kind)&&commands.some(cmd=>base.some(d=>d.commands.includes(cmd))))throw Error('標準コマンドと同名です　'+id)
  if(s.behavior!=null&&!['create','connect','shared','reference','local'].includes(s.behavior))throw Error('追加時の種類が不正です　'+id)
  return {id,title,kind,entry,api:1,...(s.replaces?{replaces:true}:{}),settings,input,output,requires,commands,...(s.behavior?{behavior:s.behavior}:{}),
   multiple:s.multiple??(s.replaces?false:['dock','layer','video'].includes(kind)),optional:false,...capabilities({...s,input}),
   ...(typeof s.description==='string'?{description:s.description}:{}),
   ...(s.views?{views:s.views}:{}),packageId:m.id}
 })
 if(base.some(s=>s.id===m.id))throw Error('登録済みのIDです　'+m.id)
 const replaced=new Set(specs.filter(s=>s.replaces).map(s=>s.id))
 checkCatalog([...base.filter(s=>!replaced.has(s.id)),...specs])
 return {...meta,dependencies,specs,files,digest:fingerprint(files)}
}
// Resolve a complete set before exposing a renderer entry point. Invalid groups
// do not suppress independent packages; dependencies must be active first.
function resolvePackages(items){
 const byId=new Map(items.map(p=>[p.id,p])),owners=new Map(),ready=[],state=new Map()
 for(const p of items)for(const s of p.specs??[]){
  if(s.replaces&&!p.enabled)continue
  const other=owners.get(s.id)
  if(other){other.error=p.error='アドオンIDが重複しています　'+s.id}
  else owners.set(s.id,p)
 }
 function visit(p){
  if(!p||!p.enabled||p.error)return false
  if(state.get(p)==='ready')return true
  if(state.get(p)==='checking'){p.error='循環依存　'+p.id;return false}
  state.set(p,'checking')
  for(const [id,range] of Object.entries(p.dependencies)){
   const dep=byId.get(id)
   if(!visit(dep)||!semver.satisfies(dep.version,range)){
    p.error??='依存先を確認してください　'+id+' '+range
    return false
   }
  }
  state.set(p,'ready')
  ready.push(p)
  return true
 }
 for(const p of items)visit(p)
 return ready
}
module.exports={parse,resolvePackages,identity,validId}
