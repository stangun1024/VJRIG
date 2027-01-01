const {test}=require('node:test')
const assert=require('node:assert/strict')
const mask=import('../Samples/video-spectrum/mask.mjs')
const panel=import('../Samples/video-spectrum/panel.mjs')

function frame(bin=1){
 const spectrum=new Float32Array(512)
 if(bin!==null)spectrum[bin]=.05
 return {source:'deck:a',sampleRate:48000,fftSize:1024,spectrum}
}

test('spectrum resolves low to high bins and decays with time, resetting on source change',async()=>{
 const {envelope,defaults,counts}=await mask
 for(const bands of counts){
  const meter=envelope(),settings={...defaults,bands}
  const first=meter(frame(),settings,0)
  const peak=first[0]
  assert.equal(first.length,bands)
  assert(peak>0&&first.slice(1).every(x=>x===0))
  const later=meter(frame(341),settings,defaults.release)
  assert(Math.abs(later[0]-peak/Math.E)<1e-6)
  assert(later.at(-1)>0)
  const silent=meter({...frame(null),source:'master'},settings,500)
  assert(silent.every(x=>x===0))
 }
})

function fixture(){
 const rects=[],draws=[]
 let depth=0,flipped=false
 const stack=[]
 const target={canvas:{width:800,height:450},
  save(){stack.push(flipped);depth++},restore(){flipped=stack.pop();depth--},
  beginPath(){},rect(...box){rects.push(box)},clip(){},translate(){},scale(x,y){if(y<0)flipped=!flipped}}
 const inputs={in:{drawTo(t){assert.equal(t,target);draws.push(flipped)}}}
 return {target,inputs,draws,rects,get depth(){return depth}}
}

test('missing analysis and stopped masks pass video through, reconnect ramps from full frame',async()=>{
 const {activate}=await mask
 let input=null,enabled=true
 const render=activate({audio:{read:()=>input,result:k=>k==='vj.spectrum.enabled'?enabled:undefined}}).create()
 const at=nowMs=>{const f=fixture();render({...f,nowMs});assert.equal(f.depth,0);assert.deepEqual(f.draws,[false]);return f.rects}
 assert.deepEqual(at(0),[])
 input=frame()
 assert(at(10).every(r=>r[3]===450))
 assert.equal(at(400)[1][3],0)
 input=null
 assert.deepEqual(at(410),[])
 input=frame()
 assert(at(420).every(r=>r[3]===450))
 enabled=false
 assert.deepEqual(at(430),[])
})

test('mirror reflects opposite halves of the source without leaking transforms',async()=>{
 const {drawMask,defaults}=await mask
 for(const flip of [false,true]){
  const f=fixture()
  drawMask(f.target,f.inputs.in,[.5,1],{...defaults,mirror:true,flip})
  assert.equal(f.rects[0][1],112.5)
  assert.equal(f.rects[0][3],225)
  assert.deepEqual(f.draws,[flip,!flip])
  assert.equal(f.depth,0)
 }
})

test('seven controls publish on connection, survive audio reset and stop on disposal',async()=>{
 const {serviceFactory}=await panel
 const controls=new Map(),published=new Map()
 let onFrame,signal
 const sdk={
  controls:{register(control,s){controls.set(control.path.split('/').at(-1),control);signal=s}},
  audio:{read:()=>null,subscribe(fn){onFrame=fn},publish(k,v){published.set(k,v)}}
 }
 const service=serviceFactory(sdk,{},'test',()=>{})
 assert.equal(controls.size,7)
 controls.get('enabled').run(true)
 assert.equal(published.size,0)
 onFrame(frame())
 assert.equal(published.get('vj.spectrum.enabled'),true)
 controls.get('bands').run(1)
 controls.get('gain').run(.5)
 controls.get('mirror').run(true)
 assert.equal(controls.get('gain').read(),.5)
 assert.equal(published.get('vj.spectrum.bands'),64)
 onFrame(null);published.clear();onFrame(frame())
 assert.equal(published.get('vj.spectrum.mirror'),true)
 assert.equal(published.get('vj.spectrum.enabled'),true)
 service.dispose()
 assert(signal.aborted)
 assert.equal(published.get('vj.spectrum.enabled'),false)
})
