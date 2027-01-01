import {routingInfo} from './channel-model.mjs'
// A route can reach PROGRAM before its deck has loaded a first frame.
export function protectLoad(deck,id,managed){
 const target=deck[id]
 return !!(target?.onAir||managed&&target?.routed&&Object.values(deck).some(d=>d.onAir))
}

const list=ids=>ids.join('・').toUpperCase()
function paths(graph){
 return graph.channels?.map(c=>[c.deck,c.bus])??graph.inputs
}
export function outputImpact(state,next,{workspace=false,settings={},previous={}}={}){
 const {graph,deck,mixerLive}=state
 const removed=graph.decks.filter(d=>!next.decks.includes(d))
 const loaded=Object.keys(deck).filter(d=>deck[d].id)
 const live=loaded.filter(d=>deck[d].onAir)
 const changes=[]
 if(removed.length)changes.push('デッキ '+list(removed)+(workspace?' を外します。':' の再生と枠の割り当てを解除します。'))
 const changed=JSON.stringify(paths(graph))!==JSON.stringify(paths(next))||
  routingInfo(graph).mode!==routingInfo(next).mode||graph.mixer!==next.mixer
 if(workspace){
  if(!loaded.length&&!mixerLive?.logo?.assetId&&!state.projecting&&!state.active?.length&&
   !previous.layers?.visible&&!settings.layers?.visible&&!graph.layers.length&&!next.layers.length)return []
  changes.unshift('デッキ '+graph.decks.length+' 台 → '+next.decks.length+' 台。'+(live.length?'現在送出中 '+list(live)+'。':''))
  if(next.channels){
   const info=routingInfo(next)
   const buses=info.buses.map(bus=>{
    const ids=next.channels.filter(c=>c.bus===bus).map(c=>c.deck)
    return ids.length?(info.labels?.[bus]??bus)+' ['+list(ids)+']':''
   }).filter(Boolean)
   changes.push((info.detail??info.title)+'　'+buses.join('　'))
  }else changes.push('入力 '+list(next.inputs))
  if(mixerLive?.logo?.assetId)changes.push('送出中のロゴを解除します。')
  const active=state.active??[]
  if(active.some(id=>['video.camera','video.spoutin','video.ndiin'].includes(id)))changes.push('カメラ・外部映像入力を停止します。')
  const sinks=[['spout','Spout'],['ndiout','NDI'],['recorder','録画']].filter(([id])=>active.includes(id))
  if(sinks.length)changes.push('切り替え後の PROGRAM も引き続き出力します　'+sinks.map(([,name])=>name).join('、'))
  const device=id=>state.audio?.devices.find(d=>d.deviceId===id)?.label||(id?'指定した機器':'既定')
  const program=s=>s.audio?device(s.programDevice):'OFF'
  if(!!previous.audio!==!!settings.audio||previous.programDevice!==settings.programDevice)
   changes.push('本番音声　'+program(previous)+' → '+program(settings))
  if(previous.phonesDevice!==settings.phonesDevice||previous.phonesVolume!==settings.phonesVolume||state.audio?.enabled.length)
   changes.push('試聴　'+(settings.phonesDevice?device(settings.phonesDevice):'未選択')+'　'+(settings.phonesVolume??25)+'%（CUE は解除）')
  changes.push('共通のデッキは再生を引き継ぎます。合成・音声設定を切り替えるため、本番出力が変わる場合があります。')
 }else if(changed&&loaded.length)changes.push('本番出力が変わる可能性があります。')
 return changes
}
