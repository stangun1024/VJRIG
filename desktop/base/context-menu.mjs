// The panel may have moved to a detached window since it was mounted.
export function contextMenu(event,title,items,valid=()=>true,{ready=()=>vj.inputReady(),positions}={}){
 const target=event.target,doc=target.ownerDocument,win=doc.defaultView
 if(event.defaultPrevented||target.closest('select,textarea,input:not([type=range],[type=checkbox])')||target.isContentEditable)return
 if(!ready()||document.querySelector('dialog[open]')||!items.some(item=>item?.run||item?.children?.length))return
 event.preventDefault()
 event.stopPropagation()
 const layer=doc.createElement('div')
 layer.className='contextLayer'
 layer.popover='manual'
 const abort=new AbortController(),signal=abort.signal
 const previous=doc.activeElement?.shadowRoot?.activeElement??doc.activeElement
 const stack=[]
 let timer
 function dismiss(){
  clearTimeout(timer)
  abort.abort()
  layer.remove()
  if(previous?.isConnected)previous.focus({preventScroll:true})
 }
 function truncate(depth){
  clearTimeout(timer)
  while(stack.length>depth){
   const {menu,parent}=stack.pop()
   parent?.setAttribute('aria-expanded','false')
   menu.remove()
  }
 }
 function show(label,items,parent){
  const depth=stack.length
  const menu=doc.createElement('div'),heading=doc.createElement('strong'),buttons=[]
  menu.setAttribute('role','menu')
  menu.setAttribute('aria-label',label)
  heading.textContent=heading.title=label
  menu.append(heading)
  const level={menu,buttons,parent}
  stack.push(level)
  function branch(b,children,focus){
   clearTimeout(timer)
   if(stack[depth+1]?.parent!==b){
    truncate(depth+1)
    if(children){
     b.setAttribute('aria-expanded','true')
     show(b.textContent,children,b)
    }
   }
   if(focus)stack[depth+1]?.buttons[0].focus({preventScroll:true})
  }
  for(const item of items){
   if(!item?.run&&!item?.children?.length)continue
   const b=doc.createElement('button')
   b.type='button'
   b.setAttribute('role','menuitem')
   b.textContent=b.title=item.label
   b.tabIndex=-1
   if(item.group&&buttons.length)b.classList.add('group')
   if(item.danger)b.classList.add('danger')
   if(item.children){
    b.setAttribute('aria-haspopup','menu')
    b.setAttribute('aria-expanded','false')
    b.onclick=()=>branch(b,item.children,true)
   }else b.onclick=async()=>{
    if(signal.aborted)return
    dismiss()
    if(!ready()||document.querySelector('dialog[open]'))return
    try{
     if(!target.isConnected||!valid())return notice('対象が変わりました。もう一度選んでください')
     await item.run()
    }catch(error){notice(error.message)}
   }
   b.onpointerenter=()=>{
    clearTimeout(timer)
    timer=setTimeout(()=>branch(b,item.children,false),150)
   }
   menu.append(b)
   buttons.push(b)
  }
  if(!depth&&positions){
   const row=doc.createElement('div')
   row.className='contextPositions'
   row.setAttribute('role','group');row.setAttribute('aria-label','追加位置')
   const caption=doc.createElement('span')
   caption.textContent='追加位置';row.append(caption)
   for(const option of positions.options){
    const b=doc.createElement('button')
    b.textContent=option.text;b.type='button';b.tabIndex=-1
    b.setAttribute('aria-label',option.text+'に追加')
    b.setAttribute('aria-pressed',option.selected)
    b.onclick=()=>{
     truncate(1);positions.value=option.value
     for(const other of row.querySelectorAll('button'))other.setAttribute('aria-pressed',other===b)
    }
    row.append(b);buttons.push(b)
   }
   row.onpointerenter=()=>truncate(1)
   menu.append(row)
  }
  menu.onpointerenter=()=>clearTimeout(timer)
  menu.onscroll=()=>truncate(depth+1)
  layer.append(menu)
  const rect=(parent??target).getBoundingClientRect()
  const keyboard=!event.clientX&&!event.clientY
  let x=keyboard?rect.left:event.clientX,y=keyboard?rect.bottom:event.clientY
  if(parent){
   // Keep cascading in the same direction when the first submenu opens to the left.
   const right=win.innerWidth-rect.right,left=rect.left,width=menu.offsetWidth+11
   const preferLeft=stack[depth-1].left??(right<width*(items.some(i=>i.children)?2:1)&&left>right)
   level.left=preferLeft?left>=width||left>right:right<width&&left>right
   x=level.left?rect.left-menu.offsetWidth-5:rect.right+5
   y=rect.top-35
  }
  menu.style.left=Math.max(6,Math.min(x,win.innerWidth-menu.offsetWidth-6))+'px'
  menu.style.top=Math.max(6,Math.min(y,win.innerHeight-menu.offsetHeight-6))+'px'
 }
 // Consume outside clicks so dismissing over a pad cannot trigger playback.
 layer.onclick=e=>{if(e.target===layer)dismiss()}
 layer.oncontextmenu=e=>{e.preventDefault();dismiss()}
 for(const type of ['blur','resize','pagehide'])win.addEventListener(type,dismiss,{signal})
 win.addEventListener('keydown',e=>{
  e.preventDefault()
  e.stopImmediatePropagation()
  clearTimeout(timer)
  const depth=Math.max(0,stack.findIndex(row=>row.buttons.includes(doc.activeElement)))
  const {buttons,parent}=stack[depth]
  const i=buttons.indexOf(doc.activeElement),n=buttons.length
  if(e.key==='ArrowLeft'&&parent){truncate(depth);parent.focus();return}
  if(e.key==='ArrowRight'&&buttons[i]?.hasAttribute('aria-haspopup')){buttons[i].click();return}
  if(['ArrowDown','ArrowUp','Home','End'].includes(e.key))truncate(depth+1)
  switch(e.key){
   case 'Escape':case 'Tab':dismiss();break
   case 'ArrowDown':buttons[(i+1)%n].focus();break
   case 'ArrowUp':buttons[(i+n-1)%n].focus();break
   case 'Home':buttons[0].focus();break
   case 'End':buttons[n-1].focus();break
   case 'Enter':case ' ':if(!e.repeat)buttons[i]?.click();break
  }
 },{capture:true,signal})
 doc.body.append(layer)
 layer.showPopover()
 show(title,items)
 stack[0].buttons[0].focus({preventScroll:true})
}
