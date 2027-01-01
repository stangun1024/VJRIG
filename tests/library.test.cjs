const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {execFileSync}=require('node:child_process')
const Library=require('../desktop/library.cjs'),sdk=require('../desktop/sdk.cjs')
const {WebSocket}=require('ws'),{once}=require('node:events')
function emptyLibrary(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vjsystem-library-'))
 const lib=new Library(dir)
 t.after(()=>{lib.db.close();fs.rmSync(dir,{recursive:true,force:true})})
 return lib
}
function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vjsystem-'))
 const file=path.join(dir,'素材.mp4'),lib=new Library(dir)
 execFileSync(path.resolve('runtime/ffmpeg/ffmpeg.exe'),['-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=24','-t','3','-c:v','libx264','-an',file],{windowsHide:true})
 t.after(()=>{lib.db.close();fs.rmSync(dir,{recursive:true,force:true})})
 return {dir,file,lib,api:sdk(lib,'test.a')}
}
test('構成の応答待ちに表示設定を保存しても MIX の不透明度を巻き戻さない',async t=>{
 const lib=emptyLibrary(t)
 const {configuration}=require('../desktop/base/configuration.mjs')
 const original={video:{nodes:[{id:'ab',settings:{slots:[{key:'in',opacity:100}]}}]}}
 let live=original
 lib.save({graph:live,view:'grid'},[])
 const writer=configuration({
  read:()=>live,validate:()=>{},save:graph=>lib.save({...lib.settings(),graph},[]),
  activate:graph=>{
   lib.saveSettings({view:'list',graph:live},[])
   live=graph
  }
 })
 await writer.saveMixInputs([['inputs:node:ab',[{key:'in',opacity:37}]]])
 assert.deepEqual(lib.settings(),{view:'list',graph:live})
 assert.equal(live.video.nodes[0].settings.slots[0].opacity,37)
})
test('素材一覧は件数によらず一括取得し、保存場所・キュー・区間を正しい素材に結び付ける',t=>{
 const lib=emptyLibrary(t),api=sdk(lib,'test.bulk')
 const stat={size:128,mtimeMs:10},info={len:10,wave:[1,2,3]}
 const first=lib.storeFile('a.mp4',stat,'a',info)
 lib.storeFile('b.mp4',stat,'a',null,lib.get(first).fileId)
 lib.q("UPDATE location SET state='changed' WHERE path='a.mp4'").run()
 const x=lib.get(first)
 x.tags=['作品：青','Live']
 x.cues=[
  {id:1,name:'後',pos:3,end:4,loop:true,offset:-.25,color:'#abcdef',approved:true,slot:7},
  {id:2,name:'候補',pos:1,offset:0,color:'#123456',auto:true,approved:false}
 ]
 x.scenes=[{id:'one',name:'青',startUs:1,endUs:200}]
 lib.save({},[x])
 api.extensions.save('cue',1,'frame',{offsetUs:900000})
 const prepare=t.mock.method(lib.db,'prepare')
 const read=()=>{
  prepare.mock.resetCalls()
  const list=lib.list()
  assert.ok(prepare.mock.callCount()<=5,'queries: '+prepare.mock.callCount())
  return list
 }
 const [one]=read()
 assert.deepEqual(one,lib.get(first))
 assert.deepEqual([one.file,one.changed,one.offline,one.locations.length],['b.mp4',true,false,2])
 assert.deepEqual(one.tags,x.tags)
 assert.deepEqual(one.scenes,x.scenes)
 assert.deepEqual(one.cues.map(c=>[c.id,c.slot,c.offset,c.approved]),[[2,null,0,false],[1,7,-.25,true]])
 for(let i=2;i<=100;i++)lib.storeFile(i+'.mp4',stat,String(i),info)
 lib.db.exec("INSERT INTO cue(asset,name,startUs,approved) SELECT id,'cue',0,1 FROM asset WHERE id>1")
 const all=read()
 assert.deepEqual(all.at(-1),one)
 assert.equal(all[0].id,100)
 assert.equal(all[0].cues.length,1)
 assert.deepEqual(all[0].scenes,[])
 assert.deepEqual(all[0].tags,[])
 assert.deepEqual(api.assets.search({query:'青'}),[api.assets.get(first)].map(a=>({...a,cues:a.cues.filter(c=>c.approved)})))
 lib.switchWorkspace(null,'別の構成',true)
 assert.equal(read().at(-1).cues[1].slot,null)
})
test('標準画面は指定素材だけを比較し、失敗時に復元する。引数なしの旧パネルにも対応',()=>{
 const files=[1,2].map(id=>({id,revision:1,name:'素材'+id,cues:[],scenes:[],tags:[],fav:false}))
 let ids,fail=false
 const host={
  init:()=>({settings:{},files,nextCue:1}),onNotice(){},
  save(settings,changes){
   assert.equal(Object.hasOwn(settings,'graph'),false)
   ids=changes.map(x=>x.id)
   return fail?{error:'conflict'}:{ids}
  }
 }
 const document={querySelector:()=>({classList:{add(){}}})}
 const script=fs.readFileSync('desktop/addons/standard/common.js','utf8')
 const save=require('node:vm').runInNewContext(script+'\nsave',{host,document,vj:{state:{graph:{decks:[]}}},setTimeout(){},clearTimeout(){},queueMicrotask(){}})
 let reads=0
 Object.defineProperty(files[1],'tags',{get(){reads++;return []}})
 files[0].fav=true
 assert.ok(save([]))
 assert.equal(ids.length,0)
 assert.ok(save([1,1]))
 assert.deepEqual([...ids],[1])
 assert.equal(files[0].revision,2)
 assert.equal(reads,0)
 files[0].name='競合'
 fail=true
 assert.equal(save([1]),false)
 assert.equal(files[0].name,'素材1')
 assert.equal(files[0].fav,true)
 fail=false
 files[1].name='更新'
 assert.ok(save())
 assert.deepEqual([...ids],[2])
})
test('既定のワークスペースだけ旧標準名を一度だけ更新する',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vjsystem-title-'))
 let lib=new Library(dir)
 t.after(()=>{lib.db.close();fs.rmSync(dir,{recursive:true,force:true})})
 assert.equal(lib.workspaces()[0].title,'2DECK VDJ')
 lib.save({title:'アニクラ標準',view:'grid'},[])
 lib.switchWorkspace(null,'アニクラ標準',true)
 lib.q("DELETE FROM preference WHERE key='renamedDefaultVDJ'").run()
 lib.db.close()
 lib=new Library(dir)
 assert.deepEqual(lib.settings('default'),{title:'2DECK VDJ',view:'grid'})
 assert.equal(lib.settings().title,'アニクラ標準')
 lib.switchWorkspace('default')
 lib.save({title:'アニクラ標準'},[])
 lib.db.close()
 lib=new Library(dir)
 assert.equal(lib.settings().title,'アニクラ標準')
})
test('完全コピー・別編集・再リンクと16個のCue',async t=>{
 const {dir,file,lib,api}=setup(t)
 const id=await lib.register(file),copy=path.join(dir,'copy.mp4')
 fs.copyFileSync(file,copy)
 assert.equal(await lib.register(copy),id)
 const x=lib.get(id)
 assert.equal(x.locations.length,2)
 let y=api.tags.assign(id,x.revision,['種別：OP','ライブ'])
 for(let i=0;i<16;i++)y=api.cues.save(id,y.revision,{name:'場面'+i,startUs:i*125001})
 assert.equal(api.assets.search({query:'素材 OP 場面'}).length,1)
 assert.equal(y.cues[15].startUs,1875015)
 assert.throws(()=>api.tags.assign(id,x.revision,['NG']))
 assert.throws(()=>api.cues.save(id,y.revision,{startUs:1000,loop:true,name:'NG'}))
 assert.equal(lib.get(id).cues.length,16)
 fs.appendFileSync(file,'different')
 assert.equal(await lib.resolve(x.fileId),copy)
 assert.equal(lib.get(id).changed,true)
 assert.notEqual(await lib.register(file),id)
 fs.renameSync(copy,copy+'.mp4')
 assert.equal(await api.assets.resolve(id),false)
 assert.equal(await lib.register(file,x),undefined)
 assert.equal(await lib.register(copy+'.mp4',x),id)
 assert.equal(await api.assets.resolve(id),true)
 assert.equal(lib.get(id).cues.length,16)
 const a=await api.media.getFrame(id,100000),b=await api.media.getFrame(id,1800000)
 assert.notDeepEqual(a,b)
 assert.deepEqual(await api.media.getFrame(id,100000),a)
})
test('設定とパッド配置を分離、共通Cueの承認と再解析',async t=>{
 const {file,lib,api}=setup(t)
 const id=await lib.register(file)
 const cand={name:'自動候補',startUs:300000}
 const y=api.analysis.publish(id,1,[cand])
 assert.equal(api.assets.search({query:'候補'}).length,0)
 assert.equal(api.assets.search({query:'候補',includeCandidates:true}).length,1)
 const z=api.cues.save(id,y.revision,{...y.cues[0],approved:true,name:'修正'})
 api.analysis.publish(id,z.revision,[cand])
 const x=lib.get(id)
 assert.equal(x.cues.find(c=>c.approved).name,'修正')
 x.cues[0].slot=4
 lib.save({title:'WS1',midiBindings:{pad:'note'}},[x])
 lib.switchWorkspace(null,'新規',true)
 assert.deepEqual(lib.settings(),{title:'新規'})
 assert.equal(lib.get(id).cues[0].slot,null)
 assert.equal(lib.get(id).cues[0].name,'修正')
 lib.switchWorkspace('default')
 lib.switchWorkspace(null,'WS2')
 const w=lib.get(id);assert.equal(w.cues[0].slot,4);w.cues[0].slot=7
 lib.save({title:'WS2'},[w])
 lib.switchWorkspace('default')
 assert.equal(lib.get(id).cues[0].slot,4)
 assert.equal(lib.settings().midiBindings.pad,'note')
 const before=lib.get(id),first=before.cues[0]
 api.extensions.save('cue',first.id,'meta',{comment:'memo'})
 lib.save(lib.settings(),[{...before,cues:before.cues.slice(1)}])
 lib.save(lib.settings(),[{...before,revision:lib.get(id).revision}])
 assert.equal(api.extensions.get('cue',first.id,'meta').data.comment,'memo')
 lib.switchWorkspace(lib.workspaces().find(w=>w.title==='WS2').id)
 assert.equal(lib.get(id).cues[0].slot,7)
})
test('Level 1 & 2 の名前空間、添付、公開項目、関連検索',async t=>{
 const {file,lib,api}=setup(t)
 const id=await lib.register(file)
 const a=api.extensions,b=sdk(lib,'test.b').extensions
 a.save('asset',id,'test',{a:1},2,Buffer.from([1,2,3]))
 b.save('asset',id,'test',{a:2})
 assert.equal(a.get('asset',id,'test').data.a,1)
 assert.equal(a.get('asset',id,'test').attachment[1],2)
 a.defineType('character',{version:1,public:['name'],index:['name'],fields:{name:'string'},targets:['asset']})
 const rid=a.create('character',{name:'花',private:'hidden'})
 a.link('character',rid,'in','asset',id)
 const query={plugin:'test.a',type:'character',target:'asset',ref:id,relation:'in',key:'name',value:'花'}
 assert.deepEqual(b.query(query),[{id:rid,data:{name:'花'}}])
 b.remove('character',rid)
 assert.equal(a.query(query)[0].data.private,'hidden')
})
test('外部ツールの楽曲状態、未取得の値と解析候補の通知',async t=>{
 const {file,lib}=setup(t)
 const assetId=await lib.register(file)
 let updated
 const bridge=await require('../desktop/bridge.cjs')(lib,id=>updated=id)
 t.after(()=>bridge.stop())
 const {url,token}=bridge.info
 const c=new WebSocket(url,{headers:{Authorization:'Bearer '+token}})
 await once(c,'open')
 const messages=[]
 c.on('message',data=>messages.push(JSON.parse(data)))
 c.send(JSON.stringify({id:1,method:'player.status',params:{player:1,playing:false,loaded:true}}))
 c.send(JSON.stringify({id:2,method:'analysis.publish',params:{assetId,revision:1,items:[{name:'候補',startUs:2100000}]}}))
 while(!messages.some(m=>m.id===2))await once(c,'message')
 const status=messages.find(m=>m.event==='player.status').data
 assert.equal(status.playing,false)
 assert.equal(status.onAir,null)
 assert.equal(updated,assetId)
 assert.ok(messages.some(m=>m.event==='library.changed'))
 assert.equal(lib.get(assetId).cues[0].approved,false)
})

test('プレイリストは素材を共有し、解除・削除後も元の素材を保持する',async t=>{
 const {lib,file}=setup(t)
 const id=await lib.register(file)
 const [a]=lib.editFolder('create',0,'Ａ')
 assert.throws(()=>lib.editFolder('create',0,' a '))
 assert.throws(()=>lib.editFolder('create',0,' '))
 const [,b]=lib.editFolder('create',0,'Ｂ')
 lib.editFolder('add',a.id,[id,id])
 lib.editFolder('add',b.id,[id])
 lib.switchWorkspace(null,'本番')
 assert.deepEqual(lib.folders().map(x=>x.assets),[[id],[id]])
 assert.throws(()=>lib.editFolder('createWithAssets',0,{name:'未完成',assets:[id,999]}))
 assert.equal(lib.folders().length,2)
 const created=lib.editFolder('createWithAssets',0,{name:'追加先',assets:[id,id]}).at(-1)
 assert.deepEqual(created.assets,[id])
 assert.deepEqual(lib.editFolder('remove',created.id,[id]).map(x=>x.assets),[[id],[id],[]])
 lib.editFolder('delete',created.id)
 assert.throws(()=>lib.editFolder('assign',id,[999]))
 assert.deepEqual(lib.editFolder('rename',b.id,'後半').map(x=>x.name),['Ａ','後半'])
 assert.deepEqual(lib.editFolder('assign',id,[b.id]).map(x=>x.assets),[[],[id]])
 assert.equal(lib.editFolder('delete',b.id).length,1)
 assert.equal(lib.get(id).file,file)
 assert.deepEqual(lib.get(id).tags,[])
 assert.equal(fs.existsSync(file),true)
})

test('cue undo is published on commit and a previous timer cannot expire a second deletion',t=>{
 const lib=emptyLibrary(t),api=sdk(lib,'test.undo')
 t.mock.timers.enable({apis:['setTimeout']})
 const id=lib.storeFile('undo.mp4',{size:128,mtimeMs:10},'undo',{len:10})
 const cue={id:1,name:'cue',pos:1,offset:0,color:'#abcdef',approved:true,slot:3}
 const put=cues=>lib.save({},[{...lib.get(id),cues}])
 put([cue])
 lib.switchWorkspace(null,'Copy')
 lib.switchWorkspace('default')
 api.extensions.save('cue',1,'memo',{text:'keep'})
 assert.throws(()=>put([{...cue,id:2,pos:20}]),/キュー区間/)
 assert.equal(lib.undo.size,0)
 assert.equal(lib.get(id).cues.length,1)
 put([])
 t.mock.timers.tick(1000)
 assert.throws(()=>put([cue,{...cue,id:2,pos:20}]),/キュー区間/)
 assert.ok(lib.undo.has(1))
 put([cue])
 assert.equal(lib.undo.size,0)
 t.mock.timers.tick(4000)
 put([])
 t.mock.timers.tick(5001)
 put([cue])
 assert.equal(api.extensions.get('cue',1,'memo').data.text,'keep')
 lib.switchWorkspace(lib.workspaces().find(w=>w.title==='Copy').id)
 assert.equal(lib.get(id).cues[0].slot,3)
 put([])
 t.mock.timers.tick(10001)
 assert.equal(lib.undo.size,0)
})
