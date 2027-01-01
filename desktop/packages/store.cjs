const fs=require('node:fs/promises'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const semver=require('semver')
const {parse,resolvePackages,validId}=require('./manifest.cjs')
const {folder,pack,unpack,readBounded,hash}=require('./archive.cjs')
const {feed,getZip}=require('./feed.cjs')

const replacements=p=>p.specs?.filter(s=>s.replaces).map(s=>s.id).sort()??[]
const meta=p=>({replaces:replacements(p),id:p.id,title:p.title,version:p.version,dependencies:p.dependencies,
 kinds:[...new Set(p.specs?.map(s=>s.kind)??[])],digest:p.digest})
const dockOnly=p=>p.specs.every(s=>s.kind==='dock'&&!s.replaces&&!s.providers&&!s.optional)
const equal=(a,b)=>a?.digest===b?.digest
async function createStore(dir,base,checkCatalog,request,starter){
 const inbox=path.join(dir,'addons'),storage=path.join(dir,'addon-store')
 const registry=path.join(storage,'registry.json')
 await fs.mkdir(inbox,{recursive:true})
 await fs.mkdir(storage,{recursive:true})
 const parseFiles=files=>parse(files,base,checkCatalog)
 let records=[],items=[],running=new Map(),feedURL='',remote=[],loadError=''
 let candidates=new Map(),broken=[],retired=[],resources=new Map()
 const failures=new Map()
 function archive(name){
  if(!/^[a-f0-9-]{36}\.zip$/.test(name))throw Error('パッケージの保存先が不正です')
  return path.join(storage,name)
 }
 async function save(next,previous=retired,url=feedURL){
  if(loadError)throw Error(loadError)
  const tmp=path.join(storage,randomUUID()+'.tmp')
  await fs.writeFile(tmp,JSON.stringify({version:1,packages:next,retired:previous,feedURL:url},null,2),{flag:'wx'})
  await fs.rename(tmp,registry)
  records=next;retired=previous;feedURL=url
 }
 async function readFolder(root){
  if(!(await fs.lstat(root)).isDirectory())throw Error('実フォルダを選択してください')
  await readBounded(path.join(root,'addon.json'),128*1024)
  return parseFiles(await folder(root))
 }
 async function installed(r){
  try{
   const p=r.dev?await readFolder(r.dev):parseFiles(await unpack(await readBounded(archive(r.file))))
   if(p.id!==r.id||(!r.dev&&p.digest!==r.digest))throw Error('登録時のIDまたは内容と一致しません')
   if(JSON.stringify(replacements(p))!==JSON.stringify(r.replaces??[]))throw Error('差し替え対象が変わりました。開発フォルダを再登録してください')
   return {...p,enabled:r.enabled,dev:r.dev}
  }catch(e){return {...r,error:e.message,enabled:r.enabled}}
 }
 function resolve(list){
  const rows=list.map(p=>({...p,error:p.files?undefined:p.error}))
  return {rows,ready:new Map(resolvePackages(rows).map(p=>[p.id,p]))}
 }
 function apply(plan,boot=false){
  const {rows,ready}=plan
  items=rows
  // Keep both renderers on the same generation for all non-dock add-ons.
  const ids=new Set([...running.keys(),...ready.keys()])
  const changed=[...ids].filter(id=>!equal(running.get(id),ready.get(id)))
  if(!boot&&changed.some(id=>[running.get(id),ready.get(id)].some(p=>p&&!dockOnly(p))))return false
  running=ready
  resources=new Map([...running.values()].map(p=>[p.digest,p.files]))
  for(const id of changed)failures.delete(id)
  return !!changed.length
 }
 let missingRegistry=false,starterError=''
 try{
  const data=JSON.parse(await fs.readFile(registry,'utf8'))
  if(data.version!==1||!Array.isArray(data.packages)||data.packages.some(r=>!validId(r.id)||typeof r.enabled!=='boolean')||
    new Set(data.packages.map(r=>r.id)).size!==data.packages.length)throw Error('登録情報が不正です')
  records=data.packages;retired=Array.isArray(data.retired)?data.retired:[]
  feedURL=data.feedURL??''
 }catch(e){
  if(e.code==='ENOENT')missingRegistry=true
  else loadError='登録情報を読み込めません　'+e.message
 }
 for(const r of records)items.push(await installed(r))
 // An existing registry (even an empty one) represents the user's choices.
 if(missingRegistry&&starter){
  try{
   const bytes=await readBounded(starter.file)
   if(hash(bytes)!==starter.sha256)throw Error('同梱ZIPのSHA-256が一致しません')
   const p=parseFiles(await unpack(bytes))
   if(p.id!==starter.id||replacements(p).length)throw Error('同梱アドオンの定義が不正です')
   await install(p,()=>true)
  }catch(e){starterError=e.message}
 }
 apply(resolve(items),true)
 async function scan(){
  const next=new Map(),errors=[]
  for(const d of await fs.readdir(inbox,{withFileTypes:true})){
   if(!d.isDirectory()||d.name.startsWith('.'))continue
   const root=path.join(inbox,d.name)
   try{
    const p=await readFolder(root)
    if(items.some(row=>row.digest===p.digest))continue
    next.set(d.name,{...meta(p),name:d.name})
   }catch(e){errors.push({name:d.name,error:e.message})}
  }
  candidates=next;broken=errors
 }
 function list(){
  const rows=items.map(p=>({...meta(p),enabled:p.enabled,dev:p.dev,watch:!!records.find(r=>r.id===p.id)?.watch,
   error:p.error||failures.get(p.id),running:running.get(p.id)?.version,
   live:dockOnlySafe(p),pending:!equal(p.enabled&&!p.error?p:undefined,running.get(p.id))}))
  const pending=[...running.keys()].filter(id=>!items.some(p=>p.id===id))
  return {items:rows,pending,inbox,candidates:[...candidates.values()],broken,loadError,feedURL,
   remote:remote.map(p=>{
    const local=items.find(r=>r.id===p.id)
    return {...p,status:!local?'new':semver.gt(p.version,local.version)?'update':'current'}
   })}
 }
 function dockOnlySafe(p){return !!p.specs&&dockOnly(p)}
 function catalog(){
  const result=[]
  for(const p of running.values())for(const spec of p.specs)
   result.push({...spec,url:'vj-addon://'+p.digest+'/'+spec.entry.slice(2),packageVersion:p.version})
  // Old layer placements must survive a disabled, missing or removed package.
  const known=new Set([...base,...result].map(s=>s.id))
  for(const id of retired)if(validId(id)&&!known.has(id)){
   known.add(id)
   result.push({id,title:id+'（未接続）',api:1,entry:'./unavailable.mjs',unavailable:true,kind:'layer',
    multiple:true,optional:false,settings:{},input:[],output:[],commands:[],requires:[]})
  }
  return result
 }
 function ensureCompatible(plan,id){
  for(const row of plan.rows){
   const old=items.find(p=>p.id===row.id)
   if(row.enabled&&row.error&&old?.enabled&&!old.error&&old.files)throw Error('有効なパッケージに影響します　'+row.id+' / '+row.error)
  }
  const issue=plan.rows.find(p=>p.id===id)?.error
  if(issue)throw Error(issue)
 }
 async function candidate(source,value){
  let p
  if(source==='zip')p=parseFiles(await unpack(await readBounded(value)))
  else if(source==='remote'){
   const entry=remote.find(x=>x.id===value)
   if(!entry)throw Error('カタログを更新してください')
   p=parseFiles(await unpack(await getZip(entry,request)))
   if(p.id!==entry.id||p.version!==entry.version||p.title!==entry.title)throw Error('配布情報とZIPの内容が一致しません')
  }else if(source==='inbox'){
   const item=candidates.get(value)
   if(!item)throw Error('フォルダを再検出してください')
   p=await readFolder(path.join(inbox,item.name))
   if(p.digest!==item.digest)throw Error('フォルダの内容が変わりました。再検出してください')
  }else if(source==='dev')p={...await readFolder(value),dev:value}
  else throw Error('導入元が不正です')
  return p
 }
 async function install(p,confirm){
  const current=records.find(r=>r.id===p.id)
  if(p.specs.some(s=>s.kind!=='layer'&&retired.includes(s.id)))throw Error('登録済みのレイヤーIDは他の種類に変更できません')
  if(current&&semver.lt(p.version,current.version))throw Error('古い版です。現在のバージョン　'+current.version)
  const next={...p,enabled:current?.enabled??true}
  const plan=resolve([...items.filter(r=>r.id!==p.id),next])
  ensureCompatible(plan,p.id)
  if(!await confirm(meta(p),current))return false
  const r={id:p.id,replaces:replacements(p),version:p.version,title:p.title,digest:p.digest,enabled:next.enabled}
  if(p.dev)r.dev=p.dev
  else{
   r.file=randomUUID()+'.zip'
   await fs.writeFile(archive(r.file),await pack(p.files),{flag:'wx'})
  }
  const layers=new Set([...retired,...p.specs.filter(s=>s.kind==='layer').map(s=>s.id)])
  try{await save([...records.filter(x=>x.id!==p.id),r],[...layers])}
  catch(e){if(r.file)await fs.unlink(archive(r.file));throw e}
  const live=apply(plan)
  if(current?.file)await fs.unlink(archive(current.file)).catch(()=>{})
  return live
 }
 async function modify(id,action){
  const r=records.find(r=>r.id===id)
  if(!r)throw Error('登録が見つかりません')
  const remove=action==='remove'
  if(action==='watch'){
   if(!r.dev)throw Error('開発フォルダが必要です')
   await save(records.map(x=>x.id===id?{...x,watch:!x.watch}:x))
   return false
  }
  const next=records.filter(x=>x.id!==id||!remove).map(x=>x.id!==id?x:
   action==='toggle'?{...x,enabled:!x.enabled}:x)
  const rows=[]
  for(const row of next)rows.push(row.id===id?await installed(row):items.find(p=>p.id===row.id))
  const plan=resolve(rows)
  ensureCompatible(plan,remove||!next.find(x=>x.id===id)?.enabled?null:id)
  const found=plan.rows.find(p=>p.id===id)
  if(found?.dev&&found.files){
   const i=next.findIndex(r=>r.id===id)
   next[i]={...next[i],title:found.title,version:found.version,digest:found.digest}
  }
  const layers=new Set([...retired,...(found?.specs??[]).filter(s=>s.kind==='layer').map(s=>s.id)])
  await save(next,[...layers])
  failures.delete(id)
  const live=apply(plan)
  if(remove&&r.file)await fs.unlink(archive(r.file)).catch(()=>{})
  return live
 }
 async function check(url){
  const result=await feed(url,request)
  await save(records,retired,url)
  remote=result
 }
 async function exportZip(id){
  const p=items.find(p=>p.id===id)
  if(!p?.files)throw Error('書き出すファイルがありません')
  const bytes=await pack(p.files)
  return {bytes,sha256:hash(bytes),name:p.id+'-'+p.version+'.zip'}
 }
 return {list,scan,candidate,install,modify,catalog,check,exportZip,starterError,
  resource:(digest,name)=>resources.get(digest)?.get(name),
  report(id,message){if(running.has(id))failures.set(id,String(message).slice(0,450))}}
}
module.exports={createStore}
