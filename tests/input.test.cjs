const test=require('node:test')
const assert=require('node:assert/strict')
const input=import('../desktop/base/input.mjs')
const protection=import('../desktop/base/protection.mjs')

test('shortcut labels and commands follow the current control pair and available operations',async()=>{
 const {shortcuts}=await input
 const keys=shortcuts({inputs:['d','h'],fade:true,columns:3,cues:true,search:true})
 assert.equal(keys.get('a').value,'d')
 assert.equal(keys.get('w').value,'h')
 assert.equal(keys.get('3').value,2)
 assert.equal(keys.get(' ').action,'cut')
 assert.equal(keys.get('enter').action,'auto')
 assert.equal(keys.get('ctrl+z').action,'undoCue')
 assert.ok(!keys.has('4'))
 const single=shortcuts({inputs:['a'],fade:false,columns:0})
 for(const key of ['b','w','1','enter',' ','/','ctrl+z'])assert.ok(!single.has(key))
})

test('one MIDI port distributes messages once and unmount preserves the other receiver',async()=>{
 const {midiHub,decodeMidi}=await input
 const hub=midiHub(),port={},events=[]
 const off=hub.input(port,e=>events.push(decodeMidi(e).standard))
 const detach=hub.input(port,e=>{
  const m=decodeMidi(e)
  if(m.down){events.push(m.code);return true}
 },1)
 port.onmidimessage({data:[145,23,90]})
 port.onmidimessage({data:[129,23,100]})
 assert.deepEqual(events,['CH2 Note 23','Ch 2 Note 23'])
 detach()
 port.onmidimessage({data:[176,7,64]})
 assert.equal(events.at(-1),'Ch 1 CC 7')
 off()
 assert.equal(port.onmidimessage,null)
 assert.equal(decodeMidi({data:[144,23,0]}).down,false)
 assert.equal(decodeMidi({data:[248]}),undefined)
})

test('guard distinguishes a routed empty deck from standby and an empty stage',async()=>{
 const {protectLoad,outputImpact}=await protection
 const deck={a:{id:7,onAir:true},b:{id:0,routed:false},c:{id:0,routed:true}}
 assert.ok(protectLoad(deck,'a',false))
 assert.ok(protectLoad(deck,'c',true))
 assert.ok(!protectLoad(deck,'b',true))
 assert.ok(!protectLoad({c:deck.c},'c',true))
 const state={deck,graph:{decks:['a','b','c'],inputs:['a','b'],layers:[]}}
 const changes=outputImpact(state,{...state.graph,decks:['a','b']},{workspace:true,previous:{audio:true}})
 assert.ok(changes.some(s=>s.includes('C を外します')))
 assert.ok(changes.some(s=>s.includes('本番音声')))
})

test('MIDI dispatch shares one decode, preserves Note Off velocity and expires after dispatch',async()=>{
 const {midiHub,eventMessage,decodeMidi}=await input
 const hub=midiHub(),port={},messages=[],legacy=[]
 const event={data:[129,7,100]}
 hub.input(port,e=>{messages.push(eventMessage(e));legacy.push(decodeMidi(e))})
 hub.input(port,e=>{messages.push(eventMessage(e))},2)
 port.onmidimessage(event)
 assert.equal(messages[0],messages[1])
 assert.equal(messages[0].raw,0)
 assert.deepEqual(legacy[0],{cc:false,down:false,value:100,code:'CH2 Note 7',standard:'Ch 2 Note 7'})
 event.data=[176,7,63]
 port.onmidimessage(event)
 assert.equal(messages[2],messages[3])
 assert.equal(messages[2].raw,63)
 assert.equal(legacy[1].down,false)
 assert.equal(decodeMidi({data:[176,7,64]}).down,true)
 assert.equal(decodeMidi({data:[224,127,127]}),undefined)
})
