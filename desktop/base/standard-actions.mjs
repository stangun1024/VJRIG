import {updateSettings} from './updates.mjs'
// Keep the classic shell bindings lazy. Optional panels publish their handlers at startup.
export function standardActions(){
 const handlers=new Map()
 function on(names,run){
  for(const name of names.split(' ')){
   if(handlers.has(name))throw Error('操作名が重複しています　'+name)
   handlers.set(name,run)
  }
 }
 workspaceActions(on)
 transportActions(on)
 deviceActions(on)
 cueActions(on)
 libraryActions(on)
 return handlers
}
const commands=standardActions()
export function dispatchStandard(act,value,element,event){
 return commands.get(act)?.(act,value,element,event)
}

function workspaceActions(on){
 on('graph',(_,v,el)=>{graphAction(v,el).catch(e=>notice(e.message))})
 on('page',(_,v)=>{
  close()
  change(v)
 })
 on('keys',()=>{
  if(page==='nodes'){
   modal('映像ノードエディター','<p>右クリックで追加、端子をドラッグして接続。入力端子をダブルクリックして解除。</p><p>ホイールで拡大縮小、背景ドラッグで移動。Esc で中止、Delete で削除。</p><p>Ctrl + Z で戻す、Ctrl + Shift + Z でやり直す。保存すると本番に反映されます。</p>');return
  }
  if(page==='library'){
   modal('素材管理のキーボード操作','<p>右クリック　素材・キュー・プレイリストの操作</p><p>Ctrl ＋ クリック　個別に選択・解除</p><p>Shift ＋ クリック　範囲選択</p><p>Ctrl ＋ A　表示中の素材を全選択</p><p>Esc　選択を解除</p><p>Delete　削除の確認を開く</p>')
   return
  }
  const help=[...performanceKeys()].map(([key,{label}])=>[key===' '?'Space':key.toUpperCase(),label])
  help.push(['右クリック','素材・デッキ・キュー・ページの操作'])
  if(window.hotCue)help.push(['Shift + クリック','Hot Cue を削除'])
  help.push(['Esc','パネルを閉じる・配置待ちを解除'])
  modal('キーボード操作','<p>演奏画面で利用できます。入力欄・確認中・配置編集中は無効です。</p>'+help.map(([key,label])=>'<p class="line"><kbd>'+esc(key)+'</kbd>'+esc(label)+'</p>').join(''))
 })
 on('enablePages',()=>{
  if(vj.editing())return notice('先に配置を保存するか、編集を取り消してください')
  modal('ページを使う','<p>現在のワークスペースを共通ミキサーに切り替えると、演奏中にページを行き来できます。</p><p>従来の操作画面を残す場合は、先に複製してください。変更はデッキ管理で確定するまで反映されません。</p><div class="actions"><button data-act="close">閉じる</button><button data-act="copyWorkspace">複製</button><button class="primary" data-act="openDeckManager">デッキ管理へ</button></div>')
 })
 on('openDeckManager',()=>{
  close()
  $('#deckManage').click()
 })
 on('workspace',()=>{workspaces().catch(e=>notice(e.message))})
 on('switchWorkspace',(_,v)=>{switchWorkspace(v).catch(e=>notice(e.message))})
 on('newWorkspace',()=>{newWorkspace()})
 on('createWorkspace',()=>{
  const name=$('#newTitle').value.trim(),template=$('#workspaceTemplate').value
  if(name)switchWorkspace(null,name,true,template).catch(e=>notice(e.message))
  else workspaceName($('#newTitle').placeholder).then(n=>switchWorkspace(null,n,true,template)).catch(e=>notice(e.message))
 })
 on('renameWorkspace copyWorkspace',(act)=>{nameWorkspace(act==='copyWorkspace').catch(e=>notice(e.message))})
 on('createCopy',()=>{
  const name=$('#copyTitle').value.trim()
  if(!name)return invalid('複製先の名前を入力してください')
  switchWorkspace(null,name).catch(e=>notice(e.message))
 })
 on('savename',()=>{
  const name=$('#wsTitle').value.trim()
  if(!name)return invalid('ワークスペース名を入力してください')
  if(!commitSettings({title:name}))return
  $('#workspace span').textContent=name;close()
 })
 on('close',()=>{close()})
 on('thumb',()=>{toggle('thumb')})
 on('toggle',(_,v)=>{toggle(v)})
}

function transportActions(on){
 on('column',(_,v)=>{vj.fireColumn(v)})
 on('home',(_,v)=>{seek(v,0)})
 on('play',(_,v)=>{play(v)})
 on('loop needle',(act,v)=>{send(act==='loop'?'loop':'lock',null,v)})
 on('mirror invert black',(act)=>{applyFx(act)})
 on('fx',()=>{applyFx('on')})
 on('resetfx',()=>{send('fx',{...fxDefaults})})
 on('auto cut',(act)=>{transition(act==='auto')})
 on('normalSpeed',(_,v)=>{setTempo(v,0)})
 on('load',(_,v)=>{loadDeck(v)})
 on('confirmload',(_,v,el)=>{
  const assetId=+el.dataset.asset,cueId=+el.dataset.cue||null
  close();loadDeck(v,true,assetId,cueId)
 })
}

function deviceActions(on){
 on('bridge',(_,v)=>{connection(v).catch(e=>notice(e.message))})
 on('listen',(_,v)=>{audioMixer.toggle(v)})
 on('audioSetup',()=>{audioMixer.settings()})
 on('saveAudio',(_,v)=>{audioMixer.apply(v)})
 on('settings',()=>{audioMixer.settings(null,true);updateSettings($('#modal'))})
 on('caption',()=>{
  modal('テキストオーバーレイ',check('本番出力に重ねる','visible',db.layers.visible)+field('表示テキスト','text',db.layers.caption)+field('不透明度（0〜100）','opacity',db.layers.opacity,'number')+actions('保存','savecaption'))
 })
 on('savecaption',()=>{
  const layers={caption:$('#text').value,opacity:Math.min(100,Math.max(0,+$('#opacity').value)),visible:$('#visible').checked}
  if(!commitSettings({layers}))return
  send('caption',db.layers)
  close()
  updateMix()
 })
 on('output',()=>{openScreen('output')})
 on('full',(_,v)=>{openScreen(v)})
 on('midi',()=>{openMidi()})
 on('midiConnect',()=>{connectMidi()})
 on('midiLearn',(_,v)=>{learnMidi(v)})
 on('midiClear',(_,v)=>{clearMidi(v)})
 on('midiDisconnect',()=>{
  disconnectMidi()
  openMidi()
 })
 on('stopIO routing project endProject spout pip pickWindow endPip',(act,v)=>{route(act,v).catch(e=>notice(e.message))})
}

function cueActions(on){
 on('undoCue',()=>{restoreCue()})
 on('padAdd',(_,v,el)=>{hotCue(v,+el.dataset.slot)})
 on('padView',()=>{setPadMode(!db.padImages)})
 on('deckcue',(act,v)=>{
  modal('デッキ '+v.toUpperCase()+'　キューから再生',cues(file(deck[v].id)).map(c=>'<button class="option" data-act="jump" data-v="'+v+':'+c.id+'">'+esc(c.name)+'<span class="push">'+time(c.pos,true)+'</span></button>').join('')||'<p>素材詳細からキューを追加してください。</p>')
 })
 on('jump',(_,v)=>{const [d,id]=v.split(':');play(d,file(deck[d].id).cues.find(c=>c.id===+id));close()})
 on('cue',(_,v)=>{
  cue=cue===+v?null:+v
  vj.board.select('standard',selected,cue)
  inspector()
 })
 on('newcue',()=>{
  const d=D.find(side=>deck[side].id===selected&&active(side))??D.find(side=>deck[side].id===selected)
  if(page==='live'&&enabled('pads')){
   if(d)hotCue(d);else notice('この素材をデッキにロードすると現在位置を登録できます')
  }else cueDialog()
 })
 on('editcue',(_,v)=>{cueDialog(v)})
 on('savecue',(_,v)=>{saveCue(v)})
 on('removeCue',(_,v)=>{modal('キューを削除','選択したキューを削除しますか？'+actions('削除','deleteCue',v))})
 on('deleteCue',(_,v)=>{
  const c=f().cues.find(c=>c.id===+v)
  close();if(c)removeCue(f(),c)
 })
}

function libraryActions(on){
 on('search',()=>{
  const input=searchField()
  input?.ownerDocument.defaultView.focus()
  input?.focus()
 })
 on('folder',(_,v)=>{selectFolder(v)})
 on('newTab editTab deleteTab',(act)=>{folderAction(act,folder)})
 on('clearSelection removeFromTab addToTab deleteAssets restoreAssets batchFavorite',(act)=>{libraryManager.action(act)})
 on('newFolder editFolder saveFolder deleteFolder confirmFolderDelete membership assignFolders',(act,v)=>{folderAction(act,v)})
 on('view',(_,v)=>{
  if(!commitSettings({view:v}))return
  results()
 })
 on('filter',()=>{
  modal('素材の絞り込み',[['','指定なし'],['online','オンラインのみ'],['short','90秒以内'],['candidate','未承認キューあり'],['scene','登場区間あり']].map(([k,t])=>'<button class="option '+(k===filter?'on':'')+'" data-act="applyFilter" data-v="'+k+'">'+t+'</button>').join(''))
 })
 on('applyFilter',(_,v)=>{
  filter=v
  close()
  results()
 })
 on('clear',()=>{doSearch('')})
 on('clearSearch',()=>{
  filter=''
  $('#search').value=''
  libraryTags.clear()
  drawLibrary()
 })
 on('unpick select',(act,v,el,event)=>{
  if(page==='library')libraryManager.pick(+v,event,act==='unpick'||event.target.matches('.assetPick'))
  else choose(v)
 })
 on('fav',(_,v)=>{
  file(v).fav=!file(v).fav
  save([+v])
  drawLibrary()
 })
 on('tag',(_,v)=>{if(page==='library')libraryTags.toggle(f().tags[v]);else doSearch(f().tags[v])})
 on('filterTag',(_,v)=>{libraryTags.toggle(v)})
 on('showTags',()=>{libraryTags.open()})
 on('editTagShortcuts',()=>{libraryTags.editShortcuts()})
 on('clearTags',()=>{
  libraryTags.clear()
  drawLibrary()
 })
 on('batchTag',()=>{libraryTags.add(libraryManager.activeIds())})
 on('add',()=>{
  modal('素材を追加','<p>動画・静止画を選択するか、画面にドロップしてください。フォルダ内のサブフォルダも検索します。</p><button data-act="pick">ファイルを選択</button> <button data-act="directory">フォルダを選択</button>')
 })
 on('pick directory scan relink',(act)=>{
  close()
  ingest(act)
 })
 on('archive',()=>{
  if(page==='library'){close();libraryManager.action(f().archived?'restoreAssets':'deleteAssets');return}
  f().archived=!f().archived
  if(!save([f().id]))return
  close()
  selected=db.files.find(x=>inFolder(x,folder))?.id||0
  cue=null
  drawLibrary()
 })
 on('forget',(_,v)=>{
  modal('保存場所の登録解除','<p>'+esc(f().locations[v].path)+'</p><p>登録だけを解除します。実ファイルと素材のキューは残ります。</p>'+actions('登録解除','forgetYes',v))
 })
 on('forgetYes',(_,v)=>{
  host.forget(selected,f().locations[v].path).then(x=>{mergeAsset(x);close();drawLibrary()})
 })
 on('edit',()=>{editAsset()})
 on('saveasset',(_,v)=>{saveAsset(v)})
 on('ext',()=>{extension()})
 on('sceneAdd sceneDelete sceneCue character detect',(act,v)=>{sceneAction(act,v)})
}
