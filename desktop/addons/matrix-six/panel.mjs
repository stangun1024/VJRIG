// The fixed compatibility layout and independent docks use the same renderers.
export function panel(ctx,markup){
 const {root,matrix,signal,fixed}=ctx
 if(!fixed){
  const style=root.getRootNode().querySelector('link')
  style.href=new URL('./panels.css',import.meta.url).href
  root.style.setProperty('--rows',matrix.indices.length)
  root.style.setProperty('--cols',matrix.columns.length)
  root.innerHTML=markup()
 }
 const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)]
 function watch(fn){
  matrix.listeners.add(fn)
  signal.addEventListener('abort',()=>matrix.listeners.delete(fn),{once:true})
  fn()
 }
 return {$,all,watch,button:key=>$('[data-act="'+key+'"]')}
}
export function slider(el,value){
  if(+el.value!==value)el.value=value
  const pct=(value-Number(el.min||0))/(Number(el.max||100)-Number(el.min||0))
  el.style.setProperty('--fill',100*pct+'%')
 }
