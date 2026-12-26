export function create(sdk,shell){
// Folder membership is shared across workspaces and independent of tag filters.
const collections=new Map()
function syncFolders(rows){
 collections.clear()
 for(const row of rows)collections.set('folder-'+row.id,{...row,assets:new Set(row.assets)})
}
function customFolders(){
 let html='<div class="sub folderHeading">プレイリスト'+shell.ib('Plus','newFolder','プレイリストを作成')+'</div>'
 if(shell.page==='library')html+='<div class="groupHint">使う素材を手動でまとめる</div>'
 for(const [key,item] of collections){
  const count=shell.db.files.filter(x=>!x.archived&&item.assets.has(x.id)).length
  html+='<div class="folderRow" data-folder="'+key+'">'+
   '<button data-act="folder" data-v="'+key+'" class="'+(shell.folder===key?'on':'')+'" title="'+shell.esc(item.name)+'">'+
   shell.icon('List')+'<span class="folderLabel">'+shell.esc(item.name)+'</span><span class="count">'+count+'</span></button>'+
   shell.ib('Pencil','editFolder','プレイリストを編集',key)+'</div>'
 }
 return html
}
function selectFolder(key){
 shell.resetFilters();shell.folder=key
 if(shell.page==='library'){
  shell.selected=0;shell.cue=null
 }else if(!shell.selected||!shell.inFolder(shell.f(),shell.folder)){
  shell.selected=shell.db.files.find(x=>shell.inFolder(x,shell.folder))?.id||0
  shell.cue=null
 }
 shell.drawLibrary()
}
function folderDialog(key,asset,asTab=false){
 const item=collections.get(key)
 const label='プレイリスト'
 const ids=asTab?shell.libraryManager.activeIds():asset?[asset]:[]
 shell.modal(item?label+'を編集':'プレイリストを作成',
  shell.field(label+'名','folderName',item?.name||'')+
  (item?'<button class="danger" data-act="deleteFolder" data-v="'+key+'">'+label+'を削除</button>':
   (ids.length?shell.check(asTab?'選択中の '+ids.length+' 件を追加':'「'+shell.esc(shell.file(asset).name)+'」を追加','includeSelected',true):'')+
   (asTab?'<p>使いたい素材を手動でまとめます。全ワークスペースで共有され、タグは変わりません。</p>':'<p>ライブラリの素材をプレイリスト名にドラッグして追加できます。</p>'))+
  shell.actions(item?'保存':'作成','saveFolder',key||''))
 const input=shell.$('#folderName')
 input.assetIds=ids
 input.asTab=asTab
 input.select()
 input.onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.stopPropagation();shell.$('[data-act=saveFolder]').click()}
 }
}
function membershipDialog(id){
 const list=Array.from(collections,([key,item])=>shell.check(shell.esc(item.name),key,item.assets.has(id))).join('')
 shell.modal('プレイリストの登録先','<p>'+shell.esc(shell.file(id).name)+'</p>'+
  '<div id="membership">'+list+'</div><button data-act="newFolder" data-v="'+id+'">'+shell.icon('Plus')+'新規プレイリスト</button>'+
  (list?shell.actions('適用','assignFolders',id):''))
}
async function editCollections(action,id,value){
 syncFolders(await sdk.library.folder(action,id,value))
 if(shell.page==='live')sdk.refresh()
}
async function folderAction(act,v){
 const item=collections.get(v)
 try{
  if(act==='newTab'||act==='editTab')return folderDialog(act==='editTab'?shell.folder:'',0,true)
  if(act==='newFolder'||act==='editFolder')return folderDialog(v,act==='newFolder'?+v:0)
  if(act==='membership')return membershipDialog(shell.selected)
  if(act==='deleteFolder'||act==='deleteTab'){
   return shell.modal('プレイリストを削除','<p>「'+shell.esc(item.name)+'」を全ワークスペースから削除しますか？</p><p>素材・タグ・キュー・元ファイルは残ります。</p>'+shell.actions('削除','confirmFolderDelete',v))
  }
  if(act==='confirmFolderDelete'){
   await editCollections('delete',item.id)
   shell.close();selectFolder(shell.folder===v?'all':shell.folder);return
  }
  if(act==='assignFolders'){
   const ids=shell.$$('#membership input:checked').map(el=>collections.get(el.id).id)
   await editCollections('assign',+v,ids)
   shell.close()
   if(collections.has(shell.folder)&&!shell.inFolder(shell.f(),shell.folder))selectFolder(shell.folder)
   else shell.drawLibrary()
   return
  }
  const input=shell.$('#folderName'),name=input.value.trim()
  const assets=shell.$('#includeSelected')?.checked?input.assetIds:[]
  if(!name)return shell.invalid('プレイリスト名を入力してください')
  if(assets.length)await editCollections('createWithAssets',0,{name,assets})
  else await editCollections(item?'rename':'create',item?.id||0,name)
  shell.close()
  if(input.asTab&&!item)selectFolder([...collections].find(([,row])=>row.name===name)[0])
  else shell.drawFolders()
  if(!item){
   const row=Array.from(shell.$$('.folderRow')).find(el=>collections.get(el.dataset.folder).name===name)
   row?.scrollIntoView({block:'nearest'})
   shell.notice('「'+name+'」を作成しました')
  }
 }catch(e){shell.invalid(e.message.split('Error: ').at(-1))}
}
function bindFolders(){
 for(const panel of [shell.$('#folders'),shell.$('#tabList')])bindFolderDrops(panel)
}
function bindFolderDrops(panel){
 panel.addEventListener('dragover',e=>{
  const row=e.target.closest('[data-folder]')
  if(!row)return
  e.preventDefault();row.classList.add('dropTarget')
  if(e.dataTransfer.types.includes('application/x-vj'))e.dataTransfer.dropEffect='copy'
 })
 panel.addEventListener('dragleave',e=>{
  const row=e.target.closest('[data-folder]')
  if(row&&!row.contains(e.relatedTarget))row.classList.remove('dropTarget')
 })
 panel.addEventListener('drop',async e=>{
  const row=e.target.closest('[data-folder]')
  if(!row)return
  e.preventDefault();e.stopPropagation();row.classList.remove('dropTarget')
  const dest=collections.get(row.dataset.folder),id=+e.dataTransfer.getData('application/x-vj')
  if(e.dataTransfer.files.length)return shell.ingest('drop',[...e.dataTransfer.files],null,dest)
  if(!id||!shell.file(id))return
  const ids=shell.libraryManager.dragIds(id).filter(n=>!dest.assets.has(n))
  if(!ids.length)return shell.notice('すでに登録されています')
  try{
   await editCollections('add',dest.id,ids)
   shell.drawFolders();shell.results();shell.notice('「'+dest.name+'」に '+ids.length+' 件追加しました')
  }catch(e){shell.notice(e.message)}
 })
}
 return {collections,syncFolders,customFolders,selectFolder,editCollections,folderAction,bindFolders}
}
