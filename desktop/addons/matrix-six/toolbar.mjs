import {panel} from './panel.mjs'
import {toolbar} from './view.mjs'

export function activate(ctx){
 const {matrix,sdk}=ctx
 const {$,all,button,watch}=panel(ctx,()=>toolbar(matrix))
 const groups=all('[data-group]'),status=$('#save')
 button('midi').hidden=sdk.state.graph.disabled.includes('midi')
 $('header').onclick=e=>{
  const el=e.target.closest('button')
  if(!el)return
  if(el.dataset.act)matrix.action(el.dataset.act)
  if(el.dataset.group!=null)matrix.dispatch('group.'+el.dataset.group)
 }
 watch(()=>{
  const {guard,editing,drawer,saved}=matrix.status()
  if(status.textContent!==saved)status.textContent=saved
  for(const b of groups)b.setAttribute('aria-pressed',matrix.data.groups[b.dataset.group])
  button('live').setAttribute('aria-expanded',drawer)
  button('live').classList.toggle('on',!!sdk.board.read('matrix:logo')?.onAir||!!Object.keys(sdk.board.read('matrix:fx')??{}).length)
  button('black').classList.toggle('on',sdk.state.fx.black)
  button('edit').classList.toggle('on',editing)
  const label='差替確認 '+(guard?'ON':'OFF')
  if(button('unlock').textContent!==label)button('unlock').textContent=label
  button('unlock').classList.toggle('on',!guard)
 })
}
