const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const {createChannelModel,registerChannelModels,routingInfo}=require('../desktop/base/channel-model.mjs')
const {newGraph}=require('../desktop/base/templates.mjs')
const {validate,resize}=require('../desktop/base/graph.mjs')
const {routeGraph}=require('../desktop/base/routing.mjs')
const {graphChanges}=require('../desktop/base/state-changes.mjs')
const {configuration}=require('../desktop/base/configuration.mjs')
const {autoRoutes}=require('../desktop/base/video-graph.mjs')
const {capabilities}=require('../desktop/packages/contract.mjs')
const {item,leaf}=require('../desktop/base/layout-tree.mjs')

const buses=['bus1','bus2','bus3','park']
const model=createChannelModel({buses,columns:16,initial:{active:'bus3'},channel:{gain:1},defaultBus:'park',disconnected:'park'})
const spec={kind:'mixer',id:'demo.mix',channelMixer:true,input:['deck','deck','deck'],providers:['channelModel'],requires:[],
 channelModel:{...model,ports:3,mixer:'demo.mix'}}
const catalog=[spec,{id:'demo.ui',kind:'ui',requires:[],templates:{
 setup:{mixer:spec.id,decks:3,buses},defaults:()=>leaf(item('demo.panel')),
 pageName:'Live',title:'Three',startup:true}},
 {kind:'dock',id:'demo.panel',requires:[]}]
before(()=>registerChannelModels(catalog))
const make=()=>newGraph(catalog,'demo.ui')

test('an independent catalog creates a workspace without any default UI, session or bundled mixer',()=>{
 assert.deepEqual(capabilities(spec),{channelMixer:true,providers:['channelModel']})
 assert.throws(()=>capabilities({...spec,providers:undefined}))
 assert.throws(()=>capabilities({...spec,kind:'ui'}))
 assert.throws(()=>createChannelModel({buses:['x','x']}))
 assert.throws(()=>createChannelModel({buses,columns:-1}))
 const g=make()
 assert.deepEqual(g.inputs,['a','b','c'])
 assert.equal(g.matrixSix,undefined)
 assert.deepEqual(g.mixState,{active:'bus3'})
 assert.equal(g.layouts[g.ui].pageName,'Live')
 assert.deepEqual(routingInfo(g).buses,buses)
 assert.equal(model.session,undefined)
 assert.throws(()=>validate({...g,channels:g.channels.map(c=>({...c,bus:'A'}))},catalog))
 assert.throws(()=>validate({...g,channels:g.channels.map(c=>({...c,slots:Array(12).fill(null)}))},catalog))
 assert.throws(()=>validate({...g,mixState:null},catalog))
})

test('slot 16, mixer and row data survive JSON, reorder, resize and disconnect',()=>{
 const g=make()
 g.channels[2].slots[15]={assetId:1,cueId:8}
 g.channels[2].state.gain=.34
 g.mixState.active='bus1'
 const reloaded=JSON.parse(JSON.stringify(g))
 const moved=routeGraph(reloaded,reloaded.channels.slice().reverse(),g.inputs)
 const next=validate(resize(moved,4),catalog)
 assert.deepEqual(next.channels[0].slots[15],{assetId:1,cueId:8})
 assert.equal(next.channels[0].state.gain,.34)
 assert.equal(next.channels[3].state.gain,1)
 assert.equal(next.channels[3].bus,'park')
 assert(!autoRoutes(next).has('mix.deck:d'))
 assert.equal(next.mixState.active,'bus1')
 assert.deepEqual(validate(resize(next,1),catalog).inputs,['a'])
 assert.equal(graphChanges(g,{...g,mixState:{active:'bus2'}}).mixer,true)
 assert.equal(graphChanges(g,{...g,layouts:{}}).mixer,false)
 const connected=structuredClone(next)
 connected.channels[3].bus='bus1'
 assert(graphChanges(next,connected).video)
 assert(autoRoutes(connected).has('mix.deck:d'))
 assert.equal(make().channels[2].slots[15],null)
})

test('queued slot writes preserve mixer settings and reject stale row order or malformed slots',async()=>{
 let live=make()
 const writer=configuration({read:()=>live,validate:g=>validate(g,catalog),save:()=>{},activate:g=>{live=g}})
 const slots=live.channels.map(c=>c.slots.slice())
 slots[1][15]=88
 const update=writer.configure({...live,mixState:{active:'bus2'}})
 const write=writer.saveGrid({slots})
 await Promise.all([update,write])
 assert.equal(live.mixState.active,'bus2')
 assert.equal(live.channels[1].slots[15],88)
 assert.equal(live.matrixSix,undefined)
 slots[1][15]='invalid'
 await assert.rejects(writer.saveGrid({slots}))
 const move=writer.configure(routeGraph(live,live.channels.slice().reverse(),live.inputs))
 const stale=writer.saveGrid({slots})
 await move
 await assert.rejects(stale,/デッキ構成/)
 assert.equal(live.channels[1].slots[15],88)
})
