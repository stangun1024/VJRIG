import {normalizeSearch,searchQuery} from './search.mjs'
// Keep plain asset IDs for full clips, including existing workspaces.
export const assetOf=slot=>slot?.assetId??slot
export const keyOf=slot=>assetOf(slot)+':'+(slot?.cueId??'')
export const matches=(slot,deck)=>!!slot&&assetOf(slot)===deck.id&&(slot.cueId??null)===(deck.region?.id??null)
export function resolveSlot(files,slot){
 const file=files.get(assetOf(slot))
 const cue=slot?.cueId==null?null:file?.cues.find(c=>c.id===slot.cueId)
 const error=!file||file.offline||file.archived?'OFFLINE':slot?.cueId!=null&&!cue?.approved?'CUE 無効':''
 return {file,cue,error}
}
export function entries(files,folders,bin){
 const selected=bin.folder?new Set(folders.find(f=>f.id===bin.folder)?.assets):null
 const {matches:matchesQuery}=searchQuery(bin.search)
 const list=[]
 for(const x of files.values()){
  if(!!x.archived!==!!bin.archived||selected&&!selected.has(x.id))continue
  const extra=bin.details?[x.file,...(x.scenes??[]).map(s=>s.name),...(bin.cues?[]:x.cues.map(c=>c.name))]:[]
  const text=normalizeSearch([x.name,...x.tags,...extra].join(' '))
  if(bin.cues){
   for(const c of x.cues){
    if(c.approved&&matchesQuery([text,normalizeSearch(c.name)]))list.push({assetId:x.id,cueId:c.id})
   }
  }else if(matchesQuery([text]))list.push(x.id)
 }
 return list
}
