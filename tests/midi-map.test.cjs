const {test}=require('node:test')
const assert=require('node:assert/strict')
const {midiHub}=require('../desktop/base/input.mjs')
const {createMapping,decodeMessage,feedbackBytes}=require('../desktop/base/midi-map.mjs')
test('fast MIDI toggles and relative ticks accumulate before engine acknowledgements',async()=>{
 const input={id:'dev'},calls=[]
 const controls={list:()=>[{path:'fx',kind:'boolean'},{path:'level',kind:'normalized'}],
  read:p=>p==='fx'?false:0,dispatch:async(p,v)=>calls.push([p,v])}
 const map=createMapping({midi:{...midiHub(),connect:async()=>({inputs:new Map([['dev',input]])})},
  ready:()=>true,controls,notice:assert.fail})
 map.configure([{input:'dev',path:'fx',code:'CH1 Note 1',mode:'toggle'},
  {input:'dev',path:'level',code:'CH1 CC 1',mode:'relative',step:.125}])
 await map.connect()
 for(const data of [[144,1,127],[144,1,0],[144,1,127],[176,1,1],[176,1,1],[176,1,127]])
  input.onmidimessage({data})
 assert.deepEqual(calls,[['fx',true],['fx',false],['level',.125],['level',.25],['level',.125]])
 map.disconnect()
})
test('MIDI learn, multi-owner holds, independent output, CC and disconnect cleanup',async t=>{
 const bytes=[],a={id:'a'},b={id:'b'},out={id:'out',send:v=>bytes.push(v)}
 const access={inputs:new Map([['a',a],['b',b]]),outputs:new Map([['out',out]])}
 const state={fx:false,level:0},controls={
  list:()=>[{path:'fx',kind:'boolean'},{path:'level',kind:'normalized'}],read:p=>state[p],dispatch:async(p,v)=>{state[p]=v}
 }
 const hub=midiHub(),m=createMapping({midi:{...hub,connect:async()=>access},controls,ready:()=>true,notice:assert.fail})
 const output={id:'out',type:'CC',channel:3,number:7,on:100,off:4,mode:'follow',threshold:.5}
 const row={path:'fx',input:'a',mode:'hold',code:'CH1 Note 36'}
 m.configure([{...row,output},{...row,input:'b'},{input:'a',code:'CH2 CC 2',path:'level',mode:'value',transform:{invert:true}}])
 await m.connect()
 assert.deepEqual(bytes,[[178,7,4]])
 let code=''
 m.learn('a',msg=>{code=msg.code})
 const hit=(port,n=100)=>port.onmidimessage({data:[144,36,n]})
 hit(a)
 assert.equal(code,row.code);assert.equal(state.fx,false)
 hit(a);hit(b);hit(a,0)
 assert.equal(state.fx,true)
 m.feedback();m.feedback()
 assert.deepEqual(bytes,[[178,7,4],[178,7,100]])
 b.state='disconnected';access.onstatechange({port:b})
 assert.equal(state.fx,false)
 a.onmidimessage({data:[177,2,30]});assert.equal(state.level,1-30/127)
 b.state='connected';access.onstatechange({port:b});assert.deepEqual(bytes.at(-1),[178,7,4])
 m.disconnect();assert.equal(a.onmidimessage,null)
 assert.equal(decodeMessage([224,127,127]).value,1)
 assert.deepEqual(feedbackBytes({...output,mode:'gate'},.4),[178,7,4])
})
test('SHIFT and delayed actions release safely when mapping loses focus',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const input={id:'dev'},calls=[]
 const map=createMapping({midi:{...midiHub(),connect:async()=>({inputs:new Map([['dev',input]])})},
 ready:()=>true,controls:{list:()=>[{path:'hit',kind:'trigger'}],dispatch:async p=>calls.push(p)}})
 const row=(n,mode,shift=false)=>({input:'dev',code:'CH1 Note '+n,path:'hit',mode,shift})
 map.configure([row(1,'shift'),row(2,'press',true),row(3,'long')])
 await map.connect()
 const down=n=>input.onmidimessage({data:[144,n,120]})
 down(2);assert.equal(calls.length,0)
 down(1);down(2);assert.equal(calls.length,1)
 map.reset();down(3);map.reset();t.mock.timers.tick(600)
 assert.equal(calls.length,1)
 down(3);t.mock.timers.tick(600);assert.equal(calls.length,2)
 map.disconnect()
})
