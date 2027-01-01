import {grid,esc,num,icon,time,poster} from './view.mjs'
import {groupMuted,waiting,mixedRows,level,matches,resolveSlot,keyOf} from './model.mjs'
import {panel} from './panel.mjs'

export function activate(ctx){
 const {sdk,matrix}=ctx
 const {inputs,indices,columns,files,data,playing,busy,position,modal,run,ingest,setSlot,swapSlots,fire,pick}=matrix
 const {slots}=data
 const {$,all,watch}=panel(ctx,()=>grid(matrix))
 const root=$('.board')
 const strips=indices.map(i=>$('[data-row="'+i+'"]'))
 const cell=(i,j)=>$('[data-at="'+i+','+j+'"]')
 const clips=indices.map(i=>columns.map(j=>cell(i,j)))
 const cueTime=c=>time(c.pos)+(c.end!=null?'–'+time(c.end)+(c.loop?' ↻':''):'')
 function paintCells(){
  for(const i of indices)for(const j of columns){
   const c=clips[i][j],id=slots[i][j],{file:x,cue,error}=resolveSlot(files,id)
   const label=id?(cue?cue.name+' · ':'')+(x?.name??'素材がありません'):'空き枠'
   c.title='L'+(i+1)+' / '+num(j+1)+'　'+label
   if(id&&error)c.title+='　'+error
   else if(cue)c.title+='　'+cueTime(cue)
   c.setAttribute('aria-label',c.title)
   c.draggable=!!id
   c.classList.toggle('offline',!!id&&!!error)
   c.dataset.error=error
   c.innerHTML=id?((!error?poster(x,cue):'')+(cue&&!error?'<b class="cue">CUE '+time(cue.pos)+'</b>':'')+'<span>'+esc(label)+'</span><i></i>'):icon('add')
  }
 }
 // Electron can send a click on release after a drop. Only a fresh press may trigger a clip.
 let dragged=false
 root.addEventListener('pointerdown',()=>{dragged=false})
 root.addEventListener('click',e=>{
  if(dragged&&e.detail>0)return
  const {at,col}=e.target.closest('button')?.dataset??{}
  if(at)pick(...at.split(',').map(Number))
  else if(col!=null)fire(+col)
 })
 root.addEventListener('contextmenu',e=>{
  const at=e.target.closest('[data-at]')?.dataset.at
  if(!at)return
  e.preventDefault()
  const [i,j]=at.split(',').map(Number)
  const {file}=resolveSlot(files,slots[i][j])
  const cues=file?.cues.filter(c=>c.approved)??[]
  modal('L'+(i+1)+'　/　列 '+(j+1),'<button data-option="import">ファイルから配置</button>'+
   (slots[i][j]?'<button data-option="remove">この枠から外す</button>':'')+
   (file&&(cues.length||slots[i][j]?.cueId)?'<hr><p>'+esc(file.name)+'　再生開始位置</p><button data-option="start">素材の先頭</button>'+
    cues.map(c=>'<button data-option="'+c.id+'">'+esc(c.name)+'　'+cueTime(c)+'</button>').join(''):''),op=>{
    if(op==='remove')setSlot(i,j,null)
    else if(op==='import')return ingest(null,[i,j])
    else setSlot(i,j,op==='start'?file.id:{assetId:file.id,cueId:+op})
   })
 })
 root.addEventListener('dragstart',e=>{
  dragged=true
  const at=e.target.closest('.clip')?.dataset.at
  if(at){
   matrix.draggedCell=at
   e.dataTransfer.effectAllowed='move'
   e.dataTransfer.setData('application/x-matrix-six-cell',at)
   return
  }
 })
 root.addEventListener('dragend',()=>{
  matrix.draggedCell=null
  for(const el of all('.clip.over'))el.classList.remove('over')
 })
 root.addEventListener('dragover',e=>{
  e.preventDefault()
  const target=e.target.closest('.clip')
  if(matrix.draggedCell)e.dataTransfer.dropEffect=target?'move':'none'
  target?.classList.add('over')
 })
 root.addEventListener('dragleave',e=>e.target.closest('.clip')?.classList.remove('over'))
 root.addEventListener('drop',e=>{
  e.preventDefault()
  const target=e.target.closest('.clip'),key=e.dataTransfer.getData('application/x-matrix-six')
  target?.classList.remove('over')
  dragged=true;e.stopPropagation()
  const at=target?.dataset.at.split(',').map(Number)
  if(matrix.draggedCell){
   const from=matrix.draggedCell
   matrix.draggedCell=null
   if(at&&e.dataTransfer.getData('application/x-matrix-six-cell')===from)swapSlots(from.split(',').map(Number),at)
   return
  }
  const [assetId,cueId]=key.split(':').map(Number)
  const slot=key&&files.has(assetId)&&(cueId?{assetId,cueId}:assetId)
  if(at&&slot)setSlot(...at,slot)
  else if(e.dataTransfer.files.length)run(()=>ingest([...e.dataTransfer.files],at))
 })
 let version
 watch(()=>{
  if(version!==matrix.version){version=matrix.version;paintCells()}
  const {deck}=sdk.state,effective=mixedRows(data,inputs.length)
  for(const i of indices){
   const a=deck[inputs[i]]
   strips[i].classList.toggle('selected',matrix.selected()===i)
   strips[i].classList.toggle('groupMuted',groupMuted(data,i))
   for(const j of columns){
    const c=clips[i][j],current=playing[i]===j&&matches(slots[i][j],a)
    c.classList.toggle('pending',busy.get(i)===j)
    c.classList.toggle('live',!!current&&a.onAir&&a.playing&&a.rate>0)
    c.classList.toggle('standby',!!current&&(!a.onAir||!a.playing||!a.rate))
    if(current)c.dataset.status=!a.playing||!a.rate?'PAUSE':!level(effective,i)?'MUTED':waiting(data,i,position())?'WAIT':'HOLD'
    const bar=c.querySelector('i')
    if(bar){
     const start=a.region?.pos??0,end=a.region?.end??files.get(a.id)?.len??1
     bar.style.transform='scaleX('+(current?Math.max(0,Math.min(1,(a.pos-start)/(end-start))):0)+')'
    }
   }
  }
  for(const j of columns){
   const filled=indices.filter(i=>slots[i][j])
   $('[data-col="'+j+'"]').classList.toggle('active',!!filled.length&&filled.every(i=>playing[i]===j&&matches(slots[i][j],deck[inputs[i]])))
  }
 })
}

export {pairedGrid as grid} from './paired.mjs'
