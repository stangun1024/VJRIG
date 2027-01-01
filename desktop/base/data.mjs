import {normalizeSearch as normalize,searchQuery} from './search.mjs'
export function createData(assets){
 const index=new WeakMap()
 function entry(a){
  let e=index.get(a)
  if(e&&e.revision===a.revision&&e.name===a.name&&e.tags===a.tags&&e.cues===a.cues)return e
  const title=normalize(a.name),tags=a.tags.map(normalize)
  const fields=[title,...tags,...a.cues.filter(c=>c.approved).map(c=>normalize(c.name))]
  e={name:a.name,revision:a.revision,tags:a.tags,cues:a.cues,title,normalizedTags:tags,fields}
  index.set(a,e)
  return e
 }
 const view=(a,reason='')=>Object.freeze({assetId:a.id,title:a.name,reason,tags:Object.freeze([...a.tags]),offline:!!a.offline,
  revision:a.revision,durationUs:Math.round(a.len*1e6),
  cues:Object.freeze(a.cues.filter(c=>c.approved).map(c=>Object.freeze({
   cueId:c.id,name:c.name,startUs:Math.round(c.pos*1e6),endUs:c.end==null?null:Math.round(c.end*1e6)
  })))})
 function search({query='',online=false,limit=24}={}){
  if(typeof query!=='string'||!Number.isInteger(limit)||limit<1||limit>500)throw Error('検索条件を確認してください')
  const {text:q,terms,matches}=searchQuery(query)
  const buckets=[[],[],[],[]]
  for(const a of assets()){
   if(a.archived||online&&a.offline)continue
   const {title,normalizedTags:tags,fields}=entry(a)
   if(!matches(fields))continue
   const rank=!q?0:title===q?0:tags.includes(q)?1:title.includes(q)?2:3
   if(buckets[rank].length<limit)buckets[rank].push(a)
   if(buckets[0].length===limit)break
  }
  return Object.freeze(buckets.flat().slice(0,limit).map(a=>{
   const e=entry(a)
   const reasons=new Set()
   if(q)for(const term of terms){
    const i=e.fields.findIndex(s=>s.includes(term))
    reasons.add(i===0?(q===e.title?'素材名完全一致':'素材名'):i<=e.tags.length?'タグ':'キュー')
   }
   return view(a,[...reasons].join('・'))
  }))
 }
 return Object.freeze({search,get(assetId){
  const a=assets().find(x=>x.id===assetId&&!x.archived)
  return a?view(a):null
 }})
}
