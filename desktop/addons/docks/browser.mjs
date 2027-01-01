import {connect,esc,clock} from './shared.mjs'
import {entries,resolveSlot,keyOf} from '../sdk.mjs'
export function activate(ctx){
 const {root:r,links,settings:s}=ctx
 r.innerHTML='<div class="line"><select aria-label="プレイリスト・分類"></select><input type="search" placeholder="素材・タグ・キュー" aria-label="検索"><button>キュー</button></div><div class="results"></div><div class="line"><button>‹</button><small></small><button>›</button></div>'
 const folder=r.querySelector('select'),search=r.querySelector('input'),tiles=r.querySelector('.results')
 const [cues,prev,next]=r.querySelectorAll('button')
 const order=document.createElement('select'),filter=document.createElement('select')
 order.setAttribute('aria-label','表示順')
 filter.setAttribute('aria-label','素材の絞り込み')
 for(const [v,t] of [['new','追加日順'],['abc','名前順'],['length','長さ順']])order.add(new Option(t,v))
 for(const [v,t] of [['all','絞り込みなし'],['online','オンライン'],['short','90秒以内'],['candidate','未承認キュー'],['scene','登場区間あり']])filter.add(new Option(t,v))
 order.value=s.order??'new';filter.value=s.filter??'all'
 const list=document.createElement('button')
 next.after(order,filter,list)
 const target=connect(ctx,[...(ctx.place?[['place','枠に配置']]:[]),['select','共通選択']],'select')
 const link=document.createElement('button')
 link.textContent='連動'
 link.title='プレイリスト一覧に追従'
 folder.after(link)
 search.value=s.search??''
 let page=Number.isInteger(s.page)?s.page:0
 // Older layouts may refer to a fixed tag, or to a shortcut removed on another page.
 function resolveFolder(id,categories){
  return typeof id==='string'&&!categories.some(c=>c.id===id)?0:id
 }
 function draw(){
  const folders=links.folders(),categories=links.categories()
  const current=resolveFolder((s.linked?ctx.sdk.board.read('folder')?.id:null)??s.folder??0,categories)
  const category=categories.find(c=>c.id===current)
  const all=links.assets().filter(x=>{
   if(category&&!links.matches(x,current,category.name))return false
   switch(filter.value){
    case 'short':return x.len<=90
    case 'online':return !x.offline
    case 'scene':return x.scenes?.length
    case 'candidate':return x.cues.some(c=>!c.approved)
    default:return true
   }
  })
  if(order.value==='abc')all.sort((a,b)=>a.name.localeCompare(b.name,'ja'))
  if(order.value==='length')all.sort((a,b)=>a.len-b.len)
  tiles.classList.toggle('list',!!s.list)
  list.textContent=s.list?'グリッド':'リスト'
  const files=new Map(all.map(x=>[x.id,x]))
  folder.replaceChildren(new Option('すべての素材','0'))
  for(const [name,items] of [['プレイリスト',folders],['タグ',categories.filter(c=>c.tag)],['ライブラリ',categories.filter(c=>!c.tag)]]){
   if(!items.length)continue
   const group=document.createElement('optgroup')
   group.label=name
   group.append(...items.map(f=>new Option(f.name,f.id)))
   folder.append(group)
  }
  if(current&&!category&&!folders.some(f=>f.id===current))folder.add(new Option('削除済み',current))
  folder.value=current
  link.classList.toggle('on',!!s.linked)
  cues.classList.toggle('on',!!s.cues)
  const items=entries(files,folders,{folder:category?0:+folder.value,search:search.value,cues:s.cues,archived:current==='archive',details:true})
  const count=Math.max(1,Math.ceil(items.length/48))
  page=Math.max(0,Math.min(page,count-1))
  prev.disabled=!page;next.disabled=page>=count-1
  r.querySelector('small').textContent=items.length+' 件 · '+(page+1)+' / '+count
  const visible=items.slice(page*48,page*48+48)
  const picked=ctx.sdk.board.read('browser:'+ctx.id)??ctx.sdk.board.read('browser')
  if(!links.assets().length){
   tiles.innerHTML='<div class="firstAsset"><strong>最初の素材を追加</strong><span>動画・静止画を選ぶか、ここにドロップ</span><button>＋ 素材を追加</button></div>'
   tiles.onclick=null
   tiles.oncontextmenu=null
   tiles.querySelector('button').onclick=links.browse
   return
  }
  tiles.innerHTML=visible.map((slot,i)=>{
   const {file,cue,error}=resolveSlot(files,slot)
   const name=esc((cue?cue.name+' · ':'')+file.name)
   const pos=cue?Math.round((cue.pos+cue.offset)*1e6):file.poster||0
   const active=picked&&picked.assetId===file.id&&picked.cueId===(cue?.id??null)
   return '<button data-idx="'+i+'" class="'+(active?'on':'')+'" title="'+name+'" '+(error?'':'draggable="true"')+'>'+
    (error?'OFFLINE':'<img draggable="false" loading="lazy" alt="" src="frame://'+file.id+'/'+pos+'">')+
    '<span>'+(cue?clock(cue.pos)+' ':'')+name+'</span></button>'
  }).join('')||'<small>該当する素材がありません</small>'
  tiles.oncontextmenu=e=>{
   const slot=visible[e.target.closest('[data-idx]')?.dataset.idx]
   if(!slot)return
   const {file,cue}=resolveSlot(files,slot)
   links.menus.asset(e,file.id,cue?.id,{source:ctx.id,place:ctx.place&&(()=>ctx.place(slot)),highlight:draw})
  }
  tiles.onclick=e=>{
   const slot=visible[e.target.closest('button')?.dataset.idx]
   if(!slot)return
   const {file,cue,error}=resolveSlot(files,slot),d=target()
   if(error&&d!=='select')return links.notice(error)
   if(d==='place'&&ctx.place)ctx.place(slot)
   else if(d==='select') links.select(file.id,cue?.id)
   else if(ctx.sdk.state.deck[d])links.load(file.id,cue?.id,d)
   else return links.notice(s.target==='place'?'クリップを追加するか、接続先を「共通選択」に変更してください':'接続先を選択してください')
   ctx.sdk.board.select(ctx.id,file.id,cue?.id??null)
   for(const b of tiles.querySelectorAll('button'))b.classList.toggle('on',b===e.target.closest('button'))
  }
  tiles.ondragstart=e=>{
   const slot=visible[e.target.closest('button')?.dataset.idx]
   if(!slot)return
   if(ctx.place)e.dataTransfer.setData('application/x-matrix-six',keyOf(slot))
   if(!slot.cueId)e.dataTransfer.setData('application/x-vj',String(slot))
   else if(!ctx.place)e.preventDefault()
  }
 }
 function change(values,p=0){page=p;ctx.change({...values,page});draw();tiles.scrollTop=0}
 folder.onchange=()=>{
  const id=/^\d+$/.test(folder.value)?+folder.value:folder.value
  if(s.linked)ctx.sdk.board.folder(id)
  else change({folder:id})
 }
 link.onclick=()=>change({linked:!s.linked,folder:ctx.sdk.board.read('folder')?.id??s.folder??0})
 order.onchange=()=>change({order:order.value})
 filter.onchange=()=>change({filter:filter.value})
 list.onclick=()=>change({list:!s.list},page)
 search.oninput=()=>change({search:search.value})
 window.addEventListener('vj-search',e=>{
  if(!s.linked)return
  search.value=e.detail
  ctx.sdk.board.folder(0)
  change({search:search.value})
 },{signal:ctx.signal})
 cues.onclick=()=>change({cues:!s.cues})
 prev.onclick=()=>change({},page-1)
 next.onclick=()=>change({},page+1)
 let initial=true
 if(s.linked&&s.folder!=null&&!ctx.sdk.board.read('folder'))ctx.sdk.board.folder(resolveFolder(s.folder,links.categories()))
 ctx.sdk.board.subscribe('folder',x=>{if(initial)draw();else if(s.linked&&x)change({folder:x.id})},ctx.signal)
 initial=false
 if(s.scroll>0)requestAnimationFrame(()=>{if(!ctx.signal.aborted)tiles.scrollTop=s.scroll})
 tiles.onscroll=()=>{if(tiles.clientHeight&&!ctx.signal.aborted)ctx.change({scroll:tiles.scrollTop})}
 return {refresh:draw}
}
