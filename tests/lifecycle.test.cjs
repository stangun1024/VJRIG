const {test}=require('node:test')
const assert=require('node:assert/strict')
const {components}=require('../desktop/base/components.mjs')
const {createSurfacePool,bindVideo}=require('../desktop/base/video-graph.mjs')
const {validate,defaults}=require('../desktop/base/graph.mjs')
test('port metadata checks units, declared formats and signal bounds without requiring legacy metadata',()=>{
 const out={type:'signal',contract:'tempo',format:{unit:'bpm',min:20,max:300}}
 const port={type:'signal',contract:'tempo'}
 const g={version:1,nodes:[{id:'x',outputs:{out}},{id:'y',inputs:{port}}],links:[{from:'x.out',to:'y.port'}]}
 const graph=components.connect(g,{y:()=>{}})
 assert.throws(()=>graph.send('x.out',301),/範囲外/)
 port.format={unit:'Hz'}
 assert.throws(()=>components.compile(g),/unit/)
 port.format={unit:'bpm'}
 assert.doesNotThrow(()=>components.compile(g))
 out.format={sampleRate:48}
 assert.throws(()=>components.compile(g),/sampleRate/)
})
test('recovery retains original extensions, limits changes to invalid groups',async()=>{
 const {catalog}=await import('../desktop/addons/catalog.mjs')
 const {extensionIssues,recoverExtensions}=require('../desktop/base/graph.mjs')
 const g={...defaults(),mappings:[null],video:{version:3},tempo:{bpm:137}}
 const issues=extensionIssues(g,catalog),next=recoverExtensions(g,issues)
 assert.deepEqual(next.extensionBackups,[{video:g.video,layers:[],mappings:[null]}])
 assert.equal(validate(next,catalog).tempo.bpm,137)
 assert.equal(g.video.version,3)
})
test('undo only touches edited keys, ignores rejected commits and protects independent edits',async()=>{
 const {editHistory}=require('../desktop/base/edit-history.mjs')
 let g=defaults()
 const history=editHistory(()=>g,async next=>{if(next.tempo?.bpm===0)throw Error('invalid');g=next})
 await history.commit('bpm',{tempo:{bpm:120}},['tempo'])
 await assert.rejects(history.commit('bad',{tempo:{bpm:0}},['tempo']))
 assert.equal(history.previous,'bpm')
 g.ui='standard'
 await history.undo()
 assert.equal(g.tempo,undefined)
 assert.equal(g.ui,'standard')
 await history.redo()
 assert.equal(g.tempo.bpm,120)
 g.tempo.bpm=130
 await assert.rejects(history.undo(),/変更/)
 history.clear()
 assert.equal(history.previous,undefined)
})
test('lifecycle unwinds in reverse on abort, late resources and activation failure',()=>{
 const a=new AbortController(),s=components.lifecycle(a.signal),steps=[]
 s.own(()=>steps.push(1));s.activate(()=>()=>steps.push(2))
 a.abort();s.dispose();s.own(()=>steps.push(3))
 assert.deepEqual(steps,[2,1,3])
 assert.equal(s.phase,'disposed')
 const bad=components.lifecycle()
 bad.own(()=>steps.push(4))
 assert.throws(()=>bad.activate(()=>{throw Error('stop')}))
 assert.equal(steps.at(-1),4)
})
test('staged video cannot replace a working layer with an unavailable input, releases buffers on rejection',()=>{
 const spec=[{id:'filter',kind:'video',input:['in']}]
 const graph={decks:['a','b'],layers:[{id:'1',addon:'route',settings:{opacity:100}}],disabled:[],
  video:{version:1,nodes:[{id:'fx',addon:'filter',resolution:'half'}],links:[
   {from:'deck:a.out',to:'node:fx.in'},{from:'node:fx.out',to:'layer:1.in'}]}}
 let allocations=0,released=0,fail=false
 const pool=createSurfacePool((width,height)=>{
  allocations++
  return {canvas:{width,height},clearRect(){},restore(){},save(){}}
 })
 const env={allocate:pool.acquire,release:pool.release,source:d=>d==='a'?{width:1280,height:720}:null,notice:()=>{},
  addons:new Map([['filter',{create(s,id,scope){
   scope.own(()=>released++)
   return ()=>{if(fail)throw Error('render')}
  }}]])}
 const old=bindVideo(graph,spec,env)
 old.check()
 assert.equal(old.read('node:fx.out').width,960)
 graph.video.links[0].from='deck:b.out'
 const next=bindVideo(graph,spec,env)
 assert.throws(()=>next.check(old),/維持/)
 next.dispose()
 graph.video.links[0].from='deck:a.out';fail=true
 const bad=bindVideo(graph,spec,env)
 assert.throws(()=>bad.check(old))
 bad.dispose();bad.dispose();fail=false
 assert.equal(old.read('node:fx.out').width,960)
 const fresh=bindVideo(graph,spec,env)
 fresh.check(old);assert.equal(allocations,2)
 old.dispose();fresh.dispose()
 assert.equal(released,4)
 assert.equal(pool.size,2)
})
test('strict validation covers saved video, tempo and MIDI while startup can recover',async()=>{
 const {catalog}=await import('../desktop/addons/catalog.mjs')
 for(const props of [{video:{version:2}},{tempo:{bpm:0}},{mappings:{}},{mappings:[{input:'x',path:'/vj/cmd/deck/z/play',mode:'press',code:'CH1 Note 1'}]}]){
  const g={...defaults(),...props}
  assert.throws(()=>validate(g,catalog))
  assert.equal(validate(g,catalog,{recover:true}),g)
 }
})
