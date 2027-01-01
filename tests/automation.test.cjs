const test=require('node:test'),assert=require('node:assert/strict')
test('optional Audio Reactive archive matches the SDK sources',async()=>{
 const {folder,unpack,fingerprint}=require('../desktop/packages/archive.cjs')
 const path='Samples/audio-reactive'
 const packed=await unpack(await require('node:fs/promises').readFile(path+'.zip'))
 assert.equal(fingerprint(packed),fingerprint(await folder(path)))
})
test('bands, pulse, scoped modulation and signal reset',async()=>{
 const {level}=await import('../Samples/audio-reactive/main.mjs')
 const {pulse}=await import('../desktop/addons/automation/generator.mjs')
 const spectrum=new Float32Array(512)
 spectrum[2]=.5;spectrum[120]=.25
 const frame={spectrum,fftSize:1024,sampleRate:48000}
 assert.equal(level(frame,'bass'),.5);assert.equal(level(frame,'high'),.25)
 assert.equal(level(null,'mid'),null)
 assert.deepEqual([0,.1,.5,1].map(t=>pulse(t,1,.2)),[1,1,0,1])
 const {createBoard}=await import('../desktop/base/board.mjs')
 const {api}=createBoard(),events=[]
 api.subscribe('signal:beat',s=>events.push(s?.value))
 api.signal('beat',1);api.signal('beat',1);api.signal('beat',null)
 assert.deepEqual(events,[undefined,1,undefined])
 const {createParameters}=await import('../desktop/base/parameters.mjs')
 const calls=[],params=createParameters(()=>({kind:'normalized',read:()=>.1,run:v=>calls.push(v)}),assert.fail,()=>.1)
 const end=params.modulate('/vj/set/fx/light','replace',.2)
 end.update(.4);end();end.update(.5)
 assert.deepEqual(calls,[.2,.4,.1])
})
test('automation accepts named signals, ignores the initial value and releases subscriptions',async()=>{
 const {automation,triggerSource}=await import('../desktop/addons/automation/runtime.mjs')
 const {api:board}=(await import('../desktop/base/board.mjs')).createBoard()
 assert.deepEqual(triggerSource({trigger:'reactive'}),{mode:'signal',name:'reactive'})
 const settings={trigger:'signal',signalName:'example.bass',threshold:70,length:1,row0:'{"type":"macro","path":"go"}'}
 let runs=0
 const service=automation({board,inputReady:()=>true,notice:assert.fail,clock:{read:()=>({beat:0})},
  controls:{kind:()=> 'trigger',register:()=>()=>{},dispatch:()=>runs++}},settings,'test',()=>{})
 board.signal('example.bass',1)
 service.arm()
 board.signal('example.bass',.8)
 board.signal('example.bass',.69)
 board.signal('beat',1)
 assert.equal(runs,0)
 board.signal('example.bass',.7)
 await Promise.resolve()
 board.signal('example.bass',1)
 assert.equal(runs,1)
 service.stop()
 board.signal('example.bass',0);board.signal('example.bass',1)
 assert.equal(runs,1)
 settings.signalName='bad:name'
 assert.throws(service.arm,/信号名/)
 assert.equal(service.armed,false)
 service.dispose()
})
test('Macro, Sequencer, seconds vs beats and final values when ticks are late',async()=>{
 const {compile,advance}=await import('../desktop/addons/automation/player.mjs')
 const controls={kind:k=>k==='go'?'trigger':'normalized'}
 const plan=compile([{type:'macro',path:'go'},{type:'step',path:'go',at:2,every:1,count:4},
  {type:'ramp',at:0,path:'light',from:.25,value:.75,duration:2,seconds:true}],controls)
 assert.deepEqual(advance(plan,0,0),[['go',undefined],['light',.25]])
 assert.deepEqual(advance(plan,2,1),[['go',undefined],['light',.5]])
 assert.deepEqual(advance(plan,8,4),[['go',undefined],['light',.75]])
 assert.deepEqual(advance(plan,9,5),[])
 assert.throws(()=>compile([{type:'macro',path:'/vj/cmd/plugin/automation/abc',value:1}],controls))
 assert.throws(()=>compile([{type:'step',path:'go',at:0,count:20,every:0}],controls))
})
test('stop cancels pending actions, retrigger does not overlap',async()=>{
 const {player}=await import('../desktop/addons/automation/player.mjs')
 const task=Promise.withResolvers(),rows=Array(2).fill({type:'macro',path:'go'})
 let sent=0
 const p=player({clock:{read:()=>({beat:2})},controls:{kind:()=> 'trigger',dispatch:()=>{sent++;return task.promise}}},assert.fail,()=>{})
 const before=p.start(rows);p.start(rows);p.stop();task.resolve();await before
 assert.equal(sent,1)
})

// Use the real control registry and board with a deterministic beat clock.
function macroRig(rows){
 const {createControls}=require('../desktop/base/controls.mjs')
 const {automation}=require('../desktop/addons/automation/runtime.mjs')
 const state={graph:require('../desktop/base/graph.mjs').defaults(),fx:{on:true,light:84,invert:true,mirror:false}}
 const calls=[]
 const {api:controls}=createControls(()=>state,(op,patch)=>{
  calls.push(op)
  if(op==='fx')Object.assign(state.fx,patch)
 },{},assert.fail)
 const settings={length:rows.length}
 rows.forEach((row,i)=>settings['row'+i]=JSON.stringify({type:'macro',...row}))
 const clock={beat:0,bpm:120},board=require('../desktop/base/board.mjs').createBoard().api
 const service=automation({controls,board,inputReady:()=>true,notice:assert.fail,clock:{read:()=>clock}},settings,'macro',()=>{})
 return {controls,service,fx:state.fx,calls,clock,settings,board}
}
const invert='/vj/set/fx/invert',light='/vj/set/fx/light',go='/vj/cmd/deck/a/play'
const drain=()=>new Promise(resolve=>setImmediate(resolve))
test('Gate restores selected Macro values, including OFF and bypass, while Trigger keeps changes',async()=>{
 const {controls,service,fx,calls}=macroRig([
  {path:invert,value:false,restore:true},
  {path:light,value:.9,restore:true},
  {path:'/vj/set/fx/mirror',value:true,restore:false},
  {path:go,restore:true}
 ])
 fx.on=false
 await controls.dispatch(service.gatePath,true)
 assert.equal(controls.read(service.gatePath),true)
 assert.deepEqual(fx,{on:true,invert:false,light:180,mirror:true})
 await controls.dispatch(service.gatePath,true)
 assert.equal(calls.filter(op=>op==='start').length,1)
 await controls.dispatch(service.gatePath,false)
 assert.deepEqual(fx,{on:false,invert:true,light:84,mirror:true})
 await controls.dispatch(service.path)
 assert.equal(fx.light,180)
 assert.equal(fx.invert,false)
 service.dispose()
 assert.equal(controls.kind(service.gatePath),undefined)
})
test('Gate owners, user edits and old Macro rows survive another override',async()=>{
 const {controls,service,fx}=macroRig([{path:light,value:.9,restore:true},{path:'/vj/set/fx/mirror',value:true}])
 const other=new AbortController()
 await service.setGate(true)
 await controls.temporary(light,.2,other.signal)
 assert.equal(fx.light,40)
 other.abort()
 assert.equal(fx.light,180)
 await controls.dispatch(light,.65)
 service.stop()
 assert.equal(fx.light,130)
 assert.equal(fx.mirror,true)
 assert.equal(controls.inspect(light),null)
})
test('MIDI Hold, Toggle and input disconnect use the boolean Gate',async()=>{
 const {midiHub}=require('../desktop/base/input.mjs')
 const {createMapping}=require('../desktop/base/midi-map.mjs')
 const {controls,service,fx}=macroRig([{path:invert,value:false,restore:true}])
 const pad={id:'pad'},access={inputs:new Map([['pad',pad]])}
 const map=createMapping({controls,midi:{...midiHub(),connect:async()=>access},ready:()=>true,notice:assert.fail})
 map.configure(['hold','hold','toggle'].map((mode,i)=>({input:pad.id,path:service.gatePath,code:'CH1 Note '+i,mode})))
 await map.connect()
 const hit=async (...data)=>{pad.onmidimessage({data});await drain()}
 await hit(144,0,100);await hit(144,1,100)
 assert.equal(fx.invert,false)
 await hit(144,0,0)
 assert.equal(fx.invert,false)
 await hit(128,1,80)
 assert.equal(fx.invert,true)
 await hit(144,2,100);await hit(128,2,0)
 assert.equal(fx.invert,false)
 await hit(144,2,100);await hit(128,2,0)
 assert.equal(fx.invert,true)
 await hit(144,1,100)
 assert.equal(fx.invert,false)
 pad.state='disconnected';access.onstatechange({port:pad})
 assert.equal(fx.invert,true)
 map.disconnect()
})
test('signal Gate ignores initial high and releases on signal removal',async()=>{
 const {service,settings,board,fx}=macroRig([{path:invert,value:false,restore:true}])
 Object.assign(settings,{trigger:'signal',signalName:'bass',signalMode:'gate'})
 board.signal('bass',1);service.arm()
 assert.equal(service.gated,false)
 board.signal('bass',0);board.signal('bass',.5)
 await drain()
 assert.equal(fx.invert,false)
 board.signal('bass',null)
 assert.equal(fx.invert,true)
 assert.equal(service.armed,true)
 service.stop()
})
test('Gate cancels queued starts, repeats on the eighth beat and stops immediately',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const {service,clock,settings,calls}=macroRig([{type:'step',path:go,at:0,every:1,count:8}])
 const advance=async beat=>{clock.beat=beat;t.mock.timers.tick(20);await drain()}
 settings.quantize=4;clock.beat=2.5
 await service.setGate(true)
 assert.equal(service.frame.remaining,1.5)
 service.setGate(false)
 await advance(4)
 assert.equal(calls.length,0)
 clock.beat=4.1
 await service.setGate(true)
 for(let beat=8;beat<16;beat++)await advance(beat)
 assert.equal(calls.length,8)
 await advance(16)
 assert.equal(service.frame.cycle,2)
 assert.equal(calls.length,9)
 service.setGate(false)
 await advance(17)
 assert.equal(calls.length,9)
})
test('one shot ignores repeats, Retrigger waits for the next beat without overlapping',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const {service,clock,settings,calls}=macroRig([{type:'step',path:go,at:0,every:2,count:4}])
 await service.start()
 clock.beat=.3;await service.start()
 assert.equal(calls.length,1)
 settings.retrigger=true;settings.quantize=1
 await service.start()
 clock.beat=.75;t.mock.timers.tick(20);await drain()
 assert.equal(service.frame.remaining,.25)
 assert.equal(service.progress,.75)
 clock.beat=1;t.mock.timers.tick(20);await drain()
 assert.equal(calls.length,2)
 clock.beat=2;t.mock.timers.tick(20);await drain()
 assert.equal(calls.length,2)
 settings.quantize=0
 await service.start()
 assert.equal(calls.length,3)
 service.stop()
})
test('rapid re-press reads the pending restoration before the engine replies',async()=>{
 const {controls}=macroRig([])
 const path='/vj/set/plugin/test/amount',pending=Promise.withResolvers()
 let visible=.3
 controls.register({path,title:'Amount',kind:'normalized',read:()=>visible,run:async v=>{
  if(v===.3)await pending.promise
  visible=v
 }})
 const first=new AbortController(),second=new AbortController()
 await controls.temporary(path,.9,first.signal)
 first.abort()
 await controls.temporary(path,.7,second.signal)
 assert.equal(controls.inspect(path).base,.3)
 second.abort();pending.resolve();await drain()
 assert.equal(visible,.3)
})
test('page copies keep both Trigger and Gate tied to the copied Automation',()=>{
 const {copyTree}=require('../desktop/base/pages.mjs')
 const {item,leaf}=require('../desktop/base/layout-tree.mjs')
 const automation=item('dock.automation')
 const keys=id=>({key0:'/vj/cmd/plugin/automation/'+id,key1:'/vj/set/plugin/automation/'+id})
 const {tabs}=copyTree(leaf(automation,item('dock.streamdeck',keys(automation.id))))
 assert.notEqual(tabs[0].id,automation.id)
 assert.deepEqual(tabs[1].settings,keys(tabs[0].id))
})
test('Gate loops leave temporary macros active and retain a delayed ramp endpoint',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const {clock,service,fx,controls}=macroRig([{path:invert,value:false,restore:true},
  {type:'ramp',path:light,at:1,from:.1,value:.8,duration:1}])
 await service.setGate(true)
 clock.beat=1;t.mock.timers.tick(20);await drain()
 assert.equal(fx.light,20)
 clock.beat=2;t.mock.timers.tick(20);await drain()
 assert.equal(fx.light,160)
 assert.equal(controls.inspect(invert).holds,1)
 service.stop()
 assert.equal(fx.invert,true)
})
