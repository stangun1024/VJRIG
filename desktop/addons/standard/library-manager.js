export function create(sdk,shell){
// Batch selection belongs to the management screen. Only its current asset is
// shared with the deck controls and cue editor.
const libraryManager=(()=>{
 const picked=new Set()
 let visible=[],anchor=0
 const bar=shell.$('#selectionBar'),tabs=shell.$('#libraryTabs')
 const activeIds=()=>shell.folder==='archive'?[]:[...picked]
 function reset(id=0){
  picked.clear()
  if(id)picked.add(id)
  anchor=id
 }
 function drawTabs(){
  if(shell.page!=='library')return
  const list=shell.$('#tabList'),custom=shell.collections.has(shell.folder)
  const entry=(key,label,count)=>{
   const active=key===shell.folder
   return '<button data-act="folder" data-v="'+key+'" '+(shell.collections.has(key)?'data-folder="'+key+'" ':'')+
    'aria-pressed="'+active+'" title="'+shell.esc(label)+'"><span>'+shell.esc(label)+'</span><small>'+count+'</small></button>'
  }
  const builtins=shell.libraryFolders().filter(([k])=>k==='all'||k===shell.folder)
  list.innerHTML=builtins.map(([key,,name])=>entry(key,name,shell.db.files.filter(x=>shell.inFolder(x,key)).length)).join('')+
   [...shell.collections].map(([key,item])=>entry(key,item.name,shell.db.files.filter(x=>!x.archived&&item.assets.has(x.id)).length)).join('')
  for(const b of tabs.querySelectorAll('.icon'))b.hidden=!custom
  list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 function paint(){
  const n=picked.size,archived=shell.folder==='archive'
  for(const card of shell.$$('#results .asset')){
   const on=picked.has(+card.dataset.v)
   card.classList.toggle('selected',on)
   card.setAttribute('aria-pressed',on)
   card.querySelector('.assetPick').checked=on
  }
  const all=shell.$('#selectAll')
  all.disabled=!visible.length
  all.checked=n>0&&n===visible.length
  all.indeterminate=n>0&&!all.checked
  shell.$('#selectionCount').textContent=n?n+' / '+visible.length+' 件選択':visible.length+' 件'
  for(const b of bar.querySelectorAll('button'))b.disabled=!n
  bar.querySelector('[data-act=clearSelection]').hidden=!n
  bar.querySelector('[data-act=removeFromTab]').hidden=!shell.collections.has(shell.folder)
  bar.querySelector('[data-act=addToTab]').hidden=archived
  bar.querySelector('[data-act=deleteAssets]').hidden=archived
  bar.querySelector('[data-act=restoreAssets]').hidden=!archived
 }
 function sync(list){
  visible=list
  const ids=new Set(list.map(x=>x.id))
  if(shell.selected&&!picked.has(shell.selected))reset(shell.selected)
  const before=picked.size
  for(const id of picked)if(!ids.has(id))picked.delete(id)
  if(!ids.has(anchor))anchor=0
  if(before!==picked.size){
   if(!picked.has(shell.selected)){shell.selected=[...picked].at(-1)||0;shell.cue=null}
   shell.inspector()
  }
  paint()
 }
 function commit(id){
  shell.selected=picked.has(id)?id:[...picked].at(-1)||0
  shell.cue=null
  paint();shell.inspector()
 }
 function pick(id,e,toggle=false){
  const additive=e.ctrlKey||e.metaKey
  if(e.shiftKey&&anchor){
   const a=visible.findIndex(x=>x.id===anchor),b=visible.findIndex(x=>x.id===id)
   if(!additive)picked.clear()
   for(const x of visible.slice(Math.min(a,b),Math.max(a,b)+1))picked.add(x.id)
  }else if(additive||toggle){
   if(picked.has(id))picked.delete(id)
   else picked.add(id)
   anchor=id
  }else reset(id)
  commit(id)
 }
 function selectAll(on){
  reset()
  if(on)for(const x of visible)picked.add(x.id)
  anchor=on?visible[0]?.id||0:0
  commit(anchor)
 }
 function summary(){
  if(picked.size<2)return false
  const items=visible.filter(x=>picked.has(x.id)),photos=items.filter(x=>x.photo).length
  const fav=items.every(x=>x.fav)
  shell.$('#inspector').innerHTML='<div id="batchInfo"><div class="sectionTitle">'+shell.icon('Images')+items.length+' 件を選択中</div>'+
   '<p>動画 '+(items.length-photos)+' 件　静止画 '+photos+' 件　オフライン '+items.filter(x=>x.offline).length+' 件</p>'+
   (shell.folder==='archive'?'':'<div class="batchActions"><button data-act="batchTag">'+shell.icon('Plus')+'タグを追加</button><button data-act="batchFavorite">'+shell.icon('Star')+(fav?'お気に入りから外す':'お気に入りに追加')+'</button></div>')+
   '</div><div id="pickedList">'+items.map(x=>'<button data-act="unpick" data-v="'+x.id+'" title="'+shell.esc(x.name)+' の選択を解除">'+
    shell.still(shell.imageUrl(x))+'<span>'+shell.esc(x.name)+'</span>'+shell.icon('X')+'</button>').join('')+'</div>'
  return true
 }
 function setFlag(items,flag,value){
  for(const x of items)x[flag]=value
  if(!shell.save(items.map(x=>x.id)))return
  if(flag==='archived'){reset();shell.selected=0;shell.cue=null}
  shell.drawLibrary()
  shell.notice(items.length+' 件を'+(flag==='archived'?(value?'削除しました。アーカイブから復元できます':'復元しました'):value?'お気に入りに追加しました':'お気に入りから外しました'))
 }
 function confirmDelete(items){
  const loaded=shell.D.filter(d=>items.some(x=>x.id===shell.deck[d].id))
  shell.modal('ライブラリから削除','<p>'+items.length+' 件の素材を全ワークスペースのライブラリから削除しますか？</p>'+
   '<ul class="batchNames">'+items.slice(0,5).map(x=>'<li>'+shell.esc(x.name)+'</li>').join('')+'</ul>'+
   (items.length>5?'<p>ほか '+(items.length-5)+' 件</p>':'')+
   (loaded.length?'<p class="danger">デッキ '+shell.esc(loaded.join('・').toUpperCase())+' にロード中の素材を含みます。</p>':'')+
   '<p>元ファイル、キュー、プレイリストの登録は残ります。「アーカイブ」から復元できます。</p>'+shell.actions(items.length+' 件を削除','confirmArchive'))
  shell.$('#modal [data-act=confirmArchive]').onclick=()=>{shell.close();setFlag(items,'archived',true)}
 }
 function addDialog(items){
  const targets=[...shell.collections.values()].filter(t=>items.some(x=>!t.assets.has(x.id)))
  shell.modal('プレイリストに追加','<p>選択した '+items.length+' 件の追加先を選択してください。</p>'+
   targets.map(t=>'<button class="option tabTarget" data-id="'+t.id+'">'+shell.icon('List')+'<span>'+shell.esc(t.name)+'</span></button>').join('')+
   '<button class="option" data-act="newTab">'+shell.icon('Plus')+'プレイリストを作成</button>')
  for(const b of shell.$$('#modal .tabTarget'))b.onclick=async()=>{
   const target=shell.collections.get('folder-'+b.dataset.id)
   const ids=items.map(x=>x.id).filter(id=>!target.assets.has(id))
   shell.close()
   await changeMembers('add',target,ids)
  }
 }
 async function changeMembers(action,target,ids){
  try{
   await shell.editCollections(action,target.id,ids)
   shell.drawLibrary()
   shell.notice('「'+target.name+'」'+(action==='add'?'に '+ids.length+' 件追加しました':'から '+ids.length+' 件外しました'))
  }catch(e){shell.notice(e.message)}
 }
 function action(act){
  const items=visible.filter(x=>picked.has(x.id))
  if(!items.length)return
  switch(act){
   case 'clearSelection':selectAll(false);break
   case 'removeFromTab':changeMembers('remove',shell.collections.get(shell.folder),activeIds());break
   case 'addToTab':addDialog(items);break
   case 'batchFavorite':setFlag(items,'fav',!items.every(x=>x.fav));break
   case 'deleteAssets':if(shell.folder!=='archive')confirmDelete(items);break
   case 'restoreAssets':if(shell.folder==='archive')setFlag(items,'archived',false);break
  }
 }
 shell.$('#selectAll').onchange=e=>selectAll(e.target.checked)
 document.addEventListener('keydown',e=>{
  if(shell.page!=='library'||e.isComposing||e.repeat||e.defaultPrevented||e.altKey||shell.$('dialog[open]'))return
  const el=e.composedPath()[0]
  if(el.matches?.('input:not([type=checkbox]),select,textarea')||el.isContentEditable)return
  if(e.key==='/')shell.$('#search').focus()
  else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a')selectAll(true)
  else if(e.key==='Escape')selectAll(false)
  else if(e.key==='Delete')action('deleteAssets')
  else if(['Enter',' '].includes(e.key)&&el.matches?.('#results .asset'))pick(+el.dataset.v,e,e.key===' ')
  else return
  e.preventDefault()
 })
 return {reset,drawTabs,sync,pick,summary,action,activeIds,
  contains:id=>picked.has(id),
  dragIds:id=>shell.page==='library'&&picked.has(id)?[...picked]:[id]}
})()
 return {libraryManager}
}
