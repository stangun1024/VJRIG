const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let components
before(async()=>{
 ;({components}=await import('../desktop/base/components.mjs'))
})
const video={type:'video',contract:'canvas-sdr'}
const signal={type:'signal',contract:'normalized'}
const graph=(nodes,links=[])=>components.compile({version:1,nodes,links})
const link=(from,to)=>({from:from+'.out',to:to+'.in'})

test('mixed Component and all six port types, fan-out, optional inputs and stable plan',()=>{
 const types=['video','audio','signal','event','data','clock']
 assert.deepEqual(components.types,types)
 const ports=Object.fromEntries(types.map(type=>[type,{type,contract:'test-v1'}]))
 const nodes=[{id:'fx',inputs:{...ports,optional:{...signal,optional:true}},outputs:{out:video}},
  {id:'a',inputs:{in:video}},{id:'b',inputs:{in:video}},{id:'src',outputs:ports}]
 const links=types.map(type=>({from:'src.'+type,to:'fx.'+type}))
 links.push(link('fx','a'),link('fx','b'))
 const plan=graph(nodes,links)
 links[0].from='other.out'
 nodes[3].id='other'
 assert.deepEqual(plan.order,['src','fx','a','b'])
 assert.equal(plan.sourceOf('fx.video'),'src.video')
 assert.equal(plan.sourceOf('fx.optional'),null)
 assert.equal(plan.sourceOf('b.in'),'fx.out')
 assert.throws(()=>plan.sourceOf('fx.out'),/入力/)
 assert.throws(()=>plan.order.pop())
})
test('reject invalid declarations, connections and instantaneous cycles',()=>{
 const src={id:'src',outputs:{out:video}},sink={id:'dest',inputs:{in:video}}
 const edge=link('src','dest')
 assert.throws(()=>components.compile({version:2,nodes:[],links:[]}),/バージョン/)
 assert.throws(()=>graph([src,src]),/重複/)
 assert.throws(()=>graph([{...src,id:'a.b'}]),/ID/)
 assert.throws(()=>graph([{...src,inputs:{out:video}}]),/重複/)
 for(const out of [{type:'fake',contract:'x'},{type:'video'},{...video,optional:true},null])
  assert.throws(()=>graph([{id:'bad',outputs:{out}}]),/bad.out/)
 assert.throws(()=>graph([sink]),/未接続/)
 assert.throws(()=>graph([src,sink],[edge,edge]),/二重/)
 assert.throws(()=>graph([src,sink],[{from:edge.to,to:edge.from}]),/出力から入力/)
 assert.throws(()=>graph([src,sink],[link('missing','dest')]),/見つかりません/)
 for(const out of [signal,{...video,contract:'hdr'}])
  assert.throws(()=>graph([{...src,outputs:{out}},sink],[edge]),/型が一致/)
 const step=id=>({id,inputs:sink.inputs,outputs:src.outputs})
 assert.throws(()=>graph([step('a')],[link('a','a')]),/循環/)
 assert.throws(()=>graph([step('a'),step('b'),step('c')],[link('a','b'),link('b','c'),link('c','a')]),/循環/)
})
test('legacy layers become explicit routes, sharing identical FX and preserving cuts',async()=>{
 const {withFxNodes}=await import('../desktop/base/fx.mjs')
 const {defaults,validate}=await import('../desktop/base/graph.mjs')
 const {catalog}=await import('../desktop/addons/catalog.mjs')
 const {validateComposition,source}=await import('../desktop/base/composition.mjs')
 const g=defaults()
 const s={deck:'a',x:0,y:0,width:640,height:640,opacity:40,filter:'invert'}
 g.layers=[{id:'a',addon:'picture',settings:{deck:'a',x:15.5}},
  {id:'b',addon:'branch',settings:s},{id:'c',addon:'branch',settings:{...s,reactive:true,gain:2}},
  {id:'d',addon:'branch',settings:s},{id:'e',addon:'branch',settings:s},
  {id:'f',addon:'route',settings:{x:0,y:0,width:640,height:360,opacity:80}}]
 g.video.links.push({from:'deck:b.out',to:'layer:d.in'},{from:'deck:b.out',to:'layer:f.in'})
 g.video.disconnected=['layer:e.in']
 const next=withFxNodes(g)
 validate(next,catalog);validateComposition(next,catalog)
 assert.equal(g.layers[0].addon,'picture')
 assert.ok(next.layers.every(l=>l.addon==='route'))
 assert.equal(next.layers[0].settings.fit,'stretch')
 assert.equal(next.layers[0].settings.x,15.5)
 assert.equal(next.layers[5].settings.fit,'contain')
 assert.equal(source(next,'layer:a.in'),'deck:a.out')
 assert.equal(next.video.nodes.length,4)
 assert.equal(next.video.nodes[1].settings.invert,true)
 assert.equal(source(next,'layer:b.in'),source(next,'layer:c.in'))
 assert.equal(source(next,'node:branch-2.in'),'deck:b.out')
 assert.equal(source(next,'layer:e.in'),'node:branch-3.out')
 assert.deepEqual(next.video.disconnected,['node:branch-3.in'])
 assert.equal(next.layers[2].legacyReactive.gain,2)
 assert.equal(next.layers[2].settings.opacity,0)
 assert.equal(next.layers[1].settings.opacity,40)
 assert.equal(withFxNodes(next),next)
 assert.ok(!catalog.some(s=>['branch','picture','dock.reactive'].includes(s.id)))
})
test('one layer renderer supports fit and stretch without modifying opacity',async()=>{
 const renderer=(await import('../desktop/addons/video.mjs')).activate()
 const input={width:320,height:180},draws=[],ctx={drawImage:(image,...args)=>draws.push(args)}
 for(const fit of ['contain','stretch'])renderer.draw(ctx,{fit,x:0,y:0,width:640,height:640,opacity:40},1,input)
 assert.deepEqual(draws,[[0,140,640,360],[0,0,640,640]])
 assert.equal(ctx.globalAlpha,.4)
})
