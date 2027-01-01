const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let graph,route,catalog,make,mixer
before(async()=>{
 graph=await import('../desktop/base/graph.mjs')
 route=await import('../desktop/base/routing.mjs')
 ;({catalog}=await import('../desktop/addons/catalog.mjs'))
 const {newGraph}=await import('../desktop/base/templates.mjs')
 make=key=>newGraph(catalog,key)
 mixer=(await import('../desktop/addons/mixer.mjs')).activate
})

test('all templates share a mixer, permitting one, eight or more than 26 decks',()=>{
 for(const key of ['compact','standard','matrix.six','blank']){
  const g=make(key)
  assert.equal(g.mixer,'mixer')
  for(const n of [1,8,28]){
   const next=graph.validate(graph.resize(g,n),catalog)
   assert.equal(next.channels.length,n)
   assert.equal(next.matrixSix.slots.length,n)
   assert.equal(next.inputs.length,Math.min(n,2))
   if(n===28)assert.equal(next.decks.at(-1),'ab')
  }
 }
})

test('MATRIX 6 keeps the original balanced opacity and pair templates stay opaque',()=>{
 const g=make('matrix.six')
 assert.deepEqual(g.video.nodes[0].settings.slots.map(s=>s.opacity),[100,50,33,25,20,17])
 assert.ok(g.matrixSix.rows.every(r=>r.opacity===100))
 assert.ok(g.channels.every(c=>!('bus' in c)))
 assert.equal(g.matrixSix.cross,undefined)
 assert.equal(g.matrixSix.ab,undefined)
 assert.deepEqual(g.video.nodes[0].settings.slots.map(s=>s.deck),g.decks)
 for(const id of ['compact','standard','blank'])assert.deepEqual(make(id).matrixSix.rows.map(r=>r.opacity),[100,100])
})

test('legacy MATRIX learning does not mutate bindings in the shared graph snapshot',async()=>{
 const {setup}=await import('../desktop/sdk/channel-state.mjs')
 const bindings=Object.freeze({first:'mute.0'})
 const graph={decks:['a','b'],inputs:['a','b'],mixer:'matrix.composite',matrixSix:{bindings}}
 const {data}=setup({state:{graph,deck:{}}},{layerCount:2,blend:'source-over'})
 delete data.bindings.first
 data.bindings.second='mute.1'
 assert.deepEqual(graph.matrixSix.bindings,{first:'mute.0'})
})

test('deck IDs carry their own clips, levels and mapped controls across moves',()=>{
 const g=make('matrix.six')
 g.matrixSix.slots[1][8]=19
 g.matrixSix.rows[1].volume=71
 g.matrixSix.bindings={first:'clip.1.8',second:'hold.flash.1',third:'volume.1',other:'mute.3',bus:'group.0'}
 const order=[1,2,0,4,5].map(i=>g.channels[i])
 const next=route.routeGraph(g,order,['f','e'],true,31)
 assert.deepEqual(next.inputs,['f','e'])
 assert.equal(next.matrixSix.slots[0][8],19)
 assert.equal(next.matrixSix.rows[0].volume,71)
 assert.deepEqual(next.matrixSix.bindings,{first:'clip.0.8',second:'hold.flash.0',third:'volume.0',bus:'group.0'})
 assert.equal(graph.resize(next,6).decks.at(-1),'g')
 assert.equal(g.matrixSix.slots[1][8],19)
 assert.throws(()=>graph.validate({...g,channels:[g.channels[0],...g.channels.slice(0,5)]},catalog))
 g.layers=[{id:'layer',addon:'route',settings:{}}]
 g.video.links.push({from:'deck:d.out',to:'layer:layer.in'})
 assert.throws(()=>route.routeGraph(g,order,['f','e'],true,31),/合成レイヤー/)
})

test('legacy SDK compositor still supports grouped inputs, CUT and audio routing',()=>{
 const g=graph.resize(make('standard'),8)
 delete g.video
 Object.assign(g.matrixSix,{ab:true,cross:0})
 const started=[],painted=[]
 const src=d=>({readyState:4,videoWidth:10,videoHeight:10,d})
 const engine=mixer({transport:{loaded:()=>true,start:d=>started.push(d)},source:src})
 for(const [i,c] of g.channels.entries())c.bus=['common','B','off','A','off','B','A','common'][i]
 g.matrixSix.rows[3].volume=40
 const ctx={canvas:{width:10,height:10},save(){},restore(){},fillRect(){},translate(){},drawImage(el){painted.push(el.d)}}
 const inputs=g.channels.map(c=>c.deck)
 engine.configure(g,true)
 engine.draw(ctx,inputs)
 assert.deepEqual(painted,['a','d','g','h'])
 assert.equal(engine.gain('d',inputs),.1)
 assert.equal(engine.onAir('c',inputs),false)
 engine.transition(0,inputs)
 assert.deepEqual(started,['b','f'])
 painted.length=0;engine.draw(ctx,inputs)
 assert.deepEqual(painted,['a','b','f','h'])
 engine.mix(50)
 assert.equal(engine.gain('a',inputs),.25)
 assert.equal(engine.gain('b',inputs),.125)
 g.matrixSix.groups[1]=true
 engine.configure(g,false)
 assert.equal(engine.onAir('b',inputs),false)
 assert.equal(engine.onAir('h',inputs),true)
 g.matrixSix.ab=false
 engine.configure(g,false)
 assert.throws(()=>engine.transition(0,inputs))
 assert.equal(engine.onAir('d',inputs),true)
 assert.equal(engine.onAir('e',inputs),false)
})

test('a failed mixer starts the default pair with matching deck order, audio and picture',async()=>{
 const {prepareInitialMixer}=await import('../desktop/base/engine-addons.mjs')
 const reversed={...graph.defaults(),mixer:'demo.mix',inputs:['b','a']}
 const loaded=[],unavailable=new Set()
 let selected
 const prepare=async g=>{
  assert.equal(selected.graph,g)
  loaded.push(selected.routes)
  if(g.mixer==='demo.mix')unavailable.add(g.mixer)
 }
 await prepareInitialMixer(reversed,{prepare,unavailable},s=>selected=s)
 assert.deepEqual(loaded,[['b','a'],['a','b']])
 const painted=[],pair=mixer({paint:(_,deck)=>painted.push(deck)})
 pair.configure(selected.graph,true)
 pair.draw({},selected.routes)
 assert.deepEqual(painted,['a'])
 assert.equal(pair.gain('a',selected.routes),1)
 assert.equal(pair.gain('b',selected.routes),0)
 const managed=make('standard')
 managed.channels.reverse()
 await prepareInitialMixer(managed,{prepare,unavailable},s=>selected=s)
 assert.equal(loaded.length,3)
 assert.deepEqual(selected.routes,managed.channels.map(c=>c.deck))
})
