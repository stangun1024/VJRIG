import {needsInputMigration,usesMixNodes} from '../sdk/compatibility.mjs'
import {modes} from '../sdk/channel-state.mjs'

export const isMix=n=>n?.addon==='video.mix'||n?.addon==='video.blend'
export const faders=g=>usesMixNodes(g.video)?g.video.nodes.filter(n=>n.addon==='video.blend'):[]
export function primary(g){
 const nodes=faders(g)
 return nodes.find(n=>n.id===g.video.primary)??nodes[0]
}
export const slot=(i,deck)=>({key:i===0?'in':i===1?'over':'slot'+(i+1),opacity:100,blend:'source-over',...(deck?{deck}:{})})
export const mixKeys=n=>n.settings.slots.map(s=>s.key)
export const mixValueKey=n=>'inputs:node:'+n.id
// The engine holds live values in a Map, the controller receives plain records.
export function mixSlots(n,values,saved=n?.settings?.slots){
 if(!isMix(n))return
 const key=mixValueKey(n)
 return (values?.get?values.get(key):values?.[key])??saved
}
// Wires and MIDI use fixed keys. Numbers describe the current stacking order.
export function mixSlotLabel(n,key,slots=n.settings?.slots){
 if(n.addon==='video.blend')return key==='in'?'A':'B'
 const i=slots?.findIndex(s=>s.key===key)??-1
 return i<0?key:String(i+1)
}
export function checkMix(n,g){
 const {slots,amount}=n.settings??{},ab=n.addon==='video.blend'
 if(!Array.isArray(slots)||!slots.length||slots.some(s=>!s||typeof s.key!=='string'||!/^(in|over|slot[0-9]+)$/.test(s.key)||
    !Object.hasOwn(modes,s.blend)||!Number.isFinite(s.opacity)||s.opacity<0||s.opacity>100||
    ['mute','solo'].some(k=>s[k]!==undefined&&typeof s[k]!=='boolean')||
    s.deck!==undefined&&!g.decks.includes(s.deck))||new Set(mixKeys(n)).size!==slots.length||
    ab&&(slots.some(s=>s.blend!=='source-over')||mixKeys(n).join(',')!=='in,over'||!Number.isFinite(amount)||amount<0||amount>100))
  throw Error('MIX の入力または合成設定を確認してください')
}

export function changeInput(n,slots,key,field,value){
 const i=slots.findIndex(s=>s.key===key)
 const ab=n.addon==='video.blend'
 const next=slots.slice()
 if(i<0)throw Error('MIX の入力が見つかりません')
 if(field==='move'&&!ab&&[1,-1].includes(value)&&next[i+value]){
  next.splice(i+value,0,...next.splice(i,1))
 }else if(field==='opacity'&&Number.isFinite(value)&&value>=0&&value<=100||
   field==='blend'&&!ab&&Object.hasOwn(modes,value)||
   (field==='mute'||field==='solo')&&typeof value==='boolean'){
  next[i]={...slots[i],[field]:value}
 }else throw Error('MIX の入力設定が不正です')
 return next
}

// Auto assignments belong to stable input keys. Reordering slots never moves a wire.
export function assignDeck(video,deck,count){
 const n=video.nodes.find(n=>n.id===video.autoMix&&isMix(n))
 if(!n||n.addon==='video.blend'&&count>2)return
 for(const s of n.settings.slots){
  const to='node:'+n.id+'.'+s.key
  if(video.links.some(l=>l.to===to)||s.deck&&!video.disconnected?.includes(to))continue
  s.deck=deck
  if(video.disconnected)video.disconnected=video.disconnected.filter(p=>p!==to)
  return
 }
}
export function resizeMix(n,delta,blend='source-over'){
 const slots=n.settings.slots
 if(n.addon!=='video.mix')throw Error('A/B MIX は2入力固定です')
 if(delta>0){
  let i=0
  while(slots.some(s=>s.key===slot(i).key))i++
  slots.push({...slot(i),blend})
 }else if(slots.length>1)slots.pop()
}

// Template construction is the only place a deck count determines a MIX size.
export function seedMix(g,stack=false){
 const video=g.video
 const id=stack?'stack':'ab',addon=stack?'video.mix':'video.blend'
 const settings={slots:Array.from({length:stack?g.decks.length:2},(_,i)=>slot(i,g.decks[i]))}
 if(!stack){settings.amount=g.matrixSix?.cross??0;video.primary=id}
 video.nodes.unshift({id,addon,name:stack?'MIX':'A/B MIX',settings,resolution:'full'})
 for(const l of video.links)if(l.from==='mix.out')l.from='node:'+id+'.out'
 video.mixNodes=true
 video.autoMix=id
 for(const c of g.channels)delete c.bus
 if(g.matrixSix){delete g.matrixSix.ab;delete g.matrixSix.cross}
 return localizeInputs(g)
}

// Fold the old deck strip into the first mixer on each branch exactly once.
// The supplied port map includes both manual wires and automatic assignments.
export function localizeInputs(g,ports){
 if(!needsInputMigration(g))return g
 const rows=new Map(g.channels.map((c,i)=>[c.deck,g.matrixSix.rows[i]]))
 const targets=new Map()
 const solo=g.matrixSix.rows.some(r=>r.solo)
 for(const n of g.video.nodes.filter(isMix)){
  const inputs=n.settings.slots.map(s=>ports?ports.get('node:'+n.id+'.'+s.key):s.deck)
  const localSolo=inputs.every(d=>rows.has(d))&&inputs.some(d=>rows.get(d)?.solo)
  for(const [i,s] of n.settings.slots.entries()){
   const r=rows.get(inputs[i])
   if(!r)continue
   const deck=inputs[i]
   targets.set(deck,targets.has(deck)?null:n.id+'.'+s.key)
   s.opacity=s.opacity*r.opacity/100
   if(n.addon==='video.mix'&&s.blend==='source-over')s.blend=r.blend
   if(r.mute||solo&&!localSolo&&!r.solo)s.mute=true
   if(localSolo&&r.solo)s.solo=true
  }
 }
 for(const [id,key] of Object.entries(g.matrixSix.bindings??{})){
  const match=/^(opacity|mute|solo)\.(\d+)$/.exec(key)
  if(!match)continue
  const target=targets.get(g.channels[+match[2]]?.deck)
  if(target)g.matrixSix.bindings[id]=match[1]+'.'+target
 }
 for(const r of rows.values())Object.assign(r,{opacity:100,blend:'source-over',mute:false,solo:false})
 g.video.localInputs=true
 return g
}
