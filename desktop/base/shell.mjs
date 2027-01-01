import {loadAddon,reportPackage} from '../addons/catalog.mjs'
import {panelSDK,publishPanel} from './panel-sdk.mjs'
import {dispatchStandard} from './standard-actions.mjs'
import {diagnostics} from './diagnostics.mjs'
const consoleMarkup=`
  <section id="console">
    <article id="program">
      <div class="bar"><span id="liveBadge"><span class="dot"></span> LIVE</span><strong>PROGRAM</strong>
        <button class="push" data-act="black" data-control="/vj/set/fx/black"><i data-i="Square"></i>暗転</button>
        <button class="icon" data-act="output" title="最終出力を拡大"><i data-i="Maximize2"></i></button>
      </div>
      <div id="programView" aria-label="最終出力"><div id="programMix"></div><div id="programCaption"></div></div>
      <div id="fader">
        <div class="cross"><b class="a">A</b><div class="track"><input aria-label="クロスフェーダー" type="range" min="0" max="100" value="0" id="fade" data-control="/vj/set/mixer/crossfade"></div><b class="b">B</b></div>
        <button data-act="cut" data-control="/vj/cmd/mixer/cut">CUT</button><button data-act="auto" data-control="/vj/cmd/mixer/auto">AUTO</button>
        <select id="speed" aria-label="フェード時間"><option>0.5s</option><option selected>1.0s</option><option>2.0s</option><option>4.0s</option></select>
      </div>
    </article>
  </section>
  <article id="effects" aria-label="マスターFX">
    <button data-act="fx" data-control="/vj/set/fx/on" id="fx" title="マスターエフェクトのオン・オフ"><i data-i="Power"></i>マスターFX</button>
    <select id="fxColor" aria-label="カラー"><option value="none">通常</option><option value="mono">モノクロ</option><option value="sepia">セピア</option></select>
    <div id="knobs"></div>
    <button data-act="mirror" data-control="/vj/set/fx/mirror"><i data-i="FlipHorizontal"></i>ミラー</button>
    <button data-act="invert" data-control="/vj/set/fx/invert"><i data-i="Contrast"></i>反転</button>
    <button class="icon" title="エフェクトをリセット" data-act="resetfx"><i data-i="RotateCcw"></i></button>
  </article>
`
import {fxFields,neutralFx} from './fx.mjs'
import {contextActions} from '../addons/standard/context-actions.mjs'
function script(src){
 return new Promise((resolve,reject)=>{
  const el=document.createElement('script')
  el.src=src;el.onload=resolve;el.onerror=()=>reject(Error(src));document.body.append(el)
 })
}
export async function activate(sdk){
 document.body.innerHTML=`
<header>
  <div class="logo"><svg viewBox="0 0 46 32" width="40" fill="currentColor"><path d="M0 2h9l5 17L25 2h9L15 31H9zm20 29 5-8h4L39 2h7L34 28l-4 3Z"/></svg>VJRIG</div>
  <button id="workspace" aria-label="ワークスペース" title="ワークスペース" data-act="workspace"><i data-i="PanelsTopLeft"></i><span>2DECK VDJ</span><i data-i="ChevronDown"></i></button>
  <nav>
    <button data-act="page" data-v="live"><i data-i="SlidersVertical"></i>パフォーマンス</button>
    <button data-act="page" data-v="library"><i data-i="FolderOpen"></i>素材管理</button>
    <button data-act="page" data-v="nodes"><svg width="16" height="16" viewBox="0 0 18 18" stroke="currentColor" fill="none" stroke-width="1.5"><rect x="1" y="1" width="6" height="5" rx="1"/><rect x="11" y="12" width="6" height="5" rx="1"/><path d="M7 3.5Q13 3.5 9 9T11 14.5"/></svg>映像ノードエディター</button>
    <button data-act="page" data-v="modules"><i data-i="Blocks"></i>アドオン</button>
  </nav>
  <div class="right">
    <div id="legacyActions" hidden><button data-act="enablePages">ページを使う</button></div>
    <button class="icon" data-act="keys" title="ショートカット"><i data-i="Keyboard"></i></button>
    <button class="icon" data-act="settings" title="設定"><i data-i="Settings"></i></button>
    <button data-act="routing" id="routing">外部出力</button><button data-act="output" class="output"><i data-i="MonitorUp"></i>出力モニター</button>
  </div>
</header>
<div id="pageBar" hidden>
  <div id="pageControls">
    <span class="pageLabel">ページ</span>
    <div id="pageTabs" role="group" aria-label="演奏ページ"></div>
    <button id="pageAdd" title="ページを追加" aria-label="ページを追加">＋</button>
    <button id="pageOptions" title="ページの名前・複製・並べ替え・削除、編集中のプリセット" aria-label="ページの管理">•••</button>
  </div>

  <button id="layoutEdit" class="push" hidden title="パネルの配置を編集">ページ編集</button>
  <button id="deckManage" title="台数・送出先・合成順を変更">デッキ管理</button>
</div>
<dialog id="pageDialog"></dialog>
<main>
  <section id="performance" hidden></section>
  ${consoleMarkup}
  <section id="library">
    <aside id="folders"></aside>
    <section id="browser">
      <div id="libraryTabs">
        <div id="tabList" role="group" aria-label="プレイリスト"></div>
        <button data-act="newTab"><i data-i="Plus"></i>新規プレイリスト</button>
        <button data-act="editTab" class="icon" title="プレイリスト名を変更" aria-label="プレイリスト名を変更"><i data-i="Pencil"></i></button>
        <button data-act="deleteTab" class="icon" title="プレイリストを削除" aria-label="プレイリストを削除"><i data-i="X"></i></button>
      </div>
      <div class="tools">
        <label class="search"><i data-i="Search"></i><input id="search" type="search" autocomplete="off" placeholder="素材・タグ・キューを検索" aria-label="素材を検索"><kbd>/</kbd></label>
        <button data-act="filter" title="絞り込み"><i data-i="ListFilter"></i>絞り込み</button>
        <select id="sort" aria-label="並べ替え"><option value="new">追加日順</option><option value="abc">名前順</option><option value="length">再生時間順</option></select>
        <div class="views"><button data-act="view" data-v="grid" class="icon" title="グリッド表示"><i data-i="LayoutGrid"></i></button><button data-act="view" data-v="list" class="icon" title="リスト表示"><i data-i="List"></i></button></div>
      </div>
      <div id="tagFilters" hidden></div>
      <div id="selectionBar">
        <label title="表示中の素材をすべて選択（Ctrl+A）"><input type="checkbox" id="selectAll">全選択</label>
        <output id="selectionCount"></output>
        <button data-act="clearSelection" title="選択を解除（Esc）">解除</button>
        <button data-act="addToTab" class="push"><i data-i="List"></i>プレイリストに追加</button>
        <button data-act="removeFromTab">リストから外す</button>
        <button data-act="deleteAssets" class="danger" title="ライブラリから削除（Delete）">削除</button>
        <button data-act="restoreAssets"><i data-i="RotateCcw"></i>復元</button>
      </div>
      <div id="results"></div>
    </section>
    <aside id="inspector"></aside>
  </section>
  <section id="nodes" hidden></section>
  <section id="modules" hidden></section>
</main>
<footer><span class="dot"></span><span>LOCAL</span><em></em><span id="outStatus"></span><em></em><span id="moduleCount"></span><div class="push"></div>
 <button id="codexReview" hidden>Codex</button>
 <div id="phones">
  <button id="analysisStop" hidden title="音声解析を停止"></button>
  <button data-act="audioSetup" title="ヘッドホン・本番音声・解析入力の設定"><i data-i="Headphones"></i><b>CUE</b><span id="phonesName">出力先を選択</span><i data-i="ChevronDown"></i></button>
  <input type="range" aria-label="ヘッドホン音量" min="0" max="100" id="phonesVolume">
  <output for="phonesVolume" id="phonesLevel"></output>
 </div>
 <span id="columnKeys" hidden></span><em></em><button id="runtimeInfo" title="描画時間・接続・MIDI モニター">診断</button><button id="midi" data-act="midi" title="MIDI 割り当て"><i data-i="KeyboardMusic"></i>MIDI <span>未接続</span></button><em></em><i data-i="Database"></i><span id="dbCount"></span><em></em><time></time></footer>
<dialog id="modal"></dialog>
<div id="notice" role="status"></div>
<div id="undoCue" role="status" hidden><span></span><button data-act="undoCue">元に戻す</button></div>`
 document.querySelector('#runtimeInfo').onclick=()=>diagnostics(sdk)
 await script('../assets/icons.js')
 await script('addons/standard/common.js')
 await script('base/actions.js')
 if(enabled('pads'))await script('base/hot-cues.js')
 const mounts=new Map()
 for(const m of sdk.catalog.filter(m=>m.kind==='panel')){
  if(sdk.state.graph.disabled.includes(m.id))continue
  try{
   const services=await loadAddon(m,panel=>panel.activate(panelSDK(sdk),m,script))
   publishPanel(m.id,services)
   if(typeof services?.mount==='function')mounts.set(m.id,services.mount.bind(services))
  }catch(error){
   if(!m.optional&&!m.packageId)throw error
   reportPackage(m,error)
   console.error(error)
   notice(m.title+' を読み込めません　'+error.message)
  }
 }
 await script('addons/standard/performance.js')
 initFxControls(fxFields,neutralFx)
 await script('addons/standard/workspace.js')
 globalThis.command=dispatchStandard
 await script('addons/standard/controller.js')
 const links={
  manageDecks:()=>document.querySelector('#deckManage').click(),
  refreshAddons(){if(page==='modules')modules()},
  refreshMidi(){if(typeof midiStatus==='function')midiStatus()},
  conflict:(id,code)=>Object.entries(db.midiBindings??{}).some(([k,v])=>v===code.replace('CH','Ch ')&&k.startsWith('['+JSON.stringify(id)+',')),
  resolveDraft,handleKey:handlePerformanceKey,
  inputReady:performanceInputReady,
  refreshNative(){
   if($('#speed'))$('#speed').value=(sdk.crossfade.duration/1000).toFixed(1)+'s'
   if($('#effects'))drawKnobs()
   if($('#library'))drawLibrary()
   for(const d of sdk.state.graph.inputs)drawDeck(d)
   updateMix()
  },
  protected:()=>db.protect!==false,
  openScreen,
  browse:()=>command('add'),
  newFolder:()=>folderAction('newFolder',''),
  editFolder:id=>folderAction('editFolder','folder-'+id),
  async addToFolder(id,assetId){
   if(!collections.has('folder-'+id)||!file(assetId))return
   try{await editCollections('add',id,[assetId]);drawFolders();results()}catch(e){notice(e.message)}
  },
  edit(id,action,cueId){
   const x=file(id)
   if(!x?.id||$('#modal').open)return
   if(id!==selected)choose(id)
   if(selected!==id)return notice('素材管理で対象の素材を表示してください')
   if(action==='cue')return cueDialog(cueId)
   if(['membership','ext','edit','fav','relink'].includes(action))command(action,id)
  },
  categories:()=>libraryFolders().filter(([key])=>key!=='all').map(([id,,name])=>({id,name,tag:id.startsWith('tag:')})),
  editTagShortcuts:()=>libraryTags.editShortcuts(),
  matches:(x,key,name)=>inFolder(x,key,name),
  openConnection:()=>connection().catch(e=>notice(e.message)),
  parseTags:value=>libraryTags.parse(value),
  updateAssets(changes){
   if(changes.some(x=>file(x.id)?.revision!==x.revision))throw Error('素材が更新されました')
   for(const x of changes)Object.assign(file(x.id),x)
   if(!save(changes.map(x=>x.id)))throw Error('素材を保存できません')
   drawLibrary();D.forEach(drawDeck)
  },
  asset:id=>file(id),assets:()=>db.files,folders:()=>[...collections.values()].map(f=>({id:f.id,name:f.name,assets:[...f.assets]})),
  select:(id,region)=>choose(id,region??null),
  load:(id,region,d)=>{
   const x=file(id)
   if(!x||x.offline||x.archived||region!=null&&!x.cues.some(c=>c.id===region&&c.approved))return notice('素材またはキューが利用できません')
   choose(id,region??null);return loadDeck(d,false,id,region??null)
  },
  listen:d=>audioMixer.toggle(d),pad:(d,n,erase)=>erase?clearPad(d,n):hotCue(d,n),
  wave:x=>waveform(x),route:routeInput,notice
 }
 links.menus=contextActions(links)
 function mountPanel(id,root,settings,signal){
  if(signal.aborted)throw Error('終了した画面です')
  const mount=mounts.get(id)
  if(!mount)throw Error('配置可能なパネルがありません　'+id)
  return mount(root,settings,signal)
 }
 // Retain API 1 handles for classic layouts. New views mount by panel and deck ID.
 function consolePanels(){
  const nodes=Object.fromEntries(['console','program','library','effects','speed'].map(id=>[id,document.getElementById(id)]))
  nodes.fade=document.getElementById('fader')
  nodes.deck=side=>[...document.querySelectorAll('#console .deck')].find(el=>el.classList.contains(side))??
   [...document.querySelectorAll('.deck[data-mounted]')].find(el=>el.dataset.deck===side)??null
  return nodes
 }
 return {links,mountPanel,consolePanels,assetsChanged:files=>{files.forEach(mergeAsset);drawLibrary()},live:()=>change('live'),refresh:()=>change(page),active:()=>page==='live'&&!$('#modal').open&&!$('#deckManager')?.open,confirm:confirmViewChange}
}
