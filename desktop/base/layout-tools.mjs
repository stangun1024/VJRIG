import {make} from './layout-grid.mjs'
import {item,leaf,split} from './layout-tree.mjs'
// Move the live controls, preserving their event handlers, canvas and focused deck.
export function captureNodes(map){
 const nodes={},undo=[]
 for(const [key,value] of Object.entries(map)){
  if(!value)continue
  const group=Array.isArray(value)
  const holder=group?make('div','dk-bundle'):value
  for(const el of group?value:[value]){
   const mark=document.createComment(key)
   el.before(mark)
   if(group)holder.append(el)
   undo.unshift(()=>mark.replaceWith(el))
  }
  nodes[key]=holder
 }
 return {nodes,release(){undo.forEach(fn=>fn())}}
}
export function overview(){
 return split('x',.36,split('y',.7,leaf(item('dock.program')),leaf(item('dock.fade'))),leaf(item('dock.overview')))
}

