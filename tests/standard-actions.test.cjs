const {test}=require('node:test')
const assert=require('node:assert/strict')
const {standardActions,dispatchStandard}=require('../desktop/base/standard-actions.mjs')
test('standard action names and argument forwarding remain compatible',t=>{
 const names="graph page keys column search enablePages openDeckManager workspace switchWorkspace newWorkspace createWorkspace renameWorkspace copyWorkspace createCopy bridge savename listen audioSetup saveAudio settings caption savecaption output full close home play loop needle undoCue midi midiConnect midiLearn midiClear midiDisconnect padAdd padView deckcue jump mirror invert black fx resetfx auto cut folder newTab editTab deleteTab clearSelection removeFromTab addToTab deleteAssets restoreAssets batchFavorite newFolder editFolder saveFolder deleteFolder confirmFolderDelete membership assignFolders normalSpeed view filter applyFilter clear clearSearch unpick select cue fav tag filterTag showTags editTagShortcuts clearTags batchTag load confirmload thumb toggle newcue editcue savecue removeCue deleteCue add pick directory scan relink archive forget forgetYes edit saveasset ext sceneAdd sceneDelete sceneCue character detect stopIO routing project endProject spout pip pickWindow endPip".split(' ')
 assert.deepEqual([...standardActions().keys()].sort(),names.sort())
 assert.equal(dispatchStandard('constructor'),undefined)
 const calls=[]
 for(const key of ['hotCue','folderAction','send']){
  globalThis[key]=(...args)=>calls.push(args)
  t.after(()=>delete globalThis[key])
 }
 dispatchStandard('padAdd','a',{dataset:{slot:'2'}})
 dispatchStandard('membership','12')
 dispatchStandard('needle','b')
 assert.deepEqual(calls,[['a',2],['membership','12'],['lock',null,'b']])
})
