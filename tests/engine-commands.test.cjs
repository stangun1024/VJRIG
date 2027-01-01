const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const {newGraph}=require('../desktop/base/templates.mjs')
const {defaults}=require('../desktop/base/graph.mjs')
let catalog,liveCommands
before(async()=>{
 ;({catalog}=await import('../desktop/addons/catalog.mjs'))
 ;({liveCommands}=await import('../desktop/base/engine-commands.mjs'))
})

function setup(graph=newGraph(catalog,'standard')){
 const commands=liveCommands(()=>graph),calls=[]
 const env={
  db:{},addons:new Map(),enabled:()=>true,
  routing:{invalidate:()=>calls.push('invalidate')},
  audioMixer:{gains:()=>calls.push('gains'),inputs:[],channels:{a:{}},enabled:new Set(),route:()=>calls.push('route')},
  transport:{command:(op,d,value)=>[op,d,value]}
 }
 return {calls,env,commands,run:(op,value,d)=>commands.perform(op,value,d,env)}
}
test('synchronous controls refresh the live route and gains only on success',async()=>{
 const {calls,run,commands,env}=setup()
 const pending=run('mix',34)
 assert.deepEqual(calls,['invalidate','gains'])
 await pending
 assert.equal(commands.primaryValue(),34)
 calls.length=0
 await assert.rejects(run('mix',101),/フェーダー/)
 await assert.rejects(run('fx',{black:true,light:999}),/FX/)
 assert.equal(commands.output.black,false)
 assert.deepEqual(calls,[])
 await run('audio',{audio:true,programDevice:'main',extra:1},'a')
 assert.equal(env.db.programDevice,'main')
 assert.equal(env.db.extra,undefined)
 assert.ok(env.audioMixer.enabled.has('a'))
 assert.deepEqual(calls,['route','invalidate','gains'])
})
test('analysis validates the source and refreshes gains after the asynchronous switch',async()=>{
 const {calls,run,env}=setup()
 const pending=Promise.withResolvers()
 env.audioMixer.analyze=value=>{calls.push(value);return pending.promise}
 await assert.rejects(run('analysis','deck:absent'),/解析入力/)
 const result=run('analysis','deck:a')
 assert.deepEqual(calls,['deck:a'])
 pending.resolve()
 await result
 assert.deepEqual(calls,['deck:a','invalidate','gains'])
})
test('channel model precedes add-ons and transport, forwarding return values unchanged',async()=>{
 const {calls,run,env}=setup()
 env.mixer=()=>({'matrix.set':v=>'model '+v})
 env.addons.set('matrix.composite',{'matrix.set':v=>'addon '+v})
 assert.equal(await run('matrix.set',1),'model 1')
 env.mixer=()=>({})
 assert.equal(await run('matrix.set',2),'addon 2')
 env.enabled=()=>false
 await assert.rejects(run('matrix.set',3),/無効/)
 assert.deepEqual(await run('play',4,'a'),['play','a',4])
 assert.deepEqual(calls,[])
})
test('legacy transitions keep the input order and reject a negative duration',async()=>{
 const {env,run,calls}=setup(defaults())
 env.routes=['b','a']
 env.mixer=()=>({transition:(ms,routes)=>calls.push([ms,routes])})
 await assert.rejects(run('transition',-1),/フェード時間/)
 await run('transition',250)
 assert.deepEqual(calls,[[250,env.routes],'invalidate','gains'])
})
