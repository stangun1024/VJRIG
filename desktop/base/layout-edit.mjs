// Undo and failed-save recovery share a snapshot. Cancel returns to the
// pre-edit layout, including any pending live changes.
export function layoutEdit(sdk,read,restore){
 let original
 const editedPages=new Set(),removed=new Set()
 const history={
  capture:()=>structuredClone({...read(),removed}),
  restore(prev){
   removed.clear()
   for(const key of prev.removed)removed.add(key)
   restore(prev)
  }
 }
 function snapshot(){
  const {tree,fixed,presets,pages}=read(),instances=sdk.modules.snapshot()
  for(const key of removed)delete instances[key]
  return structuredClone({version:2,tree:fixed?null:tree,presets,instances,...pages})
 }
 return {history,removed,snapshot,
  begin(dirty,page){
   editedPages.clear();removed.clear()
   if(page)editedPages.add(page)
   original=structuredClone({...read(),dirty})
  },
  record(mutate,page){
   if(mutate)sdk.draft.edit(mutate,history)
   else sdk.draft.recordLayout(history)
   if(page)editedPages.add(page)
  },
  finish(){
   const initial=original
   original=null
   removed.clear();editedPages.clear()
   return initial
  },
  names:()=>[...editedPages].join('、'),
  captureDraft:()=>({snapshot:history.capture(),names:[...editedPages]}),
  resumeDraft({snapshot,names}){
   for(const name of names)editedPages.add(name)
   sdk.draft.rebindLayout(history)
   history.restore(snapshot)
  }
 }
}
