import {gridState,freshRow} from './model.mjs'
import {createGrid} from './grid.mjs'
import {esc} from './view.mjs'

// A clip grid can also drive the two current mixer inputs without changing the mixer.
export function pairedGrid(sdk,links){
 const {graph}=sdk.state,inputs=[...graph.inputs],indices=[0,1]
 const options=sdk.settings('matrix.six'),columns=Array.from({length:options.columns},(_,i)=>i)
 const data={...gridState(graph.matrixSix),rows:indices.map(()=>freshRow(0)),groups:[],master:100}
 const files=new Map(),listeners=new Set()
 let active=0,timer,dirty=false,writing=Promise.resolve()
 const notify=links.notice
 const run=fn=>Promise.resolve().then(fn).catch(e=>notify(e.message))
 const update=()=>{for(const fn of listeners)fn()}
 const dialog=document.createElement('dialog')
 dialog.className='dk-dialog'
 function modal(title,html,handler){
  dialog.innerHTML='<h3>'+esc(title)+'</h3>'+html+'<button data-close>閉じる</button>'
  dialog.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   dialog.close()
   if(b.dataset.option!=null)run(()=>handler(b.dataset.option))
  }
  dialog.showModal()
 }
 function confirmAction(title,text,label,fn){
  modal(title,'<p>'+esc(text)+'</p><button data-option="ok">'+esc(label)+'</button>',fn)
 }
 function commit(){
  clearTimeout(timer)
  if(!dirty||sdk.signal.aborted)return writing
  dirty=false
  writing=sdk.saveGrid(structuredClone(gridState(data))).catch(e=>{dirty=true;throw e})
  return writing
 }
 function save(delay=0){
  dirty=true;clearTimeout(timer)
  if(delay)timer=setTimeout(()=>run(commit),delay)
  else run(commit)
 }
 function refresh(){
  files.clear()
  for(const x of links.assets())files.set(x.id,x)
  matrix.folders=links.folders()
  matrix.invalidate()
 }
 const matrix=createGrid({
  sdk,inputs,indices,columns,options,data,files,save,notify,update,modal,run,confirmAction,
  selected:()=>active,select(i){active=i;update()},editing:()=>false,resetEdit(){},
  guarded:()=>options.replace==='ask'||options.replace==='inherit'&&links.protected()
 })
 Object.assign(matrix,{listeners,position:()=>null})
 const off=sdk.subscribe(update)
 const escape=e=>{if(e.key==='Escape'&&matrix.armed)matrix.arm(null)}
 window.addEventListener('keydown',escape)
 document.body.append(dialog)
 refresh()
 return {
  stale:()=>JSON.stringify(options)!==JSON.stringify(sdk.settings('matrix.six')),
  matrix,refresh,place(slot){matrix.arm(slot);notify('配置する枠をクリック　・　Esc で解除')},
  async flush(){
   if(matrix.busy.size)throw Error('読み込みが終わってから切り替えてください')
   await commit()
  },
  dispose(){
   off();window.removeEventListener('keydown',escape);dialog.remove()
   clearTimeout(timer)
   if(dirty&&!sdk.signal.aborted)run(commit)
  }
 }
}
