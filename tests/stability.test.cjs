const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createControls}=require('../desktop/base/controls.mjs')
const {createMapping,decodeMessage}=require('../desktop/base/midi-map.mjs')
const {midiHub}=require('../desktop/base/input.mjs')
const {createTempo}=require('../desktop/base/tempo.mjs')
const {defaults,resize}=require('../desktop/base/graph.mjs')
const path='/vj/set/fx/black'
const binding={input:'pad',code:'CH1 Note 60',path,mode:'hold'}
test('modulation composes in insertion order and releases to the latest base',async t=>{
 const {controls,state}=await fixture(t)
 const key='/vj/set/fx/blur',ac=new AbortController()
 const off=controls.modulate(key,'multiply',.5,ac.signal)
 controls.modulate(key,'add',.125,ac.signal)
 await controls.dispatch(key,.75)
 assert.equal(state.fx.blur,8)
 off();off()
 assert.equal(state.fx.blur,14)
 ac.abort()
 assert.equal(state.fx.blur,12)
 assert.equal(controls.inspect(key),null)
})
async function fixture(t,rows=[binding]){
 const input={id:'pad'},calls=[],state={graph:defaults(),deck:{},fx:{black:false,blur:4}}
 const controls=createControls(()=>state,async(op,value)=>{calls.push([op,value]);if(op==='fx')Object.assign(state.fx,value)},{}).api
 const mapping=createMapping({midi:{...midiHub(),connect:async()=>({inputs:new Map([['pad',input]])})},
  controls,ready:()=>true,notice:assert.fail})
 mapping.configure(rows)
 await mapping.connect()
 t.after(()=>mapping.disconnect())
 return {controls,calls,state,mapping,emit:(...data)=>input.onmidimessage({data})}
}
test('releasing blackout respects later manual writes, including identical values',async t=>{
 const {controls,state,emit}=await fixture(t)
 emit(144,60,100)
 await controls.dispatch(path,true)
 emit(128,60,0)
 assert.equal(state.fx.black,true)
 emit(144,60,100)
 await controls.dispatch(path,false)
 assert.equal(state.fx.black,true)
 emit(128,60,0)
 assert.equal(state.fx.black,false)
})
test('Program Change is a distinct pulse even below 64 or repeated',async t=>{
 const {calls,emit}=await fixture(t,[{...binding,code:'CH1 Program 2',mode:'press',path:'/vj/cmd/deck/a/play'}])
 emit(192,1);emit(192,2);emit(192,2);emit(192,70)
 assert.equal(decodeMessage([192,70]).code,'CH1 Program 70')
 assert.deepEqual(calls,[['start',null],['start',null]])
})
test('removed decks lose direct mappings and LED bindings before ID reuse',()=>{
 const graph=resize(defaults(),3)
 graph.mappings=[binding,{...binding,path:'/vj/cmd/deck/c/play'},{path:'/vj/set/deck/c/position',output:{}}]
 const smaller=resize(graph,2)
 assert.deepEqual(resize(smaller,3).mappings,[binding])
 assert.equal(graph.mappings.length,3)
})
test('Clock requires a measured beat after connecting and reacquiring',t=>{
 let now=0,receive
 const clock=createTempo({access:{inputs:new Map([['in',{}]])},subscribe:fn=>{receive=fn;return ()=>{}}},()=>now)
 t.after(clock.dispose)
 clock.api.ports('in')
 const pulse=()=>receive('in',[248],now)
 pulse()
 assert.equal(clock.api.read().synced,false)
 for(let i=0;i<24;i++){now+=25;pulse()}
 assert.equal(clock.api.read().synced,true)
 now+=1500;pulse()
 assert.equal(clock.api.read().synced,false)
 assert.equal(clock.api.read().bpm,100)
})
