export const categories={
 create:'新規作成',connect:'映像に処理を追加',shared:'共通機能を操作',reference:'既存の対象を表示・操作',local:'独立した表示・検索'
}
const ids={
 create:'dock.automation text route',
 connect:'video.fx video.mix video.blend',
 shared:'dock.beat dock.tempo midi dock.osc dock.streamdeck monitor dock.camera dock.spout dock.ndi dock.recorder video.camera video.spoutin video.ndiin spout ndiout recorder pip dock.fade mixer',
 reference:'deck dock.transport dock.wave wave dock.pads pads dock.channel dock.overview dock.preview dock.program dock.inspector dock.cues dock.status dock.module',
 local:'dock.browser library dock.folders dock.match dock.empty'
}
const table=new Map(Object.entries(ids).flatMap(([type,line])=>line.split(' ').map(id=>[id,type])))

// Only these built-in references accept a deck in the panel menu and MCP.
const deckKeys=new Map([
 ['dock.preview','target'],['dock.transport','target'],['dock.wave','target'],
 ['dock.pads','target'],['dock.channel','deck']
])
export const deckKey=id=>deckKeys.get(id)
export function deckSettings(id,deck){
 const key=deckKey(id)
 if(!key)throw Error('デッキを指定できないパネルです')
 return key==='deck'&&deck==='follow'?{}:{[key]:deck}
}
export const assistantPanels=Object.freeze([
 'dock.program','dock.fade','dock.tempo','dock.overview','dock.folders',
 'dock.inspector','dock.cues','dock.browser','dock.match','dock.status',...deckKeys.keys()
])
export function canAddPanel(id,specs,existing){
 const spec=specs.get(id)
 return !!spec&&id!=='dock.empty'&&!spec.blocked&&!spec.unavailable&&!spec.missing&&
  (!!spec.multiple||!existing.some(p=>p.addon===id))
}

export function classify(spec){
 if(spec.kind==='ui')return spec
 const behavior=spec.behavior??table.get(spec.id)??({dock:'local',layer:'create',video:'connect'})[spec.kind]??'shared'
 if(!Object.hasOwn(categories,behavior))throw Error('追加時の種類が不正です　'+spec.id)
 return {...spec,behavior}
}
export const choicesFor=(list,graph)=>list.filter(s=>['layer','video'].includes(s.kind)&&!s.unavailable&&
 !graph.disabled.includes(s.id)&&!s.requires.some(id=>graph.disabled.includes(id))&&
 (s.multiple||!(s.kind==='layer'?graph.layers:graph.video?.nodes??[]).some(n=>n.addon===s.id)))
