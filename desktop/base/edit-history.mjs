// Only remember authored settings. Never rewind transport, decks or device handles.
const select=(g,keys)=>Object.fromEntries(keys.map(key=>[key,g[key]]))
import {sameData as same} from './state-changes.mjs'
export function editHistory(read,apply){
 const past=[],future=[]
 let busy=false,generation=0
 async function save(label,before,after,done){
  if(busy)throw Error('設定の適用中です')
  const current=read(),keys=Object.keys(before)
  if(!same(before,select(current,keys)))throw Error('設定が変更されました。画面を開き直してください')
  const next={...current,...structuredClone(after)}
  for(const k of keys)if(next[k]===undefined)delete next[k]
  const version=generation
  busy=true
  try{await apply(next);if(version===generation)done()}
  finally{busy=false}
 }
 function move(from,to,undo){
  const entry=from.at(-1)
  if(!entry)return
  const {label,before,after}=entry
  return save(label,undo?after:before,undo?before:after,()=>{from.pop();to.push(entry)})
 }
 return Object.freeze({
  commit(label,next,keys){
   const before=structuredClone(select(read(),keys)),after=structuredClone(select(next,keys))
   if(same(before,after))return
   return save(label,before,after,()=>{
    past.push({label,before,after});if(past.length>32)past.shift()
    future.length=0
   })
  },
  get previous(){return past.at(-1)?.label},get next(){return future.at(-1)?.label},
  undo:()=>move(past,future,true),redo:()=>move(future,past,false),
  clear(){generation++;past.length=0;future.length=0}
 })
}
