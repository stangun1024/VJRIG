const {usesMixNodes,legacyMode}=require('./sdk/compatibility.mjs')
const {DatabaseSync}=require('node:sqlite')
const {EventEmitter}=require('node:events')
const fs=require('node:fs'),path=require('node:path')
const media=require('./media.cjs'),extensions=require('./extensions.cjs')
const us=t=>Math.round(t*1e6)
class Library extends EventEmitter{
 constructor(dir){
  super()
  this.undo=new Map()
  this.cache=path.join(dir,'frames')
  fs.mkdirSync(this.cache,{recursive:true})
  this.db=new DatabaseSync(path.join(dir,'library.sqlite'))
  this.db.exec(`
  PRAGMA journal_mode=WAL;
  PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS file(id INTEGER PRIMARY KEY,hash TEXT UNIQUE,size INTEGER,info TEXT);
  CREATE TABLE IF NOT EXISTS location(file INTEGER REFERENCES file,path TEXT,stamp REAL,state TEXT,PRIMARY KEY(file,path));
  CREATE TABLE IF NOT EXISTS asset(id INTEGER PRIMARY KEY,file INTEGER UNIQUE REFERENCES file,name TEXT,fav INTEGER DEFAULT 0,archived INTEGER DEFAULT 0,revision INTEGER DEFAULT 1,poster INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS tag(id INTEGER PRIMARY KEY,kind TEXT,name TEXT,UNIQUE(kind,name));
  CREATE TABLE IF NOT EXISTS assignment(asset INTEGER REFERENCES asset,tag INTEGER REFERENCES tag,PRIMARY KEY(asset,tag));
  CREATE TABLE IF NOT EXISTS folder(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,normalized TEXT NOT NULL UNIQUE);
  CREATE TABLE IF NOT EXISTS folder_asset(folder INTEGER REFERENCES folder ON DELETE CASCADE,asset INTEGER REFERENCES asset,PRIMARY KEY(folder,asset));
  CREATE INDEX IF NOT EXISTS by_asset ON folder_asset(asset);
  CREATE TABLE IF NOT EXISTS cue(id INTEGER PRIMARY KEY,asset INTEGER REFERENCES asset,name TEXT,color TEXT,startUs INTEGER,endUs INTEGER,loop INTEGER,origin TEXT,approved INTEGER);
  CREATE INDEX IF NOT EXISTS cues ON cue(asset);
  CREATE TABLE IF NOT EXISTS workspace(id TEXT PRIMARY KEY,data TEXT);
  CREATE TABLE IF NOT EXISTS pad(workspace TEXT,asset INTEGER,slot INTEGER,cue INTEGER REFERENCES cue ON DELETE CASCADE,PRIMARY KEY(workspace,asset,slot),UNIQUE(workspace,cue));
  CREATE TABLE IF NOT EXISTS extension(owner TEXT,target TEXT,ref INTEGER,key TEXT,version INTEGER,data TEXT,attachment BLOB,PRIMARY KEY(owner,target,ref,key));
  CREATE TABLE IF NOT EXISTS definition(owner TEXT,type TEXT,spec TEXT,PRIMARY KEY(owner,type));
  CREATE TABLE IF NOT EXISTS record(owner TEXT,type TEXT,id TEXT,data TEXT,PRIMARY KEY(owner,type,id),FOREIGN KEY(owner,type) REFERENCES definition);
  CREATE TABLE IF NOT EXISTS link(owner TEXT,type TEXT,id TEXT,relation TEXT,target TEXT,ref TEXT,PRIMARY KEY(owner,type,id,relation,target,ref),FOREIGN KEY(owner,type,id) REFERENCES record ON DELETE CASCADE);
  CREATE TABLE IF NOT EXISTS lookup(owner TEXT,type TEXT,id TEXT,key TEXT,value TEXT,PRIMARY KEY(owner,type,key,value,id),FOREIGN KEY(owner,type,id) REFERENCES record ON DELETE CASCADE);
  CREATE INDEX IF NOT EXISTS targets ON link(owner,target,ref,relation);
  PRAGMA user_version=1;`)
  this.thumb=extensions(this.db,'standard.thumbnail')
  this.scene=extensions(this.db,'standard.characters')
  this.scene.defineType('appearance',{version:1,fields:{name:'string',startUs:'number',endUs:'number'},public:['name','startUs','endUs'],targets:['asset','@character'],index:['name']})
  this.scene.defineType('character',{version:1,fields:{name:'string'},public:['name'],targets:[],index:['name']})
  this.db.exec("CREATE TABLE IF NOT EXISTS preference(key TEXT PRIMARY KEY,value TEXT);INSERT OR IGNORE INTO workspace VALUES('default','{}')")
  this.transaction(()=>{
   const first=this.q("INSERT OR IGNORE INTO preference VALUES('renamedDefaultVDJ','1')").run()
   if(first.changes)this.q("UPDATE workspace SET data=json_set(data,'$.title','2DECK VDJ') WHERE id='default' AND json_extract(data,'$.title')='アニクラ標準'").run()
  })
  this.workspace=this.q("SELECT value FROM preference WHERE key='active'").get()?.value||'default'
 }
 q(s){return this.db.prepare(s)}
 transaction(fn){
  this.db.exec('BEGIN IMMEDIATE')
  try{const result=fn();this.db.exec('COMMIT');return result}
  catch(e){this.db.exec('ROLLBACK');throw e}
 }
 folders(){
  const folders=new Map()
  for(const row of this.q('SELECT id,name FROM folder ORDER BY id').all())folders.set(row.id,{...row,assets:[]})
  for(const {folder,asset} of this.q('SELECT folder,asset FROM folder_asset ORDER BY folder,asset').iterate())
   folders.get(folder).assets.push(asset)
  return [...folders.values()]
 }
 editFolder(action,id,value){
  this.transaction(()=>{
   if(action==='create'||action==='createWithAssets'||action==='rename'){
    const name=(action==='createWithAssets'?value.name:value).trim(),key=name.normalize('NFKC').toLowerCase()
    if(!name||name.length>90)throw Error('プレイリスト名を1〜90文字で入力してください')
    if(this.q('SELECT 1 FROM folder WHERE normalized=? AND id<>?').get(key,action==='rename'?id:0))throw Error('同じ名前のプレイリストがあります')
    if(action==='rename')this.q('UPDATE folder SET name=?,normalized=? WHERE id=?').run(name,key,id)
    else{
     id=this.q('INSERT INTO folder(name,normalized) VALUES(?,?)').run(name,key).lastInsertRowid
     if(action==='createWithAssets')this.addToFolder(id,value.assets)
    }
   }else if(action==='delete'){
    this.q('DELETE FROM folder WHERE id=?').run(id)
   }else if(action==='add'){
    this.addToFolder(id,value)
   }else if(action==='remove'){
    const remove=this.q('DELETE FROM folder_asset WHERE folder=? AND asset=?')
    for(const asset of value)remove.run(id,asset)
   }else if(action==='assign'){
    // Here id is the asset and value is its full list of folders.
    this.q('DELETE FROM folder_asset WHERE asset=?').run(id)
    const add=this.q('INSERT OR IGNORE INTO folder_asset VALUES(?,?)')
    for(const folder of value)add.run(folder,id)
   }else throw Error('未対応のプレイリスト操作です')
  })
  return this.folders()
 }
 addToFolder(id,assets){
  const add=this.q('INSERT OR IGNORE INTO folder_asset VALUES(?,?)')
  for(const asset of assets)add.run(id,asset)
 }
 workspaces(){
  return this.q('SELECT * FROM workspace').all().map(({id,data})=>{
   const {graph:g,title}=JSON.parse(data)
   const layout=g?.layouts?.[g.ui]
   return {id,title:title||'2DECK VDJ',current:id===this.workspace,decks:g?.decks?.length??2,
    pages:g?.channels?layout?.pages?.length||1:0,mode:usesMixNodes(g?.video)?'映像ノード':g?.channels?g.mixState?g.mixer:legacyMode(g):'従来の構成'}
  })
 }
 switchWorkspace(id,title,fresh=false,graph){
  const next=id||require('node:crypto').randomUUID()
  this.transaction(()=>{
   if(!id){
    if(!title?.trim()||title.length>90)throw Error('構成名を1〜90文字で入力してください')
    const settings=fresh?{graph}:this.settings()
    this.q('INSERT INTO workspace VALUES(?,?)').run(next,JSON.stringify({...settings,title:title.trim()}))
    if(!fresh)this.q('INSERT INTO pad SELECT ?,asset,slot,cue FROM pad WHERE workspace=?').run(next,this.workspace)
   }
   if(!this.q('SELECT id FROM workspace WHERE id=?').get(next))throw Error('構成がありません')
   this.q("INSERT OR REPLACE INTO preference VALUES('active',?)").run(next)
  })
  this.workspace=next
 }
 nextCue(){
  return Math.max(1+this.q('SELECT coalesce(max(id),0) n FROM cue').get().n,Number(this.q("SELECT value FROM preference WHERE key='next'").get()?.value||1))
 }
 settings(id=this.workspace){
  const row=this.q('SELECT data FROM workspace WHERE id=?').get(id)
  if(!row)throw Error('構成がありません')
  return JSON.parse(row.data)
 }
 locations(id){return this.q('SELECT * FROM location WHERE file=?').all(id)}
 async resolve(id,strict=true,firstOnly=false){
  const x=this.q('SELECT * FROM file WHERE id=?').get(id)
  let first
  for(const l of this.locations(id)){
   let state='offline',stamp=l.stamp
   try{
    const stat=await fs.promises.stat(l.path)
    state=stat.size===x.size&&((!strict&&l.state==='online'&&stat.mtimeMs===stamp)||await media.hash(l.path)===x.hash)?'online':'changed'
    stamp=stat.mtimeMs
    if(state==='online')first??=l.path
   }catch{}
   this.q('UPDATE location SET state=?,stamp=? WHERE file=? AND path=?').run(state,stamp,id,l.path)
   if(first&&firstOnly)break
  }
  return first
 }
 async register(p,expected){
  const stat=await fs.promises.stat(p)
  if(expected&&stat.size!==expected.size)return
  const hash=await media.hash(p)
  if(expected&&hash!==expected.hash)return
  const existing=this.q('SELECT * FROM file WHERE hash=?').get(hash)
  const info=existing?null:await media.probe(p)
  const after=await fs.promises.stat(p)
  if(after.size!==stat.size||after.mtimeMs!==stat.mtimeMs)throw Error('読込中に変更されたファイルです')
  const id=this.transaction(()=>this.storeFile(p,stat,hash,info,existing?.id))
  this.emit('library.changed',{assetId:id})
  return id
 }
 // Caller owns the transaction. Startup can register a whole collection atomically.
 storeFile(p,stat,hash,info,fid){
  if(!fid){
   fid=this.q('INSERT INTO file(hash,size,info) VALUES(?,?,?)').run(hash,stat.size,JSON.stringify(info)).lastInsertRowid
   this.q('INSERT INTO asset(file,name) VALUES(?,?)').run(fid,path.parse(p).name)
  }
  this.q("UPDATE location SET state='changed' WHERE path=? AND file<>?").run(p,fid)
  this.q("INSERT OR REPLACE INTO location VALUES(?,?,?,'online')").run(fid,p,stat.mtimeMs)
  return this.q('SELECT id FROM asset WHERE file=?').get(fid).id
 }
 get(id){
  if(id!=null)return this.readAssets(id)[0]
 }
 list(){return this.readAssets()}
 searchEntries(){return this.readAssets(undefined,true)}
 // Read each one-to-many relation separately. A single large join would multiply
 // locations, tags, cues and scenes. Detail reads use the same projection by ID.
 readAssets(id,summary=false){
  const assets=new Map(),byFile=new Map()
  const rows=(sql,column,order,...args)=>{
   if(id!=null){sql+=' WHERE '+column+'=?';args.push(id)}
   return this.q(sql+' ORDER BY '+order).iterate(...args)
  }
  const fields=summary?
   "json_extract(f.info,'$.len') len, NOT EXISTS(SELECT 1 FROM location WHERE file=f.id AND state='online') offline":
   'f.hash,f.size,f.info'
  for(const a of rows('SELECT a.*, '+fields+' FROM asset a JOIN file f ON f.id=a.file','a.id','a.id DESC')){
   const x={id:a.id,fileId:a.file,name:a.name,revision:a.revision,archived:!!a.archived,tags:[],cues:[]}
   if(summary)Object.assign(x,{len:a.len,offline:!!a.offline})
   else{
    Object.assign(x,{hash:a.hash,size:a.size,fav:!!a.fav,poster:a.poster,locations:[],scenes:[]},JSON.parse(a.info))
    byFile.set(a.file,x)
   }
   assets.set(a.id,x)
  }
  if(!assets.size)return []
  for(const t of rows('SELECT asset,kind,name FROM assignment JOIN tag ON tag=id','asset','asset,tag'))
   assets.get(t.asset).tags.push(t.kind?t.kind+'：'+t.name:t.name)
  const cues=summary?'SELECT c.* FROM cue c':
   `SELECT c.*,p.slot,e.data frame FROM cue c
    LEFT JOIN pad p ON p.cue=c.id AND p.workspace=?
    LEFT JOIN extension e ON e.owner='standard.thumbnail' AND e.target='cue' AND e.ref=c.id AND e.key='frame'`
  for(const c of rows(cues,'c.asset','c.asset,c.startUs,c.id',...summary?[]:[this.workspace])){
   const cue={id:c.id,pos:c.startUs/1e6,end:c.endUs==null?null:c.endUs/1e6,loop:!!c.loop,
    auto:c.origin==='analysis',approved:!!c.approved,name:c.name,color:c.color}
   if(!summary)Object.assign(cue,{slot:c.slot,offset:(c.frame&&JSON.parse(c.frame).offsetUs||0)/1e6})
   assets.get(c.asset).cues.push(cue)
  }
  if(summary)return [...assets.values()]
  const locations=id==null?this.q('SELECT * FROM location ORDER BY file,path').iterate():this.locations(assets.get(+id).fileId)
  for(const l of locations)byFile.get(l.file)?.locations.push(l)
  for(const x of assets.values()){
   const online=x.locations.find(l=>l.state==='online')
   x.offline=!online
   x.changed=x.locations.some(l=>l.state==='changed')
   x.file=online?.path||x.locations[0]?.path||''
  }
  const scenes=`SELECT DISTINCT l.ref,r.id,r.data FROM link l JOIN record r USING(owner,type,id)
   WHERE l.owner='standard.characters' AND l.type='appearance' AND l.target='asset'`
  const links=id==null?this.q(scenes).iterate():this.q(scenes+' AND l.ref=?').iterate(String(id))
  for(const s of links)assets.get(+s.ref)?.scenes.push({id:s.id,...JSON.parse(s.data)})
  return [...assets.values()]
 }
 frame(id,position){
  const row=this.q('SELECT f.id,f.hash,f.info FROM asset a JOIN file f ON f.id=a.file WHERE a.id=?').get(id)
  if(!row)throw Error('素材がありません')
  return media.frame(this.cache,{...JSON.parse(row.info),hash:row.hash,resolve:()=>this.resolve(row.id,false)},position)
 }
 // The controller's graph can lag behind an already committed graph write.
 // Only the graph IPC handler may replace it during a normal settings save.
 saveSettings(settings,changes){
  return this.save({...settings,graph:this.settings().graph},changes)
 }
 save(settings,changes){
  const pendingUndo=new Map()
  const result=this.transaction(()=>{
   this.q('INSERT OR REPLACE INTO workspace VALUES(?,?)').run(this.workspace,JSON.stringify(settings))
   if(settings.nextCue)this.q("INSERT OR REPLACE INTO preference VALUES('next',?)").run(String(Math.max(settings.nextCue,this.nextCue())))
   for(const x of changes)this.update(x,pendingUndo)
   return changes.map(x=>x.id)
  })
  // Publish only committed changes. Keep a margin over the UI's 8-second window.
  for(const [id,deleted] of pendingUndo){
   if(!deleted){this.undo.delete(id);continue}
   this.undo.set(id,deleted)
   setTimeout(()=>{if(this.undo.get(id)===deleted)this.undo.delete(id)},10000).unref()
  }
  for(const assetId of result)this.emit('library.changed',{assetId})
  return result
 }
 writeTags(id,tags){
  this.q('DELETE FROM assignment WHERE asset=?').run(id)
  for(const t of tags){
   const match=/^([^:：]+)[:：](.+)$/.exec(t)
   const parts=match?[match[1].trim(),match[2].trim()]:['',t]
   this.q('INSERT OR IGNORE INTO tag(kind,name) VALUES(?,?)').run(...parts)
   this.q('INSERT OR IGNORE INTO assignment SELECT ?,id FROM tag WHERE kind=? AND name=?').run(id,...parts)
  }
 }
 update(x,pendingUndo){
  const id=x.id,old=this.get(id),length=us(old.len)
  if(old.revision!==x.revision)throw Error('素材が別の操作で更新されました。再読込してください')
  if(!Number.isInteger(x.poster)||x.poster<0||x.poster>=length)throw Error('代表画像の位置が不正です')
  this.q('UPDATE asset SET name=?,fav=?,archived=?,revision=revision+1,poster=? WHERE id=?').run(x.name,+x.fav,+x.archived,x.poster,id)
  this.writeTags(id,x.tags)
  this.q('DELETE FROM pad WHERE workspace=? AND asset=?').run(this.workspace,id)
  for(const c of old.cues)if(!x.cues.some(v=>v.id===c.id)){
   // Keep related plugin data and pad assignments available during the short undo window.
   pendingUndo.set(c.id,{
    asset:id,
    pads:this.q('SELECT * FROM pad WHERE cue=?').all(c.id),
    metadata:this.q("SELECT * FROM extension WHERE target='cue' AND ref=?").all(c.id),
    links:this.q("SELECT * FROM link WHERE target='cue' AND ref=?").all(String(c.id))
   })
   this.q('DELETE FROM cue WHERE id=?').run(c.id)
   this.q("DELETE FROM extension WHERE target='cue' AND ref=?").run(c.id)
   this.q("DELETE FROM link WHERE target='cue' AND ref=?").run(String(c.id))
  }
  for(const c of x.cues){
   const start=us(c.pos),end=c.end==null?null:us(c.end),offset=us(c.offset)
   if(!(Number.isSafeInteger(start)&&start>=0&&start<length&&start+offset>=0&&start+offset<length&&(end===null?!c.loop:end>start&&end<=length)))throw Error('キュー区間が不正です')
   const row=[c.name,c.color,start,end,+!!c.loop,c.auto?'analysis':'manual',+!!c.approved]
   if(old.cues.some(v=>v.id===c.id))this.q('UPDATE cue SET name=?,color=?,startUs=?,endUs=?,loop=?,origin=?,approved=? WHERE id=?').run(...row,c.id)
   else{
    this.q('INSERT INTO cue VALUES(?,?,?,?,?,?,?,?,?)').run(c.id,id,...row)
    const deleted=pendingUndo.has(c.id)?pendingUndo.get(c.id):this.undo.get(c.id)
    pendingUndo.set(c.id,null)
    if(deleted?.asset===id){
     for(const p of deleted.pads)if(p.workspace!==this.workspace)this.q('INSERT OR IGNORE INTO pad VALUES(?,?,?,?)').run(p.workspace,id,p.slot,c.id)
     for(const e of deleted.metadata)this.q('INSERT OR IGNORE INTO extension VALUES(?,?,?,?,?,?,?)').run(e.owner,e.target,e.ref,e.key,e.version,e.data,e.attachment)
     for(const l of deleted.links)if(this.q('SELECT 1 FROM record WHERE owner=? AND type=? AND id=?').get(l.owner,l.type,l.id))this.q('INSERT OR IGNORE INTO link VALUES(?,?,?,?,?,?)').run(l.owner,l.type,l.id,l.relation,l.target,l.ref)
    }
   }
   this.thumb.save('cue',c.id,'frame',{offsetUs:offset})
   if(!c.approved)this.q('DELETE FROM pad WHERE cue=?').run(c.id)
   if(c.approved&&c.slot>=1&&c.slot<=8)this.q('INSERT INTO pad VALUES(?,?,?,?)').run(this.workspace,id,c.slot,c.id)
  }
  for(const s of old.scenes)if(!x.scenes.some(v=>v.id===s.id))this.scene.remove('appearance',s.id)
  for(const s of x.scenes)if(!old.scenes.some(v=>v.id===s.id)){
   const {name,startUs,endUs}=s
   if(!(startUs>=0&&endUs>startUs&&endUs<=length))throw Error('区間が不正です')
   const char=this.scene.query({type:'character',key:'name',value:name})[0]?.id||this.scene.create('character',{name})
   this.scene.create('appearance',{name,startUs,endUs},s.id)
   this.scene.link('appearance',s.id,'appearsIn','asset',id)
   this.scene.link('appearance',s.id,'character','@character',char)
  }
 }
}
module.exports=Library
