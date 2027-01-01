import {normalizeSearch,searchQuery} from '../sdk.mjs'
export function create(sdk,shell){
shell.syncFolders(shell.initial.folders);shell.bindFolders()
const librarySources=[['all','Library','すべての素材'],['fav','Star','お気に入り'],['history','History','最近使用した素材']]
const libraryStatuses=[['offline','CloudOff','オフライン'],['archive','History','アーカイブ']]
const tagFolders=()=>shell.db.tagShortcuts.map(({id,name})=>[id,'Folder',name])
const libraryFolders=()=>[...librarySources,...tagFolders(),...libraryStatuses]
function inFolder(x,k,tagName){
 if(k==='archive')return x.archived;if(x.archived)return false;
 if(shell.collections.has(k))return shell.collections.get(k).assets.has(x.id);
 if(k==='all')return true;if(k==='fav')return x.fav;if(k==='history')return shell.db.history.includes(x.id);if(k==='offline')return x.offline
 tagName??=shell.db.tagShortcuts.find(item=>item.id===k)?.name
 return !!tagName&&x.tags.some(t=>t===tagName||(!tagName.includes('：')&&t.endsWith('：'+tagName)))
}
function drawFolders(){
 if(!shell.$('#folders'))return
 shell.libraryManager.drawTabs()
 const row=([k,i,t])=>'<button data-act="folder" data-v="'+shell.esc(k)+'" class="'+(shell.folder===k?'on':'')+'" title="'+shell.esc(t)+'">'+shell.icon(i)+'<span class="folderLabel">'+shell.esc(t)+'</span><span class="count">'+shell.db.files.filter(x=>inFolder(x,k,t)).length+'</span></button>'
 const tags=shell.page==='library'?shell.libraryTags.sidebar():
  '<div class="sub folderHeading">タグで絞り込み'+shell.ib(shell.db.tagShortcuts.length?'Pencil':'Plus','editTagShortcuts','絞り込みタグを編集')+'</div>'+tagFolders().map(row).join('')
 shell.$('#folders').innerHTML='<div class="sectionTitle">'+shell.icon('FolderOpen')+'ライブラリ<div class="push"></div>'+shell.ib('Plus','add','ファイル・フォルダを追加')+'</div>'+
  librarySources.map(row).join('')+shell.customFolders()+tags+'<div class="sub">ステータス</div>'+libraryStatuses.map(row).join('')+
  '<button class="add" data-act="add">'+shell.icon('Plus')+'素材を追加</button><button data-act="scan">'+shell.icon('FolderOpen')+'保存場所を再照合</button>';
}
function match(x,query){
 if(shell.page==='library'&&!shell.libraryTags.matches(x))return false
 if(!inFolder(x,shell.folder))return false
 if(query.text){
  const fields=[x.name,x.file,...x.tags,...shell.cues(x).map(c=>c.name)]
  if(shell.db.mods.scene)fields.push(...x.scenes.map(s=>s.name))
  if(!query.matches([normalizeSearch(fields.join(' '))]))return false
 }
 return (!shell.filter||shell.filter==='online'&&!x.offline||shell.filter==='candidate'&&shell.db.mods.detect&&x.cues.some(c=>!c.approved)||shell.filter==='short'&&x.len<=90||shell.filter==='scene'&&shell.db.mods.scene&&x.scenes.length)
}
function results(){
 if(!shell.$('#results'))return
 const query=searchQuery(shell.$('#search').value)
 let list=shell.db.files.filter(x=>match(x,query));
 const s=shell.$('#sort').value;
 if(s==='abc')list.sort((a,b)=>a.name.localeCompare(b.name,'ja'));else if(s==='length')list.sort((a,b)=>a.len-b.len);else if(shell.folder==='history')list.sort((a,b)=>shell.db.history.indexOf(a.id)-shell.db.history.indexOf(b.id));
 shell.$('#dbCount').textContent=list.length+' / '+shell.db.files.length+' 素材';
 shell.$$('.views button').forEach(btn=>btn.classList.toggle('on',btn.dataset.v===shell.db.view));
 shell.$('[data-act="filter"]').classList.toggle('on',!!shell.filter);
 shell.$('#results').className=shell.db.view;
 const managing=shell.page==='library'
 shell.$('#results').innerHTML=list.map(x=>{
  const pick=managing?'<input class="assetPick" type="checkbox" aria-label="'+shell.esc(x.name)+' を選択" title="個別に選択・解除（Shift で範囲選択）">':''
  const flags=shell.D.filter(d=>shell.deck[d].id===x.id).map((d,i)=>'<span class="flag '+shell.sideColor(d)+'" style="left:'+(7+25*i)+'px">'+d.toUpperCase()+'</span>').join('')
  return '<div role="button" tabindex="0" draggable="true" class="asset '+(x.id===shell.selected?'selected ':'')+(x.offline?'offline':'')+'" data-act="select" data-v="'+x.id+'" title="'+shell.esc(x.file)+'">'+
   pick+'<div class="thumb">'+shell.still(shell.imageUrl(x))+'<span class="length">'+(x.offline?(x.changed?'要確認':'オフライン'):shell.time(x.len))+'</span>'+flags+'</div>'+
   '<div class="assetname">'+shell.esc(x.name)+'<small>'+shell.esc(x.tags.join(' ・ '))+'</small>'+(managing?shell.libraryTags.preview(x):'')+'</div>'+
   '<button title="お気に入り" class="icon fav '+(x.fav?'star':'')+'" data-act="fav" data-v="'+x.id+'">'+shell.icon('Star')+'</button></div>'
 }).join('')||emptyResults()
 if(managing)shell.libraryManager.sync(list)
}
function emptyResults(){
 if(shell.page==='library'){
  if(shell.$('#search').value.trim()||shell.filter||shell.libraryTags.size)return '<div class="empty">条件に合う素材がありません<button data-act="clearSearch">検索と絞り込みを解除</button></div>'
  if(shell.folder==='archive')return '<div class="empty">削除した素材はありません</div>'
  if(shell.collections.has(shell.folder))return '<div class="empty">このプレイリストは空です<p>一覧で素材を選択し、「プレイリストに追加」を押すか、プレイリスト名にドラッグしてください。</p><button data-act="folder" data-v="all">すべての素材を開く</button><button data-act="add">素材を読み込む</button></div>'
 }
 return '<div class="empty">ファイルをここにドロップ<button data-act="add">素材を追加</button><button data-act="clear">すべて表示</button></div>'
}
function drawLibrary(){drawFolders();results();inspector()}
function inspector(scroll=true){
 const x=shell.f();
 const last=sdk.board.read('browser:standard')
 const current=x?.id||null,region=current?shell.chosen()?.id??null:null
 if((last?.assetId??null)!==current||(last?.cueId??null)!==region)sdk.board.select('standard',current,region)
 if(!shell.$('#inspector'))return
 if(shell.page==='library'&&shell.libraryManager.summary())return
 if(!x?.id){
  shell.$('#inspector').innerHTML=shell.page==='library'?
   '<div class="selectionHelp"><div class="sectionTitle">'+shell.icon('SquareMousePointer')+'素材を選択してください</div><p>チェックボックスまたは Ctrl＋クリックで複数選択、Shift＋クリックで範囲選択できます。</p></div>':
   '<div class="empty">素材を選択してください</div>'
  return
 }
 const cs=shell.cues(x);if(shell.cue&&!cs.some(c=>c.id===shell.cue))shell.cue=null;
 shell.$('#inspector').innerHTML='<div id="info"><div class="sectionTitle">'+shell.icon('SquareMousePointer')+'素材詳細<div class="push"></div>'+shell.ib('List','membership','プレイリストに追加・解除')+shell.ib('Layers','ext','拡張データ')+shell.ib('SquarePen','edit','素材情報を編集')+'</div>'+
 (shell.page==='library'?shell.still(shell.imageUrl(x),'large'):'')+'<div class="title" title="'+shell.esc(x.file)+'">'+shell.esc(x.name)+'</div><div class="meta">'+x.width+' × '+x.height+'　·　'+shell.esc(x.codec)+'　·　'+(x.photo?'静止画':x.fps+' fps　·　'+shell.time(x.len))+'</div>'+
 (shell.page==='library'?'<div class="meta path" title="'+shell.esc(x.file)+'">'+shell.esc(x.file)+'</div>':'')+
 (shell.page==='library'?shell.libraryTags.details(x):'<div class="tags">'+x.tags.map((t,i)=>'<button class="tag" data-act="tag" data-v="'+i+'">'+shell.esc(t)+'</button>').join('')+shell.ib('Plus','edit','タグを編集')+'</div>')+'</div>'+
 '<div class="line cuebar"><b>キュー</b><span>'+cs.length+'</span><div class="push"></div>'+shell.ib(shell.db.mods.thumb?'Images':'List','thumb','キュー画像を切り替え')+shell.ib('Plus','newcue','キューを追加')+'</div>'+
 '<div id="cues">'+cs.map((c,i)=>'<div class="cue '+(c.id===shell.cue?'chosen':'')+'" data-act="cue" data-v="'+c.id+'" role="button" tabindex="0"><span class="n" style="--c:'+c.color+'"></span>'+(shell.db.mods.thumb?shell.still(shell.thumbnail(x,c)):'')+'<span class="cueName">'+shell.esc(c.name)+'</span>'+(c.auto?'<span class="autoCue" title="'+(c.approved?'自動解析・承認済み':'自動解析・未承認')+'">'+shell.icon('Sparkles')+(c.approved?'':'候補')+'</span>':'')+'<span class="tc">'+shell.time(c.pos,true)+'</span>'+shell.ib('Pencil','editcue','キューを編集',c.id)+'</div>').join('')+'</div>'+
 '<div class="loaders">'+(x.archived?'<button data-act="archive">復元</button>':x.offline?'<button data-act="relink">完全コピーを再リンク</button>':shell.D.map(d=>'<button data-act="load" class="alt '+shell.sideColor(d)+'" data-v="'+d+'">'+shell.icon('ArrowUpToLine')+d.toUpperCase()+' にロード</button>').join(''))+'</div>';
 if(shell.cue&&scroll)shell.$('#cues .chosen')?.scrollIntoView({block:'nearest'});
 if(shell.cue&&!scroll){const row=shell.$('#cues .chosen');if(row)shell.$('#cues').scrollTop=row.getBoundingClientRect().top-shell.$('#cues').getBoundingClientRect().top}
}

function invalid(text){let e=shell.$('#modal .error');if(!e){e=document.createElement('p');e.className='error';shell.$('#modal .actions').before(e)}e.textContent=text}
function cueDialog(id){
 const c=shell.f().cues.find(c=>c.id===+id);
 const cur=shell.D.find(d=>shell.deck[d].id===shell.selected);
 const timeNow=cur?Math.floor(shell.deck[cur].pos*10)/10:0;
 shell.modal(c?'キューを編集':'キューを追加','<p>'+shell.esc(shell.f().name)+'　 /　'+shell.f().len+' 秒</p>'+shell.field('名前','cueName',c?.name??'')+shell.field('再生位置（秒）','cueTime',c?.pos??timeNow,'number')+
 shell.field('終了位置（秒、任意）','cueEnd',c?.end??'','number')+shell.check('この区間をループ','cueLoop',c?.loop)+
 '<div class="colors">'+shell.tagColors.map((color,i)=>'<label style="--c:'+color+'"><input type="radio" name="color" value="'+color+'" '+((c?.color??shell.tagColors[0])===color?'checked':'')+'><span></span></label>').join('')+'</div>'+
 (shell.db.mods.thumb?shell.field('サムネイルの取得位置（キューからの秒差）','offset',c?.offset??0,'number'):'')+
 '<label class="field">この構成でのパッド<select id="cuePad"><option value="">'+(c?'割り当てなし':'空きに自動割り当て')+'</option>'+Array.from({length:8},(_,i)=>'<option value="'+(i+1)+'" '+(c?.slot===i+1?'selected':'')+'>Hot Cue '+(i+1)+'</option>').join('')+'</select></label>'+
 (c?.auto?shell.check('解析候補を共通キューとして承認','approved',c.approved):'')+
 (c?'<button data-act="removeCue" data-v="'+id+'" class="danger">削除</button>':'')+shell.actions('保存','savecue',id??''))
}
function saveCue(id){
 const name=shell.$('#cueName').value.trim(),pos=shell.$('#cueTime').valueAsNumber,c=shell.f().cues.find(c=>c.id===+id),offset=shell.$('#offset')?shell.$('#offset').valueAsNumber:(c?.offset??0);
 if(!name||!(pos>=0&&pos<shell.f().len)||!(pos+offset>=0&&pos+offset<shell.f().len))return invalid('名前と、素材の範囲内に収まる位置を指定してください。');
 const end=shell.$('#cueEnd').value?shell.$('#cueEnd').valueAsNumber:null,loop=shell.$('#cueLoop').checked;
 if((loop&&end==null)||(end!=null&&!(end>pos&&end<=shell.f().len)))return invalid('開始位置より後の終了位置を指定してください。');
 const data={name,pos,end,loop,offset,color:shell.$('input[name=color]:checked').value,approved:shell.$('#approved')?.checked??true};
 const slot=+shell.$('#cuePad').value;
 if(slot&&data.approved){
  const occupied=shell.f().cues.find(item=>item.slot===slot&&item!==c);
  if(occupied)occupied.slot=c?.slot??null;
  data.slot=slot
 }else if(c)data.slot=c.approved?null:undefined;
 if(c){Object.assign(c,data);shell.cue=c.id}else{shell.cue=shell.uid++;shell.f().cues.push({...data,id:shell.cue,auto:false})}
 shell.assignSlots(shell.f());if(!shell.save([shell.f().id]))return;shell.close();inspector();results();shell.D.forEach(shell.drawDeck);shell.notice('キューを保存しました')
}
function editAsset(){
 const x=shell.f();
 shell.modal('素材情報を編集',shell.field('表示名','assetTitle',x.name)+'<label class="field">タグ（カンマ区切り）<textarea id="assetTags" rows="3" placeholder="種別：OP, 作品：タイトル">'+shell.esc(x.tags.join(', '))+'</textarea></label>'+shell.field('代表画像の位置（秒）','poster',x.poster/1e6,'number')+
 x.locations.map((l,i)=>'<p>'+shell.esc(l.path)+'　'+({changed:'要確認',online:'使用可',offline:'オフライン'})[l.state]+' <button data-act="forget" data-v="'+i+'">登録解除</button></p>').join('')+
 '<button data-act="archive">'+(x.archived?'復元':'アーカイブ')+'</button>'+shell.actions('保存','saveasset'))
}
function saveAsset(v){
 const name=shell.$('#assetTitle').value.trim(),tags=shell.libraryTags.parse(shell.$('#assetTags').value);
 if(!name)return invalid('表示名を入力してください。');
 const poster=Math.round(shell.$('#poster').valueAsNumber*1e6);
 if(!(poster>=0&&poster<Math.round(shell.f().len*1e6)))return invalid('画像の位置が範囲外です');
 Object.assign(shell.f(),{name,tags,poster});
 if(!shell.save([shell.f().id]))return;shell.close();drawLibrary();shell.D.forEach(shell.drawDeck);shell.notice('素材情報を保存しました')
}
function resetFilters(){shell.libraryManager.reset();shell.libraryTags.clear();shell.folder='all';shell.filter='';if(shell.$('#search')){shell.$('#search').value='';shell.$('#results').scrollTop=0}}
function doSearch(q){
 resetFilters()
 if(shell.$('#search'))shell.$('#search').value=q
 else window.dispatchEvent(new CustomEvent('vj-search',{detail:q}))
 drawLibrary()
}
function toggle(k){
 if(!shell.commitSettings({mods:{...shell.db.mods,[k]:!shell.db.mods[k]}}))return
 shell.modules();drawLibrary();shell.updateMix();shell.D.forEach(shell.drawDeck)
}
function mergeAsset(x){
 const local=shell.file(x.id)
 if(local){
  // A cue may have been edited during a long import. Only refresh file availability.
  for(const k of ['locations','offline','changed','file'])local[k]=x[k]
 }else{shell.db.files.push(x);shell.remember(x)}
}
async function ingest(action,files,side,destination){
 const target=destination??(!side&&['pick','directory','drop'].includes(action)?shell.collections.get(shell.folder):null)
 try{
  const result=await (action==='drop'?sdk.library.drop(files):action==='scan'?sdk.library.scan():sdk.library.choose(action!=='pick',action==='relink'?shell.selected:0))
  if(!result)return
  result.files.forEach(mergeAsset)
  shell.db.files.sort((x,y)=>y.id-x.id)
  if(result.first){
   if(target&&shell.collections.has('folder-'+target.id))await shell.editCollections('add',target.id,result.imported)
   resetFilters()
   if(target&&shell.collections.has('folder-'+target.id))shell.folder='folder-'+target.id
   shell.selected=result.first;shell.cue=null
  }
  drawLibrary()
  // Refreshing the performance layout here would move #library into its hidden dock.
  if(shell.page==='live')sdk.refresh()
  if(side&&result.first)await shell.loadDeck(side)
  else shell.notice(action==='scan'?'保存場所を照合しました':result.count?result.count+' 件を照合　読込失敗 '+result.failed+' 件':action==='relink'?'一致するファイルがありません':'対応する映像を読み込めませんでした')
 }catch(e){shell.notice(e.message)}
}
function extension(){
 const x=shell.f(),d=shell.D.find(d=>shell.deck[d].id===shell.selected),pos=d?shell.deck[d].pos:0
 shell.modal('拡張データ','<p>'+shell.esc(x.name)+'　'+shell.time(x.len,true)+'</p>'+
  (shell.db.mods.thumb?'<p>キューの編集画面からサムネイルの位置を調整できます。</p>':'')+
  (shell.db.mods.detect?'<button data-act="detect">波形からキュー候補を抽出</button>':'')+
  (shell.db.mods.scene?'<h4>キャラクターと登場区間</h4>'+x.scenes.map((s,i)=>'<p>'+shell.esc(s.name)+'　'+shell.time(s.startUs/1e6,true)+' – '+shell.time(s.endUs/1e6,true)+'</p><div class="line"><button data-act="character" data-v="'+i+'">検索</button><button data-act="sceneCue" data-v="'+i+'">キューを作成</button><button data-act="sceneDelete" data-v="'+i+'">区間を削除</button></div>').join('')+
  shell.field('キャラクター名','person','')+shell.field('開始（秒）','start',Math.floor(pos*1000)/1000,'number')+shell.field('終了（秒）','end',x.len,'number')+shell.actions('区間を追加','sceneAdd'):''))
}
function sceneAction(act,v){
 const x=shell.f(),s=x.scenes[+v]
 if(act==='character'){shell.close();doSearch(s.name);return}
 if(act==='sceneCue'){cueDialog();shell.$('#cueName').value=s.name+' 登場';shell.$('#cueTime').value=s.startUs/1e6;shell.$('#cueEnd').value=s.endUs/1e6;return}
 if(act==='sceneDelete')x.scenes.splice(+v,1)
 if(act==='sceneAdd'){
  const name=shell.$('#person').value.trim(),startUs=Math.round(shell.$('#start').valueAsNumber*1e6),endUs=Math.round(shell.$('#end').valueAsNumber*1e6)
  if(!name||!(startUs>=0&&endUs>startUs&&endUs<=Math.round(x.len*1e6)))return invalid('名前と区間を指定してください')
  x.scenes.push({id:crypto.randomUUID(),name,startUs,endUs})
 }
 if(act==='detect'){
  const peaks=x.wave.map((value,i)=>({pos:Math.round(i*x.len*1e6/x.wave.length)/1e6,rise:value-(x.wave[i-1]||0)})).filter(p=>p.rise>8).sort((a,b)=>b.rise-a.rise)
  let count=0
  for(const p of peaks){
   if(x.cues.some(c=>Math.abs(c.pos-p.pos)<2))continue
   x.cues.push({id:shell.uid++,pos:p.pos,name:'音量上昇 '+shell.time(p.pos,true),auto:true,approved:false,offset:0,color:shell.tagColors[3]})
   if(++count===8)break
  }
  if(!count){shell.close();shell.notice('新しい音量上昇を検出できませんでした');return}
 }
 if(!shell.save([x.id]))return
 shell.close();drawLibrary();shell.D.forEach(shell.drawDeck)
}

sdk.library.onAvailability(x=>{
 if(shell.file(x.id)?.offline!==x.offline||shell.file(x.id)?.changed!==x.changed){mergeAsset(x);drawLibrary()}
 else mergeAsset(x)
})
sdk.library.onExternal((x,next)=>{
 shell.uid=Math.max(shell.uid,next)
 const local=shell.file(x.id)
 if(local&&local.revision<x.revision){
  Object.assign(local,x);shell.remember(local);drawLibrary();shell.D.forEach(shell.drawDeck)
 }
})
 return {libraryFolders,inFolder,drawFolders,results,drawLibrary,inspector,invalid,cueDialog,saveCue,editAsset,saveAsset,resetFilters,doSearch,toggle,mergeAsset,ingest,extension,sceneAction}
}
