export function create(sdk,shell){
// Playlists select the source. Tag filters narrow that source without changing membership.
const libraryTags=(()=>{
 const active=new Set(),strip=shell.$('#tagFilters')
 const parse=value=>[...new Set(value.split(/[,、，\n]/).map(t=>t.trim().replace(/^([^:：]+?)\s*[:：]\s*(.+)$/,'$1：$2')).filter(Boolean))]
 const parts=t=>t.match(/^([^：:]+)[：:](.+)$/)?.slice(1)??['その他',t]
 const priority=new Map(['モチーフ','特徴','色','用途','合成','種別','BPM'].map((kind,i)=>[kind,i]))
 function order(t){return active.has(t)?-2:priority.get(parts(t)[0])??-1}
 const ordered=x=>[...x.tags].sort((a,b)=>order(a)-order(b))
 function matches(x){
  for(const t of active)if(!x.tags.includes(t))return false
  return true
 }
 function clear(){
  active.clear();strip.hidden=true;strip.replaceChildren()
 }
 function toggle(t){
  if(shell.$('#modal').open)shell.close()
  if(active.has(t))active.delete(t)
  else active.add(t)
  shell.$('#results').scrollTop=0
  shell.drawLibrary()
 }
 function counts(){
  const result=new Map()
  for(const x of shell.db.files){
   if(!shell.inFolder(x,shell.folder)||!matches(x))continue
   for(const t of x.tags)result.set(t,(result.get(t)||0)+1)
  }
  return [...result].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ja'))
 }
 function chip(t,n,label=parts(t)[1]){
  return '<button class="tagChip" data-act="filterTag" data-v="'+shell.esc(t)+'" title="'+shell.esc(t)+' で絞り込む" aria-pressed="'+active.has(t)+'"><span>#'+shell.esc(label)+'</span>'+(n?'<small>'+n+'</small>':'')+'</button>'
 }
 function sidebar(){
  const tags=counts().filter(([t])=>!active.has(t))
  const featured=tags.filter(([t])=>!['種別','BPM','用途','合成'].includes(parts(t)[0]))
  const top=(featured.length?featured:tags).slice(0,6)
  strip.hidden=!active.size
  strip.innerHTML=[...active].map(t=>'<button class="tagChip" data-act="filterTag" data-v="'+shell.esc(t)+'" title="この絞り込みを解除"><span>#'+shell.esc(t)+'</span>'+shell.icon('X')+'</button>').join('')+
   '<button data-act="showTags">＋ 絞り込み</button>'+(active.size>1?'<button data-act="clearTags">全解除</button>':'')
  return '<div class="tagGroup"><div class="tagHeading">タグ<button data-act="showTags" '+(!tags.length?'disabled':'')+'>一覧 '+tags.length+'</button></div>'+
   '<div class="groupHint">素材の特徴で絞り込む</div><div class="tagCloud">'+
   (top.map(([t,n])=>chip(t,n)).join('')||'<small>'+(active.size?'追加できる条件はありません':'素材詳細からタグを追加')+'</small>')+'</div></div>'
 }
 function open(){
  const groups=new Map()
  for(const [t,n] of counts()){
   if(active.has(t))continue
   const kind=parts(t)[0]
   if(!groups.has(kind))groups.set(kind,[])
   groups.get(kind).push(chip(t,n))
  }
  const scope=shell.collections.get(shell.folder)?.name??shell.libraryFolders().find(([key])=>key===shell.folder)?.[2]??''
  shell.modal('タグで絞り込む','<p>「'+shell.esc(scope)+'」の中から、選んだタグをすべて含む素材を表示します。</p>'+
   '<input id="tagQuery" type="search" placeholder="タグ名・分類を検索" aria-label="タグを検索">'+
   '<div id="tagCatalog">'+[...groups].map(([kind,chips])=>'<section><h4>'+shell.esc(kind)+'</h4><div class="tagCloud">'+chips.join('')+'</div></section>').join('')+
   '<p id="noTag" hidden>該当するタグはありません</p></div>')
  const input=shell.$('#tagQuery')
  input.oninput=()=>{
   const q=input.value.trim().normalize('NFKC').toLowerCase()
   for(const b of shell.$$('#tagCatalog button'))b.hidden=!b.dataset.v.normalize('NFKC').toLowerCase().includes(q)
   for(const group of shell.$$('#tagCatalog section'))group.hidden=!group.querySelector('button:not([hidden])')
   shell.$('#noTag').hidden=!!shell.$('#tagCatalog section:not([hidden])')
  }
  input.oninput();input.focus()
 }
 function preview(x){
  if(shell.db.view!=='grid')return ''
  const labels=ordered(x).slice(0,2).map(t=>'#'+parts(t)[1])
  return '<span class="tagPreview">'+shell.esc(labels.join('　'))+'</span>'
 }
 function details(x){
  const lists=[...shell.collections.values()].filter(p=>p.assets.has(x.id)).map(p=>p.name).join('、')||'未登録'
  return '<button class="memberLine" data-act="membership" title="'+shell.esc(lists)+'">'+shell.icon('List')+'プレイリスト<span>'+shell.esc(lists)+'</span>'+shell.icon('Pencil')+'</button>'+
   '<div class="tagHeading">タグ'+shell.ib('Plus','edit','タグを編集')+'</div><div class="tagCloud">'+
   (ordered(x).map(t=>chip(t,null,t)).join('')||'<small>タグは未設定です</small>')+'</div>'
 }
 function add(ids){
  const items=ids.map(shell.file)
  shell.modal('タグをまとめて追加','<p>選択した '+items.length+' 件に同じタグを追加します。既存のタグとプレイリストはそのまま残ります。</p>'+
   shell.field('タグ（カンマ区切り）','batchTags','')+shell.actions('追加','saveBatchTags'))
  const input=shell.$('#batchTags'),submit=shell.$('[data-act=saveBatchTags]')
  input.placeholder='例　色：青, 特徴：発光'
  input.focus()
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit.click()}}
  submit.onclick=()=>{
   const tags=parse(input.value)
   if(!tags.length)return shell.invalid('追加するタグを入力してください')
   const changed=items.filter(x=>tags.some(t=>!x.tags.includes(t)))
   if(!changed.length)return shell.invalid('すべての素材に追加済みです')
   for(const x of changed)x.tags=[...new Set([...x.tags,...tags])]
   shell.close()
   if(shell.save()){shell.drawLibrary();shell.notice(changed.length+' 件にタグを追加しました')}
  }
 }
 function editShortcuts(){
  if(shell.$('#modal').open)return
  const choices=new Set(shell.db.files.filter(x=>!x.archived).flatMap(x=>x.tags))
  shell.modal('絞り込みタグを編集','<p>タグを選択または入力してください。素材のタグは変わりません。</p>'+
   '<datalist id="shortcutChoices">'+[...choices].sort((a,b)=>a.localeCompare(b,'ja')).map(t=>'<option value="'+shell.esc(t)+'"></option>').join('')+'</datalist>'+
   '<div id="tagShortcuts"></div><button id="addShortcut">＋ タグを追加</button>'+
   '<p class="error" role="alert" id="shortcutError"></p>'+shell.actions('保存','saveShortcuts'))
  const list=shell.$('#tagShortcuts'),addButton=shell.$('#addShortcut'),error=shell.$('#shortcutError')
  function update(){
   error.textContent=''
   Array.from(list.children).forEach((row,i)=>{
    row.querySelector('input').setAttribute('aria-label','タグ '+(i+1))
    row.querySelector('[data-up]').disabled=i===0
    row.querySelector('[data-down]').disabled=i===list.children.length-1
   })
  }
  function append({id='tag:'+crypto.randomUUID(),name=''}={}){
   const row=document.createElement('div')
   row.dataset.id=id
   row.innerHTML='<input list="shortcutChoices" placeholder="タグ名 または 分類：タグ名">'+
    '<button data-up title="上へ移動">↑</button><button data-down title="下へ移動">↓</button><button class="danger" title="一覧から削除">削除</button>'
   const input=row.querySelector('input')
   input.value=name
   list.append(row)
   return input
  }
  addButton.onclick=()=>{const input=append();update();input.focus()}
  list.onclick=e=>{
   const button=e.target.closest('button')
   if(!button)return
   const row=button.parentElement
   let focus=row
   if(button.hasAttribute('data-up'))row.previousElementSibling.before(row)
   else if(button.hasAttribute('data-down'))row.nextElementSibling.after(row)
   else {focus=row.nextElementSibling??row.previousElementSibling;row.remove()}
   update()
   const target=focus?.querySelector('input')??addButton
   target.focus()
  }
  list.oninput=()=>{error.textContent=''}
  shell.$('#modal [data-act=saveShortcuts]').onclick=()=>{
   const next=[],names=new Set()
   for(const row of list.children){
    const input=row.querySelector('input'),tags=parse(input.value)
    if(tags.length!==1||names.has(tags[0])){
     error.textContent=tags.length!==1?'1行にタグを1つ入力してください。':'同じタグがすでにあります。'
     input.focus()
     return
    }
    names.add(tags[0])
    next.push({id:row.dataset.id,name:tags[0]})
   }
   const previous=shell.db.tagShortcuts
   shell.db.tagShortcuts=next
   if(!shell.save()){
    shell.db.tagShortcuts=previous
    error.textContent='保存できませんでした。内容を確認して再試行してください。'
    return
   }
   shell.close()
   const removed=id=>previous.some(t=>t.id===id)&&!next.some(t=>t.id===id)
   if(removed(sdk.board.read('folder')?.id))sdk.board.folder(0)
   if(removed(shell.folder))shell.folder='all'
   if(shell.$('#folders')){shell.drawFolders();shell.results()}
   sdk.refresh()
  }
  if(shell.db.tagShortcuts.length){
   shell.db.tagShortcuts.forEach(append)
   update()
   list.querySelector('input').focus()
  }else addButton.click()
 }
 return {get size(){return active.size},parse,matches,clear,toggle,sidebar,open,preview,details,add,editShortcuts}
})()
 return {libraryTags}
}
