import {move} from './layout-tree.mjs'

export const make=(name,cls='',text='')=>{
 const node=document.createElement(name)
 node.className=cls;node.textContent=text
 return node
}
export function button(text,title,fn){
 const b=make('button','',text)
 b.title=title;b.setAttribute('aria-label',title);b.onclick=fn
 return b
}
function setRatio(el,node,bar,value){
 const a=node.ratio=Math.max(.05,Math.min(.95,value)),b=1-a
 el.style.setProperty('--tracks','minmax(0,'+a+'fr) 6px minmax(0,'+b+'fr)')
 bar.setAttribute('aria-valuenow',Math.round(a*100))
}
// Match the native grids, including their different gutters, without moving live controls.
export function alignFixed(stage,tree,bounds){
 function place(el,node){
  if(node.tabs)return bounds[node.tabs[0].addon]
  const a=place(el.firstElementChild,node.first),b=place(el.lastElementChild,node.second)
  const x=node.dir==='x'
  const first=x?a.right-a.left:a.bottom-a.top
  const second=x?b.right-b.left:b.bottom-b.top
  const gap=Math.max(0,x?b.left-a.right:b.top-a.bottom)
  el.style.setProperty('--fixed-tracks',first+'px '+gap+'px minmax(0,1fr)')
  if(first>0&&second>0)setRatio(el,node,el.children[1],first/(first+second))
  return {left:Math.min(a.left,b.left),top:Math.min(a.top,b.top),
   right:Math.max(a.right,b.right),bottom:Math.max(a.bottom,b.bottom)}
 }
 const r=place(stage.firstElementChild,tree)
 Object.assign(stage.style,{left:r.left+'px',top:r.top+'px',width:(r.right-r.left)+'px',height:(r.bottom-r.top)+'px'})
}
function separator(el,node,record){
 const bar=make('div','dk-divider')
 bar.setAttribute('role','separator')
 const x=node.dir==='x'
 bar.setAttribute('aria-orientation',x?'vertical':'horizontal')
 const set=n=>setRatio(el,node,bar,n)
 set(node.ratio);bar.tabIndex=0
 bar.onpointerdown=e=>{
  if(e.button!==0)return
  e.preventDefault()
  const bounds=el.getBoundingClientRect()
  bar.setPointerCapture(e.pointerId)
  let started=false
  bar.onpointermove=e=>{
   if(!started){record();started=true}
   set(x?(e.clientX-bounds.x)/bounds.width:(e.clientY-bounds.y)/bounds.height)
  }
  bar.onlostpointercapture=()=>{bar.onpointermove=null}
 }
 bar.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault();record();set(node.ratio+(['ArrowLeft','ArrowUp'].includes(e.key)?-.025:.025))
 }
 return bar
}

export function buildGrid(tree,stage,{editing,resize,tabTitle,panelBody,previewButton,focus,record,changed,checkClips,openMenu,apply}){
 let drag=null
 function build(node){
  if(!node.tabs){
   const box=make('div','dk-split dk-'+node.dir)
   const bar=separator(box,node,resize)
   if(!editing)bar.tabIndex=-1
   box.append(build(node.first),bar,build(node.second))
   return box
  }
  const group=make('div','dk-group'),tabs=make('div','dk-tabs'),contents=make('div','dk-contents')
  group.append(tabs,contents)
  const bodies=new Map()
  const show=()=>{
   group.dataset.active=node.active
   for(const [id,{tab,body,toggle}] of bodies){
    tab.setAttribute('aria-pressed',id===node.active)
    body.hidden=id!==node.active
    if(toggle)toggle.hidden=body.hidden
   }
  }
  for(const panel of node.tabs){
   const label=tabTitle(panel)
   const tab=button(label,label,()=>{
    if(node.active!==panel.id){
     if(editing)record()
     node.active=panel.id;show();changed()
     checkClips()
    }
    focus(panel.id)
   })
   tab.dataset.panel=panel.addon;tab.draggable=editing
   tab.ondragstart=e=>{
    drag=panel.id;e.dataTransfer.setData('application/x-vj-layout',panel.id)
    e.dataTransfer.effectAllowed='move'
   }
   tab.ondragend=()=>{drag=null;clearDrop()}
   const body=panelBody(panel)
   const toggle=editing&&previewButton(panel,body)
   if(toggle)group.append(toggle)
   bodies.set(panel.id,{tab,body,toggle})
   tabs.append(tab);contents.append(body)
  }
  if(!editing&&node.tabs.length===1)tabs.hidden=true
  if(editing){
   const side=e=>{
    const r=group.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height
    if(tabs.contains(e.target))return 'tab'
    return x<.25?'left':x>.75?'right':y<.25?'top':y>.75?'bottom':'tab'
   }
   group.ondragover=e=>{
    if(!drag)return
    e.preventDefault();clearDrop();group.dataset.drop=side(e)
   }
   group.ondrop=e=>{
    if(!drag)return
    e.preventDefault();e.stopPropagation()
    const id=drag
    drag=null;clearDrop()
    const target=node.active===id?node.tabs.find(t=>t.id!==id)?.id:node.active
    if(target)apply(move(tree,id,target,side(e)),id)
   }
   contents.inert=true
   group.onpointerdown=e=>{if(!tabs.contains(e.target))focus(node.active)}
   group.oncontextmenu=e=>{
    if(!editing||drag)return
    const tab=e.target.closest('[data-panel]')
    if(tab)tab.click()
    else focus(node.active)
    openMenu(e,group)
   }
  }
  show()
  return group
 }
 function clearDrop(){for(const el of stage.querySelectorAll('[data-drop]'))delete el.dataset.drop}
 return build(tree)
}
