const {test}=require('node:test')
const assert=require('node:assert/strict')
const {configuration}=require('../desktop/base/configuration.mjs')

function fixture(){
 const original={ui:'standard',decks:['a'],layouts:{standard:{}},matrixSix:{slots:[1]}}
 const state={live:original,saved:original,mounts:0}
 const writer=configuration({
  read:()=>state.live,
  validate:g=>assert.ok(g.decks.length),
  save:g=>{state.saved=g},
  activate:g=>{
   if(g.fail)throw Error('engine')
   state.live=g
  },
  mount:async()=>{
   state.mounts++
   if(state.live.ui==='broken')throw Error('mount')
   if(state.live.ui==='grid')await writer.saveGrid({cross:10})
  }
 })
 return {state,writer,original}
}
test('queued layout and grid writes merge with the last successful engine reply',async()=>{
 const {writer,state,original}=fixture()
 const first=writer.saveLayout('standard',{version:2})
 const bad=writer.configure({...original,fail:true})
 const last=writer.saveGrid({cross:25})
 await assert.rejects(bad,/engine/)
 await Promise.all([first,last])
 assert.deepEqual(state.saved,{...original,layouts:{standard:{version:2}},matrixSix:{slots:[1],cross:25}})
 assert.equal(state.live,state.saved)
})
test('a simultaneous grid write retains mixer input changes',async()=>{
 const {writer,state,original}=fixture()
 original.video={localInputs:true,nodes:[{id:'stack',settings:{slots:[{key:'in',opacity:100}]}}]}
 const save=writer.saveMixInputs([['inputs:node:stack',[{key:'in',opacity:37}]]])
 const grid=writer.configure({...structuredClone(original),matrixSix:{slots:[2]}})
 await Promise.all([save,grid])
 assert.equal(state.saved.video.nodes[0].settings.slots[0].opacity,37)
 assert.deepEqual(state.saved.matrixSix.slots,[2])
})
test('queued graph edits merge independent keys, reject a stale edit and preserve deletions',async()=>{
 const {writer,state,original}=fixture()
 original.options={output:true}
 const tempo=writer.configure({...original,tempo:{bpm:128}})
 const grid=writer.configure({...original,matrixSix:{slots:[2]}})
 const stale=writer.configure({...original,tempo:{bpm:80}})
 const {options,...withoutOptions}=original
 const remove=writer.configure(withoutOptions)
 await Promise.all([tempo,grid,assert.rejects(stale,/変更/),remove])
 assert.deepEqual(state.saved,{...withoutOptions,tempo:{bpm:128},matrixSix:{slots:[2]}})
 assert.equal(state.live,state.saved)
})
test('a failed remount rolls back its own edit without undoing later saves',async()=>{
 const {promise:mounted,resolve:begin}=Promise.withResolvers()
 const resume=Promise.withResolvers()
 let live={ui:'standard',decks:['a'],layouts:{standard:{}}},saved=live
 const writer=configuration({
  read:()=>live,validate:()=>{},save:g=>{saved=g},activate:g=>{live=g},
  async mount(){
   if(live.ui!=='broken')return
   begin();await resume.promise;throw Error('mount')
  }
 })
 const failed=writer.configure({...live,ui:'broken'},true)
 await mounted
 await writer.saveLayout('standard',{version:2})
 await writer.configure({...live,tempo:{bpm:128}})
 resume.resolve()
 await assert.rejects(failed,/mount/)
 assert.deepEqual(live,{ui:'standard',decks:['a'],layouts:{standard:{version:2}},tempo:{bpm:128}})
 assert.equal(saved,live)
})
test('a queued write cannot cross into a different workspace',async()=>{
 let session=0,writes=0
 const live={ui:'standard'}
 const writer=configuration({read:()=>live,workspace:()=>session,validate:()=>{},
  save:()=>{writes++},activate:()=>{}})
 const old=writer.saveLayout('standard',{version:2})
 session++
 await assert.rejects(old,/ワークスペース/)
 await writer.flushConfiguration()
 assert.equal(writes,0)
})
test('a workspace switch during the save reply prevents stale activation and rollback',async()=>{
 let session=0,writes=0,activations=0
 const writer=configuration({read:()=>({}),workspace:()=>session,validate:()=>{},
  save:()=>{writes++;session++},activate:()=>{activations++}})
 await assert.rejects(writer.configure({ui:'other'}),/ワークスペース/)
 assert.deepEqual([writes,activations],[1,0])
})
test('a view confirmation retains changes made while the confirmation was open',async()=>{
 const {writer,state,original}=fixture()
 await writer.configure({...original,tempo:{bpm:128}})
 await writer.configure({...original,ui:'new'},true,original)
 assert.deepEqual(state.saved,{...original,ui:'new',tempo:{bpm:128}})
})
test('engine rejection and failed remount restore the last working configuration',async()=>{
 const {writer,state,original}=fixture()
 await assert.rejects(writer.configure({...original,fail:true},true),/engine/)
 assert.equal(state.saved,original)
 assert.equal(state.mounts,0)
 await assert.rejects(writer.configure({...original,ui:'broken'},true),/mount/)
 assert.equal(state.saved,original)
 assert.equal(state.live,original)
 assert.equal(state.mounts,2)
 await writer.configure({...original,ui:'grid'},true)
 assert.equal(state.saved.matrixSix.cross,10)
})
test('a stale draft cannot overwrite a queued grid save or release modules',async()=>{
 const {writer,state}=fixture()
 const draft={revision:1}
 const grid=writer.saveGrid({cross:50})
 const save=writer.saveDraft(draft,{editing:true,snapshot:()=>({})},()=>0)
 draft.revision++
 await grid
 await assert.rejects(save,/編集中/)
 assert.equal(state.live.matrixSix.cross,50)
 assert.deepEqual(state.saved.layouts.standard,{})
})
