const {test}=require('node:test')
const assert=require('node:assert/strict')
const {compileVideo,bindVideo}=require('../desktop/base/video-graph.mjs')
test('two-input blend preserves color and applies opacity only to the second image',()=>{
 const {activate}=require('../desktop/addons/video.mjs')
 const calls=[],target={globalAlpha:1}
 const image={drawTo:ctx=>calls.push([ctx.filter,ctx.globalAlpha])}
 activate().create({amount:25})({target,inputs:{in:image,over:image}})
 assert.deepEqual(calls,[['none',1],['none',.25]])
})
const defs=[{id:'custom',kind:'video',input:['in']}]
test('failed resize releases the previous surface once and stops only that processor',()=>{
 const g=graph(),released=[],errors=[],source={width:640,height:480}
 g.video.nodes[0].resolution='auto'
 const ctx={canvas:{...source},clearRect(){},save(){},restore(){}}
 const video=bindVideo(g,defs,{
  addons:new Map([['custom',{create:()=>()=>true}]]),source:()=>source,
  allocate(w){if(w!==640)throw Error('allocation');return ctx},
  release:c=>released.push(c),notice:e=>errors.push(e)
 })
 video.begin(1,0)
 assert.equal(video.read('node:f.out'),ctx.canvas)
 source.width=800
 for(const frame of [2,3]){
  video.begin(frame,frame*16)
  assert.equal(video.read('node:f.out'),null)
  assert.equal(video.read('deck:a.out'),source)
 }
 video.dispose()
 assert.deepEqual(released,[ctx])
 assert.equal(errors.length,1)
 assert.match(errors[0],/allocation/)
})
const graph=()=>({decks:['a'],disabled:[],layers:[{id:'1',addon:'route'},{id:'2',addon:'route'}],
 video:{version:1,nodes:[{id:'f',addon:'custom'}],links:[{from:'deck:a.out',to:'node:f.in'},{from:'node:f.out',to:'layer:1.in'},{from:'node:f.out',to:'layer:2.in'}]}})
test('implicit PROGRAM dependency detects feedback, permits MIX; missing plugin retains wires',()=>{
 const g=graph()
 g.video.links[0].from='program.out'
 assert.throws(()=>compileVideo(g,defs),/循環/)
 g.video.links[0].from='mix.out'
 assert.ok(compileVideo(g,defs).plan.order.includes('program'))
 const bad=bindVideo(g,[],{addons:new Map()})
 assert.deepEqual(bad.missing,['node:f'])
 assert.equal(bad.read('node:f.out'),null)
 g.video.links.push(g.video.links[0])
 assert.throws(()=>compileVideo(g,defs),/二重/)
})
test('routing shares a frame across monitor and layers, expires handles and isolates failures',()=>{
 const g=graph()
 let draw=0,old,available=true,fail=false
 const errors=[]
 const target={canvas:{width:64,height:64},clearRect(){},save(){},restore(){},drawImage(){}}
 const nodes=new Map([['custom',{create:()=>({inputs,target})=>{
  old=inputs.in;draw++;old.drawTo(target);if(fail)throw Error('test')
 }}]])
 const env={allocate:()=>target,source:()=>available?target.canvas:null,addons:nodes,notice:e=>errors.push(e)}
 const v=bindVideo(g,defs,env)
 v.begin(1,0)
 const settings={x:0,y:0,width:64,height:64,opacity:100}
 for(const layer of v.layers.values()){
  assert.ok(layer.onAir('a',settings))
  layer.draw(target,settings)
 }
 assert.equal(v.read('node:f.out'),target.canvas)
 assert.equal(draw,1)
 assert.throws(()=>old.drawTo(target),/期限/)
 available=false;v.begin(2,10)
 assert.equal(v.read('node:f.out'),null)
 available=true;fail=true
 for(let i=3;i<5;i++){v.begin(i,20);assert.equal(v.read('node:f.out'),null)}
 assert.equal(errors.length,1)
 assert.equal(v.read('deck:a.out'),target.canvas)
})
