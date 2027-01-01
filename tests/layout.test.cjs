const {test}=require('node:test')
const assert=require('node:assert/strict')

test('assistant panel choices enforce availability and the same deck settings as the menu',()=>{
 const {item,leaf,panels}=require('../desktop/base/layout-tree.mjs')
 const {layoutView,arrange}=require('../desktop/base/assistant-edits.mjs')
 const {deckSettings}=require('../desktop/base/panel-behavior.mjs')
 const p=item('dock.program'),snapshot={tree:leaf(p)}
 const specs=new Map(Object.entries({
  'dock.program':{},'dock.fade':{},'dock.wave':{blocked:true},
  'dock.match':{missing:true},'dock.status':{unavailable:true},
  'dock.preview':{multiple:true},'dock.channel':{},'dock.custom':{multiple:true}
 }))
 assert.deepEqual(layoutView(snapshot,specs,['a']).addable.map(a=>[a.id,a.requiresDeck]),
  [['dock.fade',false],['dock.preview',true],['dock.channel',true]])
 const add=(addon,deck)=>({addon,target:p.id,side:'tab',...(deck?{deck}:{})})
 const edit=(...changes)=>arrange(snapshot,specs,changes,['a']).tree
 const result=panels(edit(add('dock.preview','a'),add('dock.channel','a')))
 assert.deepEqual(result.find(q=>q.addon==='dock.preview').settings,{target:'a'})
 assert.deepEqual(result.find(q=>q.addon==='dock.channel').settings,{deck:'a'})
 assert.deepEqual(deckSettings('dock.channel','follow'),{})
 assert.throws(()=>edit(add('dock.custom')),/追加可能/)
 assert.throws(()=>edit(add('dock.fade'),add('dock.fade')),/追加可能/)
 assert.throws(()=>edit(add('dock.wave','a')),/追加可能/)
 assert.throws(()=>edit(add('dock.preview','b')),/デッキ/)
})

test('board keeps browser instances, matrix, deck and external player independent',async()=>{
 const {createBoard}=await import('../desktop/base/board.mjs')
 const board=createBoard(),api=board.api
 const changes=[],life=new AbortController()
 api.subscribe('deck:a',value=>changes.push(value),life.signal)
 const state={graph:{inputs:['a','b']},deck:{a:{id:7,region:{id:2,name:'Start'},onAir:false,playing:true,rate:1}}}
 board.sync(state,()=>({name:'video'}))
 api.select('one',3,4)
 api.select('two',5)
 api.selectCell(2,4,{assetId:6,cueId:12})
 board.player(2,{player:2,title:'music'})
 state.deck.a.pos=8
 board.sync(state,()=>({name:'video'}))
 assert.equal(changes.length,2)
 assert.equal(changes[0],null)
 assert.ok(Object.isFrozen(changes[1]))
 assert.equal(api.read('browser:one').cueId,4)
 assert.equal(api.read('browser').assetId,5)
 assert.equal(api.read('matrix').assetId,6)
 assert.equal(api.read('deck:a').assetId,7)
 assert.equal(api.read('deck:a').cueId,2)
 life.abort()
 delete state.deck.a
 board.sync(state,()=>null)
 assert.equal(api.read('deck:a'),null)
 assert.equal(changes.length,2)
 board.clear()
 assert.equal(api.read('browser'),null)
 assert.equal(api.read('matrix'),null)
 assert.equal(api.read('player:2').title,'music')
 board.player(2,null)
 assert.equal(api.read('players'),null)
})
test('tabs move without dropping other panels and collapse empty splits',async()=>{
 const {split,leaf,move,remove,panels}=await import('../desktop/base/layout-tree.mjs')
 const [a,b,c]=['a','b','c'].map(id=>({id,addon:'browser'}))
 const root=split('x',.4,leaf(a,b),leaf(c))
 const tabs=move(root,'c','a','tab')
 assert.deepEqual(tabs,{active:'c',tabs:[a,b,c]})
 const lower=move(tabs,'b','c','bottom')
 assert.equal(lower.dir,'y')
 assert.deepEqual(remove(lower,'b'),{active:'c',tabs:[a,c]})
 assert.deepEqual(panels(root),[a,b,c])
})
test('import accepts registered panels only and rejects malformed settings and duplicate IDs',async()=>{
 const {normalize,leaf,split}=await import('../desktop/base/layout-tree.mjs')
 const specs=new Map([['fx',{multiple:false}],['browser',{multiple:true}]])
 const a={id:'a',addon:'fx'},b={id:'b',addon:'browser',settings:{search:'PV'}}
 assert.equal(normalize(leaf(a,b),specs).tabs[1].settings.search,'PV')
 for(const tree of [leaf(a,{...a,id:'z'}),leaf(b,b),leaf({...a,addon:'./code.mjs'}),leaf({...b,settings:{nested:[]}}),split('x',1,leaf(a),leaf(b))]){
  assert.throws(()=>normalize(tree,specs))
 }
})
test('disabled optional features do not invalidate saved layouts',async()=>{
 const {validate,defaults}=await import('../desktop/base/graph.mjs')
 const {catalog}=await import('../desktop/addons/catalog.mjs')
 const graph={...defaults(),ui:'standard',disabled:['wave','pads']}
 assert.equal(validate(graph,catalog),graph)
})
test('anikura contains only repeatable dock add-ons, respects disabled features and settings',async()=>{
 const {anikura}=await import('../desktop/addons/anikura.mjs')
 const {normalize,panels}=await import('../desktop/base/layout-tree.mjs')
 const {catalog}=await import('../desktop/addons/catalog.mjs')
 const specs=new Map(catalog.filter(x=>x.kind==='dock'&&x.multiple).map(x=>[x.id,x]))
 const {defaults}=await import('../desktop/base/graph.mjs')
 const tree=(disabled=[])=>normalize(anikura({settings:()=>({layout:'center',pads:'4',waveform:true,effects:true}),state:{graph:{...defaults(),disabled,...(disabled.length?{video:{nodes:[]}}:{})}}}),specs)
 const full=panels(tree())
 assert.equal(full.length,15)
 for(const name of ['folders','browser','cues','inspector','program','fade','module'])assert.ok(full.some(x=>x.addon==='dock.'+name))
 assert.deepEqual(full.filter(x=>x.addon==='dock.pads').map(x=>x.settings.count),[4,4])
 assert.equal(panels(tree(['wave','pads'])).length,10)
})
test('binding follows the selected layer or unique output without guessing when two decks are live',async()=>{
 const {resolveDeck,createCrossfade}=await import('../desktop/base/bindings.mjs')
 const state={graph:{decks:['a','b'],inputs:['b','a']},deck:{a:{onAir:true},b:{onAir:false}},fx:{black:false}}
 assert.equal(resolveDeck('left',state),'b')
 assert.equal(resolveDeck('layer',state,{inputs:['a','b'],selected:()=>1}),'b')
 assert.equal(resolveDeck('air',state),'a')
 state.deck.b.onAir=true
 assert.equal(resolveDeck('air',state),undefined)
 assert.equal(resolveDeck('c',state),undefined)
 const calls=[],fade=createCrossfade((...args)=>calls.push(args),1000)
 fade.setDuration(500);fade.move(23);fade.cut();fade.auto()
 assert.deepEqual(calls,[['mix',23],['transition',0],['transition',500]])
})
test('workspace starters use registered docks and retain independent layout IDs',async()=>{
 const {newGraph,workspaceTemplates}=await import('../desktop/base/templates.mjs')
 const {panels}=await import('../desktop/base/layout-tree.mjs')
 const {catalog}=await import('../desktop/addons/catalog.mjs')
 const list=workspaceTemplates(catalog)
 assert.deepEqual(list.map(([id])=>id),['compact','standard','matrix.six','blank'])
 const ids=new Set()
 for(const [id,,ui] of list){
  const g=newGraph(catalog,id)
  const nodes=panels(g.layouts[ui].tree)
  for(const p of nodes){
   const spec=catalog.find(x=>x.id===p.addon)
   assert.equal(spec.kind,'dock')
   if(id!=='blank')assert.ok(spec.multiple)
   assert.ok(!ids.has(p.id));ids.add(p.id)
  }
  if(id==='matrix.six')assert.deepEqual(nodes.map(p=>p.addon).sort(),
   ['mx.browser','mx.clips','mx.cross','mx.detail','mx.mixer','mx.output','mx.sources','mx.toolbar'])
 }
 assert.throws(()=>newGraph(catalog,'unknown'))
 assert.throws(()=>newGraph(catalog,'hybrid'),/テンプレートがありません/)
})
test('paired grid persistence never overwrites a saved six-channel mix',async()=>{
 const {gridState}=await import('../desktop/addons/matrix-six/model.mjs')
 const saved={master:41,groups:[false,true,false],rows:[{opacity:68}],slots:[[],[],[],[],[],[92]],bindings:{play:'a'}}
 const grid=gridState(saved)
 grid.slots[0][3]=82
 assert.deepEqual(Object.keys(grid).sort(),['bin','bins','slots'])
 const next={...saved,...grid}
 assert.equal(next.slots[5][0],92)
 assert.equal(next.rows[0].opacity,68)
 assert.equal(next.master,41)
 assert.equal(next.bindings.play,'a')
})

test('layout recovery restores pending edits without losing the cancel point',async()=>{
 const {layoutEdit}=await import('../desktop/base/layout-edit.mjs')
 let state={tree:{id:1},fixed:false,presets:[],pages:{current:'a'}},bound
 const sdk={draft:{rebindLayout:h=>bound=h,recordLayout:h=>bound=h},modules:{snapshot:()=>({lost:{},keep:{}})}}
 const session=layoutEdit(sdk,()=>state,prev=>{state=prev})
 session.begin(true,'A')
 session.record(null,'B')
 state.tree.id=2
 session.removed.add('lost')
 const saved=session.captureDraft()
 state.tree.id=3
 session.begin(false,'B')
 session.resumeDraft(saved)
 assert.equal(bound,session.history)
 assert.equal(session.names(),'B、A')
 assert.deepEqual(session.snapshot(),{version:2,tree:{id:2},presets:[],instances:{keep:{}},current:'a'})
 const original=session.finish()
 assert.equal(original.tree.id,3)
 assert.equal(original.dirty,false)
 assert.equal(session.removed.size,0)
})
