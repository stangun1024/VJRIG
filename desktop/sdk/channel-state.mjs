import {usesLocalInputs} from './compatibility.mjs'
import {logoSettings} from './live.mjs'
export const indices=[0,1,2,3,4,5]
export const bins=['通常','PV','マスク','ロゴ']
export {assetOf,keyOf,matches,resolveSlot,entries} from '../base/media-entries.mjs'
export const groupAt=(data,i)=>data.channels?.[i]?.bus?['A','B','common','off'].indexOf(data.channels[i].bus):i<3?0:1
export const groupMuted=(data,i)=>data.groups[2]||groupAt(data,i)===3||data.groups[groupAt(data,i)]
export const waiting=(data,i,cross)=>groupAt(data,i)===0?cross===100:groupAt(data,i)===1&&cross===0
export function mixedRows(data,count,localInputs=false){
 return data.rows.map((r,i)=>{
  const muted=i>=count||groupMuted(data,i)
  if(localInputs)return {...r,opacity:100,blend:'source-over',mute:!!muted,solo:false}
  return muted?{...r,mute:true,solo:false}:r
 })
}
// null keeps the original single stack. Short layouts never fade to a hidden B bus.
export const crossPosition=(data,count)=>data.ab&&(data.channels||count>3)?data.cross:null
export const busLevel=(i,cross)=>cross==null?1:(i<3?100-cross:cross)/100
export function monitorStatus(data,effective,i,deck,black,photo,cross){
 if(!deck.id)return {status:'空き',transport:'',air:false}
 const group=groupAt(data,i)
 const reason=black?'暗転':!data.master?'MASTER 0':data.groups[2]?'背景M':
  group===3?'未接続':data.groups[group]?(data.channels?.[i]?.bus?data.channels[i].bus+' M':group?(data.channels?'4段以降 M':'4–6段 M'):'1–3段 M'):data.rows[i].mute?'個別 M':
  !data.rows[i].opacity?'濃度 0':!level(effective,i)?'他段 SOLO':
  waiting(data,i,cross)?(group?'B 待機':'A 待機'):''
 const transport=photo?'静止画':!deck.playing?'停止':!deck.rate?'速度 0':'再生'
 // onAir also covers an additional picture layer that bypasses this mixer.
 const status=deck.onAir?(reason?'別レイヤー':'ON AIR'):(reason||'待機')
 return {status,transport,air:deck.onAir,reason}
}
export const modes={'source-over':'Normal',screen:'Screen',lighter:'Add',multiply:'Multiply',lighten:'Lighten',difference:'Difference',overlay:'Overlay'}
export const fxDefaults={brightness:100,saturation:100,hue:0,zoom:100,mirror:false}
// Balance six opaque sources without clipping bright footage to white.
export const freshRow=i=>({opacity:Math.round(100/(i+1)),volume:100,blend:'source-over',mute:false,solo:false,...fxDefaults})
export function gridState(saved,count=6,columns=12){
 return {
  bin:bins[saved?.bin]?saved.bin:0,
  bins:bins.map((_,i)=>({search:'',folder:0,cues:false,scroll:0,page:0,...saved?.bins?.[i]})),
  slots:Array.from({length:count},(_,i)=>Array.from({length:columns},(_,j)=>saved?.slots?.[i]?.[j]??null))
 }
}
export const controls=[
 ['volume','音量',0,100,'%'],['brightness','明るさ',0,200,'%'],['saturation','彩度',0,200,'%'],['hue','色相',0,360,'°'],['zoom','ズーム',25,300,'%']
]
export function setup(sdk,options=sdk.settings('matrix.six')){
 const {graph,deck,mix}=sdk.state
 const {matrixSix:saved,...base}=graph
 if(base.channels){
  const inputs=base.channels.map(c=>c.deck)
  const data=structuredClone(saved)
  data.logo=logoSettings(data.logo)
  const blend=options.blend
  if(!usesLocalInputs(graph.video))for(const row of data.rows)if(row.blend===(data.defaultBlend??'source-over'))row.blend=blend
  data.defaultBlend=blend
  if(data.ab)data.cross=mix
  Object.defineProperty(data,'channels',{value:base.channels})
  return {data,graph:{...base,inputs}}
 }
 const rejoin=base.mixer==='matrix.composite'
 const {layerCount,blend}=options
 const expanded=base.decks.length<layerCount?sdk.resize(base,layerCount):base
 const inputs=[...new Set([...base.inputs,...(saved?.previous?.inputs??[]),...expanded.decks])].filter(d=>expanded.decks.includes(d)).slice(0,layerCount)
 const rows=indices.map(i=>{
  const row={...freshRow(i),...saved?.rows?.[i]}
  if(row.blend===(saved?.defaultBlend??'source-over'))row.blend=blend
  return row
 })
 // During a live handoff keep the two-way mix until the operator recalls settings.
 const liveEntry=!rejoin&&inputs.some(d=>deck[d]?.id)
 const groups=[0,1,2].map(i=>!!saved?.groups?.[i])
 const ab=saved?.ab===true
 const cross=Number.isFinite(saved?.cross)?Math.max(0,Math.min(100,saved.cross)):50
 const recall=saved?.pendingRecall??(liveEntry&&saved?.rows?{rows:structuredClone(rows),master:saved.master,groups,ab,cross}:null)
 if(liveEntry){
  for(const row of rows)row.solo=false
  for(const [i,d] of inputs.entries()){
   if(!deck[d]?.id)continue
   rows[i]={...freshRow(0),opacity:i===0?(deck[inputs[1]]?.id?100:100-mix):i===1?mix:0}
  }
 }
 const data={
  logo:logoSettings(saved?.logo),
  ab:!liveEntry&&ab,cross,
  groups:liveEntry?[false,false,false]:groups,
  ...gridState(saved),rows,defaultBlend:blend,master:liveEntry?100:saved?.master??100,
  bindings:{...saved?.bindings},pendingRecall:recall,previous:rejoin?saved?.previous:{inputs:base.inputs,decks:base.decks,mixer:base.mixer}
 }
 return {data,recall,graph:{...expanded,inputs,mixer:'matrix.composite',ui:'matrix.six'}}
}
export function level(rows,i){
 const row=rows[i]
 return !row||row.mute||(!row.solo&&rows.some(r=>r.solo))?0:row.opacity/100
}
export function assign(slots,assetIds,start,rows=indices,columns=indices){
 // Column-major, bottom layer first. Never overwrite another occupied cell.
 const cells=columns.flatMap(j=>rows.map(i=>[i,j]))
 const from=start?cells.findIndex(([i,j])=>start[0]===i&&start[1]===j):0
 let count=0
 for(const [i,j] of cells.slice(from)){
  if(count>=assetIds.length)break
  if(!slots[i][j]||(start&&start[0]===i&&start[1]===j))slots[i][j]=assetIds[count++]
 }
 return count
}
