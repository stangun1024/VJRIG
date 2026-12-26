import {activate as toolbar} from './toolbar.mjs'
import {fixedPanels} from './view.mjs'
import {activate as sources} from './sources.mjs'
import {activate as layers} from './layers.mjs'
import {activate as clips} from './clips.mjs'
import {activate as cross} from './cross.mjs'
import {activate as output} from './output.mjs'
import {activate as detail} from './detail.mjs'
import {activate as tray} from './tray.mjs'

// Legacy geometry, same panel logic. Unmount completely while a custom tree is active.
export function fixedLayout(sdk,root,matrix){
 let controller,previews={}
 sdk.previews(()=>previews)
 function mount(){
  if(controller||sdk.signal.aborted||matrix.inputs.some(d=>!sdk.state.deck[d]))return
  controller=new AbortController()
  root.querySelector('footer').insertAdjacentHTML('beforebegin',fixedPanels(matrix))
  const ctx={sdk,matrix,root,fixed:true,signal:controller.signal,preview(canvas,target){previews[target()]=canvas}}
  for(const start of [toolbar,sources,layers,clips,cross,output,detail,tray])start(ctx)
 }
 function unmount(){
  if(!controller)return
  controller.abort();controller=null;previews={}
  root.querySelector('header')?.remove()
  root.querySelector('main')?.remove()
  root.querySelector('.tray')?.remove()
 }
 sdk.signal.addEventListener('abort',unmount)
 mount()
 return ()=>{unmount();return {nodes:{},release:mount}}
}
