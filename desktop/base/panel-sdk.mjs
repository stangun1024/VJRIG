// Adapt the classic shell to named panel services. Only the declared slots
// can supply legacy handlers. Add-on code runs in its own module scope.
const slots={
 library:'collections syncFolders customFolders selectFolder editCollections folderAction bindFolders libraryManager libraryTags libraryFolders inFolder drawFolders results drawLibrary inspector invalid cueDialog saveCue editAsset saveAsset resetFilters doSearch toggle mergeAsset ingest extension sceneAction',
 deck:'drawDeck drawRate drawTime mountDecks setTempo',
 monitor:'MonitorPanel',
 midi:'midiPort midiBindingKey stopInput midiInput midiStatus disconnectMidi openMidi connectMidi learnMidi clearMidi',
 pads:'pads',
 wave:'waveform',
}
export function panelSDK(sdk){
 const shell={
  get $(){return $},
  get $$(){return $$},
  get D(){return D},
  get ICONS(){return ICONS},
  get actions(){return actions},
  get assignSlots(){return assignSlots},
  get audioMixer(){return audioMixer},
  get bindFolders(){return bindFolders},
  get check(){return check},
  get choose(){return choose},
  get chosen(){return chosen},
  get clearPad(){return clearPad},
  get close(){return close},
  get collections(){return collections},
  get command(){return command},
  get commitSettings(){return commitSettings},
  get cue(){return cue}, set cue(v){cue=v},
  get cues(){return cues},
  get customFolders(){return customFolders},
  get db(){return db},
  get deck(){return deck},
  get deckId(){return deckId},
  get drawDeck(){return drawDeck},
  get drawFolders(){return drawFolders},
  get drawLibrary(){return drawLibrary},
  get editCollections(){return editCollections},
  get enabled(){return enabled},
  get esc(){return esc},
  get f(){return f},
  get field(){return field},
  get file(){return file},
  get filter(){return filter}, set filter(v){filter=v},
  get folder(){return folder}, set folder(v){folder=v},
  get hotCue(){return hotCue},
  get ib(){return ib},
  get icon(){return icon},
  get imageUrl(){return imageUrl},
  get inFolder(){return inFolder},
  get ingest(){return ingest},
  get initial(){return initial},
  get inspector(){return inspector},
  get invalid(){return invalid},
  get libraryFolders(){return libraryFolders},
  get libraryManager(){return libraryManager},
  get libraryTags(){return libraryTags},
  get loadDeck(){return loadDeck},
  get modal(){return modal},
  get modules(){return modules},
  get notice(){return notice},
  get padMode(){return padMode},
  get pads(){return pads},
  get page(){return page},
  get performanceInputReady(){return performanceInputReady},
  get phonesSave(){return phonesSave}, set phonesSave(v){phonesSave=v},
  get play(){return play},
  get remember(){return remember},
  get resetFilters(){return resetFilters},
  get results(){return results},
  get save(){return save},
  get selected(){return selected}, set selected(v){selected=v},
  get send(){return send},
  get setMix(){return setMix},
  get sideColor(){return sideColor},
  get still(){return still},
  get syncFolders(){return syncFolders},
  get tagColors(){return tagColors},
  get thumbnail(){return thumbnail},
  get time(){return time},
  get uid(){return uid}, set uid(v){uid=v},
  get updateMix(){return updateMix},
  get waveform(){return waveform},
 }
 return Object.assign(Object.create(sdk),{shell})
}
export function publishPanel(id,services){
 if(!Object.hasOwn(slots,id))return
 const properties={}
 for(const key of slots[id].split(' ')){
  const d=services&&Object.getOwnPropertyDescriptor(services,key)
  if(!d)throw Error(id+' に '+key+' がありません')
  properties[key]={...d,configurable:true}
 }
 Object.defineProperties(globalThis,properties)
}
