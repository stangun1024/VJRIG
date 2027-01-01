import {tray,esc,time,poster,colors,num} from './view.mjs'
import {entries,resolveSlot,keyOf} from './model.mjs'
import {panel} from './panel.mjs'

export function activate(ctx){
 const {matrix,sdk,signal}=ctx
 const {data,files,arm,save}=matrix
 const {$,all,button,watch}=panel(ctx,tray)
 const root=$('.tray')
 let list=[]
 let bank=Number.isInteger(ctx.settings?.bank)&&data.bins[ctx.settings.bank]?ctx.settings.bank:data.bin
 // Pin each visible tray's bank before the shared default changes on reload.
 const rememberBank=()=>{if(ctx.settings?.bank!==bank)ctx.change?.({bank})}
 const trays=matrix.trays??=new Set()
 trays.add(rememberBank)
 signal.addEventListener('abort',()=>trays.delete(rememberBank),{once:true})
 const pageSize=48,bin=()=>data.bins[bank]
 const cueTime=c=>time(c.pos)+(c.end!=null?'–'+time(c.end)+(c.loop?' ↻':''):'')
 function folderOptions(){
  const missing=bin().folder&&!matrix.folders.some(f=>f.id===bin().folder)
  $('#folder').innerHTML='<option value="0">すべての素材</option>'+
   (missing?'<option value="'+bin().folder+'">削除済み</option>':'')+
   matrix.folders.map(f=>'<option value="'+f.id+'">'+esc(f.name)+'</option>').join('')
  $('#folder').value=bin().folder
 }
 function library(){
  const b=bin()
  list=entries(files,matrix.folders,b)
  for(const el of all('[data-bin]'))el.setAttribute('aria-pressed',+el.dataset.bin===bank)
  button('cues').setAttribute('aria-pressed',b.cues)
  if($('#search').value!==b.search)$('#search').value=b.search
  folderOptions()
  const pages=Math.max(1,Math.ceil(list.length/pageSize))
  b.page=Math.min(b.page,pages-1)
  $('#count').textContent=list.length+' 件'+(pages>1?' · '+(b.page+1)+'/'+pages:'')
  $('#pages').hidden=pages===1
  button('prev').disabled=!b.page
  button('next').disabled=b.page>=pages-1
  const tray=$('#library'),start=b.page*pageSize
  tray.innerHTML=list.slice(start,start+pageSize).map((slot,n)=>{
   const {file:x,cue}=resolveSlot(files,slot)
   const label=cue?cue.name+' · '+x.name:x.name
   return '<button class="tile'+(keyOf(matrix.armed)===keyOf(slot)?' chosen':'')+'" draggable="'+(!x.offline)+'" data-file="'+x.id+'" data-entry="'+(start+n)+'" title="'+esc(label+(cue?'　'+cueTime(cue):''))+'" '+(x.offline?'disabled':'')+'>'+
    (x.offline?'':poster(x,cue))+'<small>'+(x.offline?'OFFLINE':cue?cueTime(cue):x.photo?'IMAGE':time(x.len))+'</small><span>'+esc(label)+'</span></button>'
  }).join('')||'<span class="empty">'+(!files.size?'ここに素材をドロップ、または「素材追加」から読み込み':b.cues?'該当する承認済みキューがありません':'該当する素材がありません')+'</span>'
  tray.scrollLeft=b.scroll
 }
 const sheet=ctx.root.getRootNode().querySelector('link')
 sheet.addEventListener('load',()=>{$('#library').scrollLeft=bin().scroll},{signal,once:true})
 function browse(change){
  Object.assign(bin(),{page:0,scroll:0},change)
  arm(null);matrix.invalidate();save(250)
 }
 function switchBin(index){
  if(index===bank)return
  bank=data.bin=index
  for(const remember of trays)remember()
  arm(null);matrix.invalidate();save()
 }
 root.oncontextmenu=e=>{
  const slot=list[e.target.closest('[data-entry]')?.dataset.entry]
  if(!slot)return
  const {file,cue}=resolveSlot(files,slot)
  const source=ctx.fixed?'matrix-'+bank:ctx.id
  sdk.menus.asset(e,file.id,cue?.id,{source,place:()=>arm(slot,source)})
 }
 root.onclick=e=>{
  const {act,entry,bin:tab}=e.target.closest('button')?.dataset??{}
  if(tab!=null)return switchBin(+tab)
  if(entry!=null)return arm(keyOf(matrix.armed)===keyOf(list[entry])?null:list[entry],ctx.fixed?'matrix-'+bank:ctx.id)
  if(act==='cues')return browse({cues:!bin().cues})
  if(act==='prev'||act==='next')return browse({page:bin().page+(act==='next'?1:-1)})
  if(act==='place')return matrix.placeNext()
  if(act==='import')return matrix.run(()=>matrix.ingest())
  if(act==='fill')return matrix.fill(list)
  if(act)matrix.action(act)
 }
 $('#search').oninput=e=>browse({search:e.target.value})
 $('#folder').oninput=e=>browse({folder:+e.target.value})
 root.ondragstart=e=>{
  const entry=e.target.closest('[data-entry]')?.dataset.entry
  if(entry!=null)e.dataTransfer.setData('application/x-matrix-six',keyOf(list[entry]))
 }
 root.ondragover=e=>e.preventDefault()
 root.ondrop=e=>{
  e.preventDefault();e.stopPropagation()
  if(e.dataTransfer.files.length)matrix.run(()=>matrix.ingest([...e.dataTransfer.files]))
 }
 $('#library').onwheel=e=>{
  if(e.deltaY){e.preventDefault();e.currentTarget.scrollLeft+=e.deltaY}
 }
 $('#library').onscroll=e=>{
  if(!e.currentTarget.clientWidth||!sdk.active()||e.currentTarget.scrollLeft===bin().scroll)return
  bin().scroll=e.currentTarget.scrollLeft;save(450)
 }
 let last,chosen
 watch(()=>{
  const i=matrix.selected()
  const next=[matrix.mediaVersion,bank].join()
  if(last!==next){last=next;library()}
  if(chosen===matrix.armed&&button('place').dataset.layer===String(i))return
  chosen=matrix.armed
  button('place').dataset.layer=i
  button('place').textContent='L'+num(i+1)+' に配置'
  button('place').style.setProperty('--tone',colors[i%colors.length])
  button('place').disabled=!chosen
  for(const b of all('[data-entry]'))b.classList.toggle('chosen',keyOf(chosen)===keyOf(list[b.dataset.entry]))
 })
}

export {pairedGrid as grid} from './paired.mjs'
