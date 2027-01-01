const {test}=require('node:test')
const assert=require('node:assert/strict')
const {components}=require('../desktop/base/components.mjs')
const {createControls}=require('../desktop/base/controls.mjs')
test('individual FX publishes effective values across saved edits and live overrides',()=>{
 const state=(light,live)=>({fx:{},graph:{decks:[],video:{nodes:[
  {id:'side',addon:'video.fx',settings:{light}}
 ]}},moduleValues:live==null?{}:{'node:side':{light:live}}})
 let current=state(100)
 const {api,sync}=createControls(()=>current),values=[]
 api.subscribe('/vj/state/fx/side/light',v=>values.push(v))
 function update(next){const prev=current;current=next;sync(next,prev)}
 update(state(140))
 assert.equal(api.read('/vj/set/fx/side/light'),.7)
 assert.deepEqual(values,[140])
 update(state(140))
 update(state(140,80))
 update(state(110,80))
 update(state(110))
 assert.deepEqual(values,[140,80,110])
})
test('onAir is observable and position follows the same needle lock as the waveform',async()=>{
 const deck={id:1,duration:10,onAir:true,lock:true}
 const state={deck:{a:deck},graph:{decks:['a']},fx:{}},events=[],calls=[]
 const {api,sync}=createControls(()=>state,(...args)=>calls.push(args),{})
 api.subscribe('/vj/state/deck/a/onAir',v=>events.push(v))
 sync(state,{...state,deck:{a:{...deck,onAir:false}}})
 assert.deepEqual(events,[true])
 await assert.rejects(api.dispatch('/vj/set/deck/a/position',.5),/ニードルロック/)
 deck.lock=false
 await api.dispatch('/vj/set/deck/a/position',.5)
 assert.deepEqual(calls,[['seek',5,'a']])
})
test('control addresses split play and toggle, subscribe only on changes and release custom endpoints',async()=>{
 const state={graph:require('../desktop/base/graph.mjs').defaults(),deck:{a:{playing:false,id:1}},fx:{blur:0}}
 const commands=[],events=[]
 const {api,sync}=createControls(()=>state,(...a)=>commands.push(a),{})
 const ac=new AbortController()
 api.subscribe('/vj/event/deck/a/started',id=>events.push(id),ac.signal)
 await api.dispatch('/vj/cmd/deck/a/play')
 await api.dispatch('/vj/cmd/deck/a/toggle')
 await api.dispatch('/vj/set/fx/blur',.5)
 assert.deepEqual(commands,[['start',null,'a'],['play',null,'a'],['fx',{on:true,blur:8},'node:master']])
 await assert.rejects(api.dispatch('/vj/set/fx/blur',2))
 const playing={...state,deck:{a:{id:1,playing:true}}}
 sync(playing,state);sync(playing,playing)
 const spec={path:'/vj/cmd/plugin/test/pulse',title:'Pulse',kind:'trigger',run:()=>events.push('test')}
 api.register(spec,ac.signal)
 assert.throws(()=>api.register(spec))
 await api.dispatch(spec.path)
 ac.abort()
 sync(playing,state)
 await assert.rejects(api.dispatch(spec.path))
 assert.deepEqual(events,[1,'test'])
})
test('control graph delivers repeated events, folds identical signals and cancels subscriptions',()=>{
 const event={type:'event',contract:'beat'}, signal={type:'signal',contract:'normalized'}
 const ac=new AbortController(),events=[],values=[]
 const g=components.connect({version:1,nodes:[{id:'src',outputs:{pulse:event}},
 {id:'convert',inputs:{beat:event},outputs:{value:signal}},{id:'sink',inputs:{level:signal}}],
 links:[{from:'src.pulse',to:'convert.beat'},{from:'convert.value',to:'sink.level'}]},
 {convert:(key,v)=>{events.push(v);return {value:v}},sink:(key,v)=>{values.push(v)}},ac.signal)
 g.send('src.pulse',.5);g.send('src.pulse',.5)
 assert.deepEqual(events,[.5,.5]);assert.deepEqual(values,[.5])
 assert.throws(()=>g.send('src.pulse',2),/制御値/)
 ac.abort();g.send('src.pulse',.1)
 assert.equal(values.length,1)
})
