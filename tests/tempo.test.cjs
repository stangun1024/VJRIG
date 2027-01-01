const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createTempo}=require('../desktop/base/tempo.mjs')
test('tempo retains phase, beat reservations follow tempo, TAP resets and missing MIDI keeps rate',t=>{
 let time=0,input
 const out=[]
 const io={access:{inputs:new Map([['in',{}]]),outputs:new Map([['out',{}],['in',{}]])},
  subscribe(fn){input=fn;return ()=>{}},send:(...args)=>out.push(args)}
 const tempo=createTempo(io,()=>time),{api}=tempo
 t.after(tempo.dispose)
 const events=[]
 api.after(2,e=>events.push(e.beat))
 time=500;api.set(60)
 assert.equal(api.read().beat,1)
 time=1000;tempo.tick();assert.equal(events.length,0)
 time=1500;tempo.tick();assert.deepEqual(events,[2])
 api.tap();time+=500;api.tap();assert.equal(api.read().bpm,120)
 assert.throws(()=>api.ports('in','in'))
 api.ports('in','out')
 for(let i=0;i<=24;i++)input('in',[248],time+i*25)
 time+=600;tempo.tick()
 assert.equal(api.read().bpm,100);assert.ok(api.read().synced)
 assert.equal(out.length,1);assert.deepEqual(out[0].slice(0,2),['out',[248]])
 time+=2000
 assert.ok(!api.read().synced)
 assert.equal(api.read().bpm,100)
 api.after(1,()=>events.push('bad'))
 tempo.reset(90);time+=1000;tempo.tick()
 assert.equal(events.length,1)
})
