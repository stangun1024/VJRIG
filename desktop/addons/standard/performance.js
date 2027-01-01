'use strict'
let knobs,fxDefaults
function initFxControls(fields,defaults){
 fxDefaults=defaults
 knobs=Object.entries(fields).filter(([,f])=>f.type==='integer')
}
function drawKnobs(reset=false){
 const html=knobs.map(([k,field])=>{
  const label=field.label.replace('（%）',''),max=field.max
  if(reset||fx[k]==null)fx[k]=field.default
  return '<label class="knob" title="'+label+'（ダブルクリックで戻す）"><span>'+label+'</span><input data-fx="'+k+'" data-control="/vj/set/fx/'+k+'" aria-label="'+label+'" type="range" max="'+max+'" value="'+fx[k]+'" style="--pct:'+fx[k]/max*100+'%"><output>'+fx[k]+'</output></label>'
 }).join('');
 if($('#knobs'))$('#knobs').innerHTML=html
}
function updateStatus(){
 const columns=vj.backgroundColumns(),keys=$('#columnKeys')
 const modes=[columns?'列 1–'+columns:'',vj.backgroundMidi()?'クリップ MIDI':''].filter(Boolean).join(' / ')
 keys.hidden=!modes||page!=='live'
 if(keys.dataset.modes!==modes){
  keys.dataset.modes=modes
  keys.textContent=modes+' 非表示時も有効'
 }
 const label=fx.black?'BLACK':D.filter(active).map(d=>d.toUpperCase()).join(' + ')||'待機'
 const status='出力  '+label+'　1920 × 1080'
 if($('#outStatus').textContent!==status)$('#outStatus').textContent=status
 const title=db.graph.channels?D.length+' DECK'+(D.length>1?'S':''):vj.catalog.find(m=>m.id===db.graph.ui)?.title
 if($('#moduleCount').textContent!==title)$('#moduleCount').textContent=title
}
function updateMix(){
 const [left,right='—']=db.graph.channels?['A','B']:db.graph.inputs.map(d=>d.toUpperCase())
 if($('#fade')){
  $('.cross .a').textContent=left;$('.cross .b').textContent=right
  $('#fade').value=mix
  for(const el of document.querySelectorAll('#fader button,#fade'))el.disabled=!vj.routingInfo(db.graph).fade
 }
 for(const d of D){
  const state=$('#'+deckId(d)+' .state');if(!state)continue;
  const on=!!deck[d].id&&active(d)&&!fx.black;state.classList.toggle('live',on);
  const label=on?'ON AIR':fx.black?'BLACK':'STANDBY';
  if(state.textContent!==label)state.innerHTML='<span class="dot"></span>'+label;
  const seek=$('[data-seek="'+d+'"]');
  seek.disabled=!deck[d].id||!!deck[d].lock&&on;
  seek.parentElement.classList.toggle('locked',seek.disabled);
 }
 updateStatus()
 if($('#fxColor'))$('#fxColor').value=fx.effect??'none'
 for(const k of ['fx','mirror','invert','black'])$$('[data-act="'+k+'"]').forEach(btn=>btn.classList.toggle('on',fx[k==='fx'?'on':k]));
 $('#liveBadge')?.classList.toggle('dark',fx.black);


}
function setMix(value){
 // MIDI CC updates the local controls synchronously, before the engine reply.
 mix=value;updateMix()
 vj.controls.dispatch('/vj/set/mixer/crossfade',value/100).catch(e=>notice(e.message))
}
function transition(auto){vj.controls.dispatch('/vj/cmd/mixer/'+(auto?'auto':'cut')).catch(e=>notice(e.message))}
function applyFx(key){
 const path='/vj/set/fx/'+key
 const spec=knobs.find(([k])=>k===key)
 const change=spec?vj.controls.dispatch(path,fx[key]/spec[1].max):vj.controls.toggle(path)
 change.catch(e=>notice(e.message))
}
function openScreen(mode){
 full=mode;const x=$('#modal');x.className='theater';x.innerHTML='<div id="screen"><canvas width="1920" height="1080"></canvas></div><div id="caption"></div><div class="screenbar">'+(mode==='output'?'PROGRAM　・　出力モニター':'DECK '+mode.toUpperCase())+'<div class="push"></div>'+(mode==='output'&&vj.routingInfo(db.graph).fade?'<button data-act="cut">CUT</button><button data-act="auto">AUTO</button><button data-act="black">暗転</button>':'')+ib('X','close','閉じる')+'</div>';updateMix();x.showModal()
}
async function route(act,v){
 if(act==='routing'){
  const displays=await host.displays()
  modal('外部出力','<p>OBSでは「VJ System PROGRAM」をウィンドウキャプチャしてください。</p><button class="option" data-act="project" data-v="obs">OBS 用ウィンドウ</button>'+
   displays.map(d=>'<button class="option" data-act="project" data-v="'+d.id+'">全画面　'+esc(d.label)+(d.primary?'（メイン）':'')+'</button>').join('')+
   (vj.state.projecting?'<button data-act="endProject">別窓を閉じる</button>':'')+
   [['video.camera','カメラ'],['video.spoutin','Spout 入力'],['video.ndiin','NDI 入力'],['ndiout','NDI 送信'],['recorder','録画']]
    .filter(([id])=>vj.state.active.includes(id)).map(([id,title])=>'<button data-act="stopIO" data-v="'+id+'">'+title+' 停止</button>').join('')+
   (enabled('spout')?'<p>Spout 送信名　VJ System</p><button data-act="spout">Spout '+(vj.state.active.includes('spout')?'停止':'開始')+'</button>':'')+
   (enabled('pip')?'<p>選択したウィンドウの映像を右上に重ねます。音声は含みません。</p><button data-act="pip">PiP 入力を選択</button> '+(vj.state.active.includes('pip')?'<button data-act="endPip">PiP 停止</button>':''):''))
  return
 }
 if(act==='pip'){
  const sources=await host.sources()
  return modal('PiP 入力',sources.map(s=>'<button class="option" data-act="pickWindow" data-v="'+esc(s.id)+'">'+esc(s.name)+'</button>').join('')||'ウィンドウがありません')
 }
 if(act==='stopIO'){
  if(vj.state.active.includes(v))await vj.command(v.replace(/^video\./,''),{action:'stop'})
 }else await vj.command(act,v)
 close()
}
async function resolveDraft(){
 if(!vj.editing())return true
 modal('構成の下書き','<p>ページ配置と映像構成をまとめて保存して本番に反映しますか？</p><div class="actions"><button data-act="close">編集に戻る</button><button id="discardLayout">破棄して移動</button><button class="primary" id="saveLayout">保存して移動</button></div>')
 const decision=await new Promise(resolve=>{
  let result
  $('#discardLayout').onclick=()=>{result=false;close()}
  $('#saveLayout').onclick=()=>{result=true;close()}
  $('#modal').addEventListener('close',()=>resolve(result),{once:true})
 })
 if(decision===undefined)return false
 try{await vj.finishEditing(decision);await vj.flush();return true}catch(e){notice(e.message);return false}
}
async function workspaces(){
 if(!await resolveDraft())return
 const list=await host.workspaces()
 const modes=vj.catalog.filter(m=>m.kind==='ui'&&(!m.templates?.setup?.mixer||m.templates.setup.mixer===db.graph.mixer)&&(!vj.hasPages()||!m.workspace)).map(m=>
  graphButton(m.id==='standard'?'2入力ミキサー':m.title,'ui:'+m.id,m.id===db.graph.ui?'on':'')).join('')
 const rows=list.map(w=>'<button class="option wsChoice" data-act="switchWorkspace" data-v="'+esc(w.id)+'" '+(w.current?'aria-current="true" disabled':'')+'><span><b>'+esc(w.title)+'</b><small>'+w.decks+' 台　'+w.mode+(w.pages?'　'+w.pages+' ページ':'')+'</small></span>'+(w.current?'<em>使用中</em>':'')+'</button>').join('')
 modal('ワークスペース','<div class="wsIntro">デッキ・合成・MIDI・ページをまとめて切り替えます。<br>素材と共通キューはすべてのワークスペースで共有します。</div>'+
  '<div class="wsActions"><button class="primary" data-act="newWorkspace">'+icon('Plus')+'新規作成</button><button data-act="copyWorkspace">複製</button><button data-act="renameWorkspace">名前を変更</button></div>'+
  '<div class="wsList">'+rows+'</div>'+
  (modes?'<p>従来の操作画面</p><div class="workspaceModes">'+modes+'</div>':'')+
  (vj.hasPages()?'<p>表示だけを変えるには、演奏画面のページタブまたは「＋」を使います。</p>':'<p>「デッキ管理」で共通ミキサーに切り替えると、ページを追加できます。</p>'))
}
function workspaceName(base){
 return host.workspaces().then(list=>{
  let name=base.slice(0,90)
  for(let i=2;list.some(w=>w.title===name);i++){
   const tail=' '+i;name=base.slice(0,90-tail.length)+tail
  }
  return name
 })
}
async function nameWorkspace(copy){
 const name=copy?await workspaceName(db.title.slice(0,86)+' コピー'):db.title
 modal(copy?'ワークスペースを複製':'ワークスペース名を変更',field(copy?'複製先の名前':'ワークスペース名',copy?'copyTitle':'wsTitle',name)+
  (copy?'<p>ページ、デッキ設定、パッドや MIDI の割り当てを引き継ぎます。</p>':'')+actions(copy?'複製して開く':'名前を保存',copy?'createCopy':'savename'))
 const input=$(copy?'#copyTitle':'#wsTitle');input.maxLength=90;input.select()
}
function newWorkspace(){
 modal('ワークスペースを新規作成',field('ワークスペース名','newTitle','')+
  '<label class="templateField">テンプレート<select id="workspaceTemplate">'+
  vj.templates.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.title)+'</option>').join('')+
  '</select></label><div id="templateInfo"></div><p>素材と共通キューを共有します。デッキ数とページは後から変更できます。</p>'+
  actions('作成して開く','createWorkspace'))
 const select=$('#workspaceTemplate'),input=$('#newTitle')
 input.maxLength=90
 select.value=vj.templates.find(t=>t.startup)?.id??vj.templates[0].id
 select.onchange=()=>{
  const g=vj.newGraph(select.value)
  $('#templateInfo').textContent=g.decks.length+' 台　・　'+vj.routingInfo(g).title+'　・　'+g.layouts[g.ui].pageName
  input.placeholder=select.selectedOptions[0].text
 }
 select.onchange();input.focus()
}
let switchingWorkspace=false
async function switchWorkspace(id,title,fresh=false,template){
 if(switchingWorkspace)return
 switchingWorkspace=true
 clearTimeout(phonesSave)
 try{await openWorkspace(id,title,fresh,template)}
 finally{switchingWorkspace=false}
}
async function openWorkspace(id,title,fresh,template){
 await vj.flush()
 if(!save([]))return
 const before=db.graph
 const {current,settings}=await host.workspaceInfo(id)
 const target=fresh?{title,graph:vj.newGraph(template)}:settings
 await vj.checkWorkspace(target)
 const warnings=vj.workspaceImpact(target,db)
 if(warnings.length){
  const name=title??target.title??defaults().title
  modal('ワークスペースの変更','<p>「'+esc(name)+'」を開きます。</p>'+warnings.map(x=>'<p>'+esc(x)+'</p>').join('')+
   '<div class="actions"><button data-act="close" autofocus>キャンセル</button><button class="primary" id="confirmWorkspace">変更して開く</button></div>')
  const ok=await new Promise(resolve=>{
   let approved=false
   $('#confirmWorkspace').onclick=()=>{approved=true;close()}
   $('#modal').addEventListener('close',()=>resolve(approved),{once:true})
  })
  if(!ok)return
  // A running AUTO or pending panel edit may have changed while the dialog was open.
  await vj.flush()
 }
 let state
 try{
  state=await host.switchWorkspace(id,title,fresh,target.graph)
  await vj.command('workspace')
 }catch(e){
  try{await host.switchWorkspace(current)}
  catch(restore){throw Error('構成の切替に失敗　'+e.message+'　元の構成の復元にも失敗　'+restore.message)}
  throw Error('構成の切替に失敗しました。元の構成を維持します。　'+e.message)
 }
 vj.clearBoard()
 const next=vj.state.graph
 vj.crossfade.setDuration(Number(vj.settings('mixer').duration))
 if(before.channels||next.channels||before.ui!==next.ui||String(before.disabled)!==String(next.disabled)||next.ui!=='standard'){
  location.reload();return
 }
 syncFolders(state.folders)
 db={...defaults(),...state.settings,files:state.files,graph:next}
 D=next.decks;deck=vj.state.deck
 audioMixer.level(db.phonesVolume??25)
 db.midiBindings??={};uid=state.nextCue;snapshot.clear();db.files.forEach(remember)
 deletedCues.length=0;showUndo();close();cue=null;resetFilters()
 $('#workspace span').textContent=db.title
 mountDecks();change('live')
 vj.restoreLayout()
}
async function connection(mode){
 const info=await host.connect(mode)
 const {enabled,direct}=await host.assistant(mode==='codex-on'?'start':mode==='codex-off'?'stop':undefined)
 const controls=enabled?
  check('AIに直接操作を許可','codexDirect',direct)+
  '<p>オンにすると、接続中のツールからの変更を確認なしで保存します。本番映像や導入済みパッケージにも反映されます。連携を停止すると許可は解除されます。</p>'+
  '<button data-act="bridge" data-v="codex-off">Codex 連携を停止</button>':
  '<button data-act="bridge" data-v="codex-on">Codex 連携を開始</button>'
 modal('ローカル連携','<h3>Codex（MCP）</h3><p>このPCの同じユーザーで動くツールが素材情報・アドオン・配置・映像配線を読み取れます。通常は画面下部の「Codex 提案」で変更を確認します。</p>'+
  controls+'<hr><h3>楽曲・解析ツール</h3>'+(info?'<p>接続情報は信頼できるツールだけに渡してください。停止するとトークンが失効します。</p>'+field('URL','url',info.url)+field('トークン','token',info.token)+'<button data-act="bridge" data-v="stop">停止</button>':'<p>このPC上のクライアントから素材検索、解析候補の追加、楽曲情報の送受信を許可します。</p><button data-act="bridge" data-v="start">開始</button>'))
 const toggle=$('#codexDirect')
 if(toggle)toggle.onchange=async()=>{
  toggle.disabled=true
  try{toggle.checked=(await host.assistant(toggle.checked?'direct':'review')).direct}
  catch(error){toggle.checked=!toggle.checked;notice(error.message)}
  finally{toggle.disabled=false}
 }
}
