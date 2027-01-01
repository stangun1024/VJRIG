const {test}=require('node:test')
const assert=require('node:assert/strict')
const {previewEncoder,previewDecoder}=require('../desktop/base/preview-transfer.mjs')
const {engineReplies}=require('../desktop/base/engine-link.mjs')
const {restoreSnapshot,graphChanges,sameData}=require('../desktop/base/state-changes.mjs')

function image(last=255,width=1,height=1){
 const data=new Uint8ClampedArray(4*width*height)
 data[data.length-1]=last
 return {width,height,data}
}
function connection(limit){
 const encode=previewEncoder(limit),decode=previewDecoder(limit)
 return sources=>{
  const batch=encode(Object.keys(sources),id=>sources[id])
  const frames=structuredClone(batch.frames,{transfer:batch.buffers})
  return {...batch,frames:Object.fromEntries(decode(frames))}
 }
}

test('preview reuse requires matching dimensions and every RGBA byte after transfer',()=>{
 const send=connection(),original=image(255,2)
 const first=send({a:original})
 assert.equal(first.bytes,8)
 assert.equal(original.data.byteLength,0)
 const same=send({a:image(255,2)})
 assert.equal(same.reused,1)
 assert.equal(same.bytes,0)
 assert.equal(same.frames.a,first.frames.a)
 const changed=send({a:image(254,2)})
 assert.equal(changed.bytes,8)
 assert.equal(changed.frames.a.data.at(-1),254)
 assert.equal(first.frames.a.data.at(-1),255)
 assert.equal(send({a:image(254,2)}).reused,1)
 assert.equal(send({a:image(254,1,2)}).bytes,8)
})

test('both ends evict the least recently used source, retaining intermittent previews within budget',()=>{
 const send=connection(8)
 assert.equal(send({a:image(1),b:image(2)}).bytes,8)
 assert.equal(send({a:image(1),b:null}).reused,1)
 assert.equal(send({c:image(3)}).bytes,4)
 assert.equal(send({}).bytes,0)
 assert.equal(send({a:image(1)}).frames.a.data[3],1)
 assert.equal(send({b:image(2)}).bytes,4)
 assert.equal(send({a:image(1)}).reused,1)
 for(let i=0;i<2;i++)assert.equal(send({big:image(1,3)}).bytes,12)
 assert.equal(send({a:image(1),b:image(2)}).reused,2)
 assert.throws(()=>previewDecoder()([['unknown',null]]),/画像/)
})

test('graph baselines follow successful replies in port order and reset on reconnect',()=>{
 let graph={decks:['a']},fail=false
 const stats={graphs:0,polls:0,sent:0,reused:0,bytes:0},messages=[]
 const channel={postMessage(data,transfer){
  if(fail)throw Error('post')
  messages.push(structuredClone(data,{transfer}))
 }}
 const connect=()=>engineReplies(channel,()=>({graph}),id=>{
  if(id==='bad')throw Error('read')
  return image(graph.decks.length)
 },stats)
 const reply=connect(),poll={ids:['a']}
 reply(2,null,poll)
 reply(1,'late')
 reply(3,null,poll)
 assert.deepEqual(messages[0].state.graph,graph)
 assert.equal(Object.hasOwn(messages[1].state,'graph'),false)
 assert.equal(messages[2].frames[0][1],null)
 graph={decks:['a','b']}
 fail=true
 assert.throws(()=>reply(4,null,poll),/post/)
 fail=false
 reply(5,null,poll)
 assert.deepEqual(messages[3].state.graph,graph)
 assert.equal(messages[3].frames[0][1].data[3],2)
 assert.throws(()=>reply(6,null,{ids:['a','bad']}),/read/)
 reply(7,null,poll)
 assert.equal(messages[4].frames[0][1].data[3],2)
 connect()(8,null,poll)
 assert.deepEqual(messages[5].state.graph,graph)
 assert.equal(messages[5].frames[0][1].data[3],2)
 assert.deepEqual(stats,{graphs:3,polls:5,sent:4,reused:1,bytes:16})
})

test('snapshots preserve stable graph, audio and FX references while exposing live changes',()=>{
 const prev={graph:{},audio:{volume:1,outputs:['a','b']},fx:{black:false}}
 const next=restoreSnapshot({audio:{outputs:['a','b'],volume:1},fx:{black:true}},prev)
 assert.equal(next.graph,prev.graph)
 assert.equal(next.audio,prev.audio)
 assert.notEqual(next.fx,prev.fx)
 const update=restoreSnapshot({graph:{},audio:{volume:1,outputs:['b','a']},fx:{black:true}},next)
 assert.notEqual(update.graph,prev.graph)
 assert.notEqual(update.audio,prev.audio)
 assert.equal(update.fx,next.fx)
 assert.equal(sameData({a:undefined},{b:undefined}),false)
 assert.equal(sameData([],{}),false)
})

test('layout edits preserve live values, bindings, video and mixer unless their dependencies change',()=>{
 const base={layers:[],disabled:[],decks:['a','b'],inputs:['a','b'],mixer:'mixer'}
 const changes=(patch,workspace)=>Object.entries(graphChanges(base,{...structuredClone(base),...patch},workspace))
  .filter(([,changed])=>changed).map(([key])=>key)
 assert.deepEqual(changes({layouts:{standard:{}}}),[])
 assert.deepEqual(changes({layers:[{id:'a'}]}),['bindings','values','video'])
 assert.deepEqual(changes({disabled:['caption']}),['bindings','video'])
 assert.deepEqual(changes({video:{nodes:[]}}),['values','video'])
 assert.deepEqual(changes({decks:['a','b','c']}),['video'])
 assert.deepEqual(changes({inputs:['b','a']}),['inheritMix','mixer'])
 const four={...base,decks:['a','b','c','d']}
 assert.equal(graphChanges(four,{...four,inputs:['a','c']}).video,true)
 assert.deepEqual(changes({channels:[]}),['reset','video','mixer'])
 assert.deepEqual(changes({},{}),['reset','bindings','values','video','mixer'])
 const matrix={...base,channels:[{deck:'a'}],matrixSix:{ab:true}}
 assert.ok(graphChanges(matrix,base).video)
 assert.ok(graphChanges(matrix,{...matrix,matrixSix:{ab:false}}).mixer)
 assert.ok(graphChanges(matrix,{...matrix,channels:[{deck:'b'}]}).mixer)
})
