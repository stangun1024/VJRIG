const {test}=require('node:test')
const assert=require('node:assert/strict')

test('MATRIX 6 normalizes program gain within each bus before fading',async()=>{
 const {activate}=await import('../desktop/addons/matrix-six/mixer.mjs')
 const {indices,freshRow}=await import('../desktop/addons/matrix-six/model.mjs')
 const inputs=[...'abcdef'],loaded=new Set(inputs)
 const mixer=activate({source:d=>loaded.has(d)})
 const rows=indices.map(()=>freshRow(0))
 const set=(cross,master=100)=>mixer['matrix.set']({rows,cross,master})
 const gains=()=>inputs.map(d=>mixer.gain(d,inputs))
 mixer.mix(37)
 set(null)
 assert.deepEqual(gains(),inputs.map(()=>1/6))
 set(0)
 assert.deepEqual(gains(),[1/3,1/3,1/3,0,0,0])
 set(100)
 assert.deepEqual(gains(),[0,0,0,1/3,1/3,1/3])
 rows[0].mute=true
 rows[1].opacity=25
 loaded.delete('c')
 set(25,80)
 assert.ok(Math.abs(mixer.gain('b',inputs)-.15)<1e-10)
 assert.ok(Math.abs(mixer.gain('d',inputs)-.2/3)<1e-10)
 assert.equal(mixer.gain('a',inputs),0)
 assert.equal(mixer.value,37)
 assert.throws(()=>set(101))
 assert.throws(()=>set(NaN))
 set(100)
 assert.equal(mixer.gain('b',inputs.slice(0,3)),.25)
})

test('MATRIX 6 distinguishes frozen output, standby, blackout and additional layers',async()=>{
 const {monitorStatus,freshRow,mixedRows,crossPosition,indices}=await import('../desktop/addons/matrix-six/model.mjs')
 const data={rows:indices.map(freshRow),groups:[false,false,false],master:100,ab:true,cross:0}
 const deck={id:1,onAir:true,rate:1,playing:false}
 const state=(i,black=false)=>monitorStatus(data,mixedRows(data,6),i,deck,black,false,crossPosition(data,6))
 assert.equal(state(0).status,'ON AIR')
 assert.equal(state(0).transport,'停止')
 assert.equal(state(3).status,'別レイヤー')
 deck.onAir=false
 deck.playing=true
 assert.equal(state(3).status,'B 待機')
 assert.equal(state(3).transport,'再生')
 data.groups[1]=true
 assert.equal(state(3).status,'4–6段 M')
 assert.equal(state(3,true).status,'暗転')
 assert.equal(crossPosition(data,3),null)
 assert.equal(crossPosition(data,4),0)
})

test('flash overrides only visual opacity and respects solo, mute and A/B',async()=>{
 const {activate}=await import('../desktop/addons/matrix-six/mixer.mjs')
 const {indices,freshRow}=await import('../desktop/addons/matrix-six/model.mjs')
 const mixer=activate({source:()=>true}),inputs=[...'abcdef'],rows=indices.map(freshRow)
 const configure=(cross=null)=>mixer['matrix.set']({rows,cross,master:100})
 rows[0].opacity=35
 configure()
 const gains=()=>inputs.map(d=>mixer.gain(d,inputs))
 const before=gains()
 mixer['matrix.hold'](['flash.0','blur','kick'])
 assert.deepEqual(gains(),before)
 rows[0].opacity=0;configure()
 assert.equal(mixer.onAir('a',inputs),true)
 assert.equal(mixer.gain('a',inputs),0)
 configure(100);assert.equal(mixer.onAir('a',inputs),false)
 rows[1].solo=true;configure();assert.equal(mixer.onAir('a',inputs),false)
 rows[1].solo=false;rows[0].mute=true;configure();assert.equal(mixer.onAir('a',inputs),false)
 rows[0].mute=false;configure();mixer['matrix.hold']([])
 assert.equal(mixer.onAir('a',inputs),false)
})

test('late image loads cannot replace a hidden logo and failed loads preserve output',async()=>{
 const {createLive,logoSettings}=await import('../desktop/addons/matrix-six/live.mjs')
 let finish,now=0
 const live=createLive(async id=>{
  if(id===2)throw Error('offline')
  if(id===3)return new Promise(resolve=>{finish=resolve})
  return {naturalWidth:10,naturalHeight:10}
 },()=>now)
 const show=id=>live.logo({op:'show',id})
 await show(1)
 await assert.rejects(show(2),/offline/)
 assert.equal(live.snapshot().logo.assetId,1)
 const pending=show(3)
 await live.logo({op:'hide'})
 finish({})
 assert.equal(await pending,false)
 assert.equal(live.snapshot().logo.assetId,null)
 live.hold(['invert','mirror','flash.2'])
 now=1200;live.advance()
 assert.deepEqual(live.snapshot().fx,{})
 assert.deepEqual(logoSettings({ids:[1,1,-2],size:0,opacity:200}),{ids:[1],selected:1,size:1,opacity:100,x:96,y:6})
})
