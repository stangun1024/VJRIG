const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises'),path=require('node:path')
const {standardPackage}=require('../release/standard.cjs')
const {open,bundle}=require('./helpers/standard.cjs')
const {parse}=require('../desktop/packages/manifest.cjs')
async function workspace(){
 await fs.mkdir('.runs',{recursive:true})
 return fs.mkdtemp(path.resolve('.runs/standard-'))
}
test('portable SDK preserves the contract and order of all standard slots',async()=>{
 const {catalog}=await import('../desktop/addons/catalog.mjs?standard')
 const {checkCatalog}=await import('../desktop/base/graph.mjs')
 const files=await standardPackage()
 const read=()=>parse(files,catalog,checkCatalog)
 const {specs}=read()
 assert.equal(specs.length,58)
 assert.deepEqual(specs.map(({packageId,replaces,...s})=>s),catalog)
 for(const [name,data] of files){
  if(!name.endsWith('.mjs')&&!name.endsWith('.js'))continue
  const source=data.toString()
  assert.doesNotMatch(source,/\bhost\.|\/base\/|window\.vj\b|globalThis\.host/,name)
  for(const [,link] of source.matchAll(/(?:from |import\()['"]([.][^'"]+)['"]/g)){
   if(link==='./')continue
   assert(files.has(path.posix.join(path.posix.dirname(name),link)),name+' -> '+link)
  }
 }
 const sample=JSON.parse(files.get('addon.json'))
 function set(addons){files.set('addon.json',Buffer.from(JSON.stringify({...sample,addons})))}
 const mixer=specs.find(s=>s.id==='mixer')
 for(const bad of [{replaces:false},{kind:'layer'},{commands:['play']},{input:[]},{channelMixer:false},{providers:['grid']},{id:'unknown'}]){
  set([{...mixer,...bad}])
  assert.throws(read)
 }
 set([{...mixer,id:sample.id+'.mix',commands:[],replaces:undefined},{id:sample.id+'.ui',kind:'ui',title:'UI',entry:'./compact.mjs',providers:['templates']}])
 assert.deepEqual(read().specs.map(m=>m.kind),['mixer','ui'])
 const bad=read().specs[0]
 set([{...bad,commands:['mix']}]);assert.throws(read,/標準コマンド/)
 set([{...bad,preview:true}]);assert.throws(read,/機能指定/)
})
test('explicit acceptance, restart boundary and reversible replacements',async()=>{
 const dir=await workspace(),store=await open(dir)
 const item=await store.candidate('zip',await bundle(dir))
 await store.install(item,p=>{assert.equal(p.replaces.length,58);return false})
 assert.equal((await open(dir)).list().items.length,0)
 await store.install(item,()=>true)
 assert.equal(store.catalog().length,0)
 const live=await open(dir)
 assert.equal(live.catalog().length,58)
 assert.equal(live.list().items[0].live,false)
 await live.modify(item.id,'toggle')
 assert.equal(live.catalog().length,58)
 const disabled=await open(dir)
 assert.deepEqual(disabled.catalog(),[])
 await disabled.modify(item.id,'toggle')
 const back=await open(dir)
 assert.equal(back.catalog().length,58)
 await back.modify(item.id,'remove')
 assert.deepEqual((await open(dir)).catalog(),[])
})
test('a development edit cannot silently claim a new slot, or override an active replacement',async()=>{
 const dir=await workspace(),store=await open(dir),files=await standardPackage()
 const sample=JSON.parse(files.get('addon.json'))
 const put=async(id,ids)=>{
  const root=path.join(dir,id)
  await fs.mkdir(root,{recursive:true})
  const addons=sample.addons.filter(s=>ids.includes(s.id)).map(s=>({...s,entry:'./main.mjs'}))
  await fs.writeFile(path.join(root,'addon.json'),JSON.stringify({...sample,id,addons}))
  await fs.writeFile(path.join(root,'main.mjs'),'throw Error("must not run during discovery")')
  return store.candidate('dev',root)
 }
 await store.install(await put('one',['dock.empty']),()=>true)
 await assert.rejects(store.install(await put('two',['dock.empty']),()=>true),/重複/)
 await put('one',['dock.empty','dock.status'])
 await assert.rejects(store.modify('one','reload'),/再登録/)
 const after=await open(dir)
 assert.deepEqual(after.catalog(),[])
 assert.match(after.list().items[0].error,/再登録/)
})
test('workspace services are created once and disposed even when their dock is hidden',async()=>{
 const {performanceModules}=await import('../desktop/base/services.mjs')
 const scope=new AbortController()
 let created=0,disposed=0
 const modules=performanceModules({catalog:[{id:'example',service:'example',serviceFactory(){
  created++;return {configure(){},dispose(){disposed++}}
 }}],signal:scope.signal,state:{graph:{disabled:[]}}})
 const draft=modules.preview('example:test',{amount:10})
 draft.update({amount:20})
 assert.equal(created,0)
 assert.deepEqual(modules.snapshot(),{})
 modules.restore({'example:test':{amount:42}})
 const view=modules.preview('example:test',{})
 assert.equal(view.settings.amount,42)
 assert.equal(view.service.dispose,undefined)
 view.settings.amount=0
 view.bind(()=>{},scope.signal)
 const a=modules.acquire('example:test',{})
 assert.equal(a.settings.amount,42)
 a.update({amount:80})
 assert.equal(view.settings.amount,80)
 assert.deepEqual(modules.snapshot(),{'example:test':{amount:80}})
 assert.equal(created,1)
 scope.abort()
 assert.equal(disposed,1)
})

test('public helper and shell declarations cover the portable renderer API',async()=>{
 const ts=require('typescript')
 const src=ts.createSourceFile('renderer.ts',await fs.readFile('sdk/renderer.ts','utf8'),ts.ScriptTarget.Latest)
 const keys=name=>src.statements.filter(n=>ts.isInterfaceDeclaration(n)&&n.name.text===name)
  .flatMap(n=>n.members.map(m=>m.name.text)).sort()
 const {panelSDK}=await import('../desktop/base/panel-sdk.mjs')
 assert.deepEqual(keys('PanelShell'),Object.keys(panelSDK({}).shell).sort())
 const helpers=await import('../desktop/addons/sdk.mjs')
 assert.deepEqual(keys('RendererTools'),Object.keys(helpers).sort())
 const files=await standardPackage()
 const api=new Set([...keys('PerformanceSDK'),...keys('ControllerSDK'),...keys('EngineSDK'),'shell'])
 for(const [name,bytes] of files){
  if(!/\.(mjs|js)$/.test(name))continue
  const module=ts.createSourceFile(name,bytes.toString(),ts.ScriptTarget.Latest)
  function visit(node){
   if(ts.isPropertyAccessExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='sdk'){
    assert(api.has(node.name.text),name+' uses undeclared sdk.'+node.name.text)
   }
   ts.forEachChild(node,visit)
  }
  visit(module)
 }
})
