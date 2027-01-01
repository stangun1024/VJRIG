import {usesMixNodes,freshRow,gridState,modes} from './sdk.mjs'
import {performanceSession} from './layer-session.mjs'

function bindingsFor(bindings,old,channels){
 const result={}
 for(const [id,key] of Object.entries(bindings??{})){
  const m=/^(hold\.flash|clip|mute|solo|opacity|volume)\.(\d+)(\.\d+)?$/.exec(key)
  if(!m){result[id]=key;continue}
  const i=channels.findIndex(c=>c.deck===old[+m[2]]?.deck)
  if(i>=0)result[id]=m[1]+'.'+i+(m[3]??'')
 }
 return result
}

// This plug-in owns the original data format, including legacy live handoffs.
const buses=['A','B','common','off']
export const layerModel={
 mixer:'mixer',buses,defaultBus:'off',disconnected:'off',commands:['matrix.set','matrix.logo','matrix.hold'],
 legacyBus(graph,i){return i>=graph.inputs.length?'off':graph.mixer==='matrix.composite'?(i<3?'A':'B'):buses[i]},
 describe(graph){
  const ab=graph.channels||graph.mixer==='matrix.composite'?!!graph.matrixSix?.ab:true
  return {title:ab?'A/B 合成':'全段合成',fade:ab,buses,labels:{common:'共通',off:'待機（未接続）'},
   mode:ab?'ab':'stack',modes:{ab:'A/B 合成',stack:'全段を重ねる'},
   notes:{ab:'共通は A/B 両方に重ねます。未接続は再生を続け、ミキサーから外れます。',stack:'A・B・共通を合成順に重ねます。未接続はミキサーから外れます。'},
   detail:ab?'A/B 合成（B '+Math.round(graph.matrixSix?.cross??0)+'%）':'全段を重ねる'}
 },
 binding(graph,id){return graph.matrixSix?.bindings?.[id]},
 legacyGrid:true,session:performanceSession,sessionKey:'layers',
 options(graph){return {columns:6,trigger:false,replace:'inherit',blend:graph.matrixSix?.defaultBlend??'source-over'}},
 validate({channels,matrixSix,video}){
  if(!Array.isArray(matrixSix?.rows)||!Array.isArray(matrixSix?.slots)||!Array.isArray(matrixSix?.groups)||
    matrixSix.rows.some(r=>!r||!Number.isFinite(r.opacity)||r.opacity<0||r.opacity>100||
     !Object.hasOwn(modes,r.blend)||!Number.isFinite(r.volume??100)||(r.volume??100)<0||(r.volume??100)>100)||
    matrixSix.slots.some(row=>!Array.isArray(row)||row.length!==12)||
    !Number.isFinite(matrixSix.master)||matrixSix.master<0||matrixSix.master>100||
    !usesMixNodes(video)&&(!Number.isFinite(matrixSix.cross)||matrixSix.cross<0||matrixSix.cross>100)||
    matrixSix.rows.length!==channels.length||matrixSix?.slots?.length!==channels.length)throw Error('デッキの接続と合成設定を確認してください')
 },
 route({graph,channels,previous,decks,inputs,mode,mix}){
  const old=graph.channels??[...new Set([...graph.inputs,...graph.decks])].map(deck=>({deck}))
  const saved=graph.matrixSix??{}
  // A new stack starts with balanced layers. A live pair retains its full-opacity mix.
  const pair=!graph.channels&&graph.mixer!=='matrix.composite'&&mode!=='stack'
  const ab=mode===undefined?this.describe(graph).fade:mode===true||mode==='ab'
  const grid=gridState(saved,Math.max(old.length,channels.length))
  const rows=previous.map(i=>pair||i<0?freshRow(0):{...freshRow(i),...saved.rows?.[i]})
  const slots=previous.map(i=>grid.slots[i]??Array(12).fill(null))
  const data={...saved,...grid,slots,rows,master: pair?100:saved.master??100,ab:!!ab,
   groups:pair?[false,false,false]:saved.groups??[false,false,false],
   cross:Math.min(100,Math.max(0,mix??saved.cross??0)),bindings:bindingsFor(saved.bindings,old,channels)}
  delete data.previous
  delete data.pendingRecall
  const options=structuredClone(graph.options??{})
  for(const id of ['compact','standard'])if(options[id])options[id].deckCount=decks.length
  if(options.standard)Object.assign(options.standard,{left:inputs[0],right:inputs[1]})
  if(options['matrix.six'])options['matrix.six'].layerCount=decks.length
  // Keep the previous inactive rows and recall settings available for legacy migration.
  const legacy=!graph.channels&&graph.matrixSix?{legacyMatrixSix:graph.matrixSix}:{}
  return {...legacy,options,matrixSix:data}
 }
}
