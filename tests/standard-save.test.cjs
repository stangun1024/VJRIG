const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')

function standard(){
 const files=[{id:1,revision:1,name:'asset',tags:[],scenes:[],cues:[1,2].map(id=>({id,name:'cue',slot:id,approved:true}))}]
 let fail=false,now=0
 const host={init:()=>({files,settings:{},nextCue:3}),onNotice(){},
  save:(_,changes)=>fail?{error:'conflict'}:{ids:changes.map(x=>x.id)}}
 const document={querySelector:()=>({classList:{add(){}}})}
 const context={host,document,vj:{state:{graph:{decks:[]}}},Date:{now:()=>now},
  setTimeout(){},clearTimeout(){},queueMicrotask(){},inspector(){},results(){}}
 const script=fs.readFileSync('desktop/addons/standard/common.js','utf8')
 const shell=vm.runInNewContext(script+'\n;({db,save,commitSettings,removeCue,restoreCue,deletedCues,showUndo})',context)
 return {shell,asset:files[0],fail:value=>fail=value,time:value=>now=value}
}

test('failed cue writes keep the undo stack and every deletion has its own eight seconds',()=>{
 const {shell,asset,fail,time}=standard()
 const remove=()=>shell.removeCue(asset,asset.cues[0],'a')
 fail(true);remove()
 assert.equal(shell.deletedCues.length,0)
 assert.equal(asset.cues.length,2)
 fail(false);remove()
 fail(true);shell.restoreCue()
 assert.equal(shell.deletedCues.length,1)
 assert.equal(asset.cues.length,1)
 fail(false);time(4000);remove()
 time(8001);shell.showUndo()
 assert.equal(shell.deletedCues.length,1)
 shell.restoreCue()
 assert.equal(asset.cues[0].id,2)
 assert.equal(shell.deletedCues.length,0)
})

test('caption and audio changes reach the engine only after a successful save',t=>{
 const {shell,fail}=standard(),calls=[]
 const fields={'#text':{value:'live'},'#opacity':{value:'80'},'#visible':{checked:true},
  '#programDevice':{value:'main'},'#phonesDevice':{value:'cue'},'#programEnabled':{checked:true},
  '#analysisSource':{value:''},'#protect':{checked:false},'#preview':{checked:false}}
 Object.assign(shell,{ICONS:{},$:id=>fields[id],send:op=>calls.push(op),close:()=>calls.push('close'),updateMix:()=>calls.push('mix')})
 for(const k of ['db','$','commitSettings','send','close','updateMix']){
  globalThis[k]=shell[k]
  t.after(()=>delete globalThis[k])
 }
 const {dispatchStandard}=require('../desktop/base/standard-actions.mjs')
 const {MonitorPanel}=require('../desktop/addons/standard/monitor.js').create({},shell)
 const apply=()=>MonitorPanel.prototype.apply.call({analysis:''},'a')
 fail(true);dispatchStandard('savecaption');apply()
 assert.deepEqual(calls,[])
 assert.equal(shell.db.layers.caption,'')
 assert.equal(shell.db.programDevice,undefined)
 assert.equal(shell.db.protect,true)
 fail(false);dispatchStandard('savecaption');apply()
 assert.deepEqual(calls,['caption','close','mix','audio','close'])
 assert.equal(shell.db.layers.caption,'live')
 assert.equal(shell.db.programDevice,'main')
 assert.equal(shell.db.protect,false)
 assert.throws(()=>shell.commitSettings({graph:{}}))
})

test('MIDI learning and clearing keep the previous binding on save failure',t=>{
 const {shell,fail}=standard()
 globalThis.document={addEventListener(){}}
 globalThis.window={}
 t.after(()=>{delete globalThis.document;delete globalThis.window})
 Object.assign(shell,{D:[],$:()=>({open:true,addEventListener(){}}),performanceInputReady:()=>false,esc:String,ib:()=>''})
 const sdk={midi:{decode:()=>({standard:'Ch 1 Note 2',value:99,down:true})}}
 const midi=require('../desktop/addons/standard/midi.js').create(sdk,shell)
 const port={id:'input'}
 midi.midiPort=port
 const key=midi.midiBindingKey('cut')
 midi.learnMidi('cut')
 fail(true);midi.midiInput({target:port})
 assert.equal(shell.db.midiBindings[key],undefined)
 fail(false);midi.midiInput({target:port})
 assert.equal(shell.db.midiBindings[key],'Ch 1 Note 2')
 fail(true);midi.clearMidi('cut')
 assert.equal(shell.db.midiBindings[key],'Ch 1 Note 2')
 fail(false);midi.clearMidi('cut')
 assert.equal(shell.db.midiBindings[key],undefined)
})
