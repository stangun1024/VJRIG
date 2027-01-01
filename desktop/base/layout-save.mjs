// Live panel changes are debounced. During editing, saveDraft owns the snapshot.
export function layoutSave({sdk,ui,editing,capture,saveStatus,notice}){
 let timer,dirty=false,writing=Promise.resolve()
 sdk.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
 function persist(){
  clearTimeout(timer)
  if(!dirty||editing()||sdk.signal.aborted)return writing
  const snapshot=capture()
  dirty=false
  writing=writing.catch(()=>{}).then(async()=>{
   if(sdk.signal.aborted||sdk.state.graph.ui!==ui)return
   await sdk.saveLayout(ui,snapshot)
   if(!sdk.signal.aborted)saveStatus(false)
  }).catch(e=>{
   if(sdk.signal.aborted)return
   dirty=true;saveStatus(true);notice('配置の保存に失敗　'+e.message);throw e})
  return writing
 }
 function changed(){
  if(editing())return
  dirty=true;clearTimeout(timer)
  timer=setTimeout(()=>persist().catch(()=>{}),220)
 }
 return {persist,changed,
  get dirty(){return dirty},
  save(){dirty=true;persist().catch(()=>{})},
  reset(pending=false){
   clearTimeout(timer)
   dirty=pending
   writing=Promise.resolve()
  }
 }
}
