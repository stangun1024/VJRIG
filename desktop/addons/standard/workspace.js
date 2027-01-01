function graphButton(label,key,cls=''){
 return '<button data-act="graph" data-v="'+esc(key)+'" class="'+cls+'">'+esc(label)+'</button>'
}

function confirmViewChange(removed){
 const msg=removed.length?'デッキ '+removed.join('・').toUpperCase()+' の再生が終了します。':'本番出力の入力が切り替わります。'
 modal('出力構成を変更','<p>'+msg+'</p><div class="actions"><button data-act="close">キャンセル</button><button id="confirmView" class="primary">変更する</button></div>')
 const el=$('#modal')
 return new Promise(resolve=>{
  let yes=false
  $('#confirmView').onclick=()=>{yes=true;close()}
  el.addEventListener('close',()=>resolve(yes),{once:true})
 })
}
function settingsButton(m,detailed){
 const label=detailed?'詳細設定':'設定'
 return '<button class="gear" data-act="graph" data-v="options:'+esc(m.id)+'" aria-label="'+esc(m.title)+' の'+label+'">'+icon('Settings')+label+'</button>'
}
// The catalog supplies capabilities. Built-in entries also have a short operator-facing summary.
const addonGroups=[
 ['extensions','Blocks','追加アドオン'],
 ['playback','SlidersVertical','再生・ミックス'],
 ['media','FolderOpen','素材管理'],
 ['connections','ArrowRightLeft','入出力・連携'],
 ['layers','Layers','合成レイヤー'],
 ['legacy','PanelsTopLeft','旧方式の設定']
]
const addonInfo={
 compact:['LayoutGrid','デッキの並び方とプレビューの大きさを変更します。',(s,fields)=>s.columns+' 列 ・ プレビュー '+fields.size.choices[s.size]],
 standard:['PanelsTopLeft','左右のデッキに表示するパッド、波形、エフェクトを選びます。',s=>s.pads==='0'?'パッド非表示':'パッド '+s.pads+' 枠'],
 'matrix.six':['Blocks','クリップの列数、ブレンド、数字キーと MIDI の動作を変更します。',(s,fields)=>s.columns+' 列 ・ '+fields.blend.choices[s.blend]],
 pads:['KeyboardMusic','登録したキューをパッドから再生できます。'],
 wave:['SlidersVertical','音声の波形を表示し、再生位置を確認できます。'],
 mixer:['SlidersHorizontal','AUTO で映像を切り替える時間を設定します。',(s,fields)=>'AUTO '+fields.duration.choices[s.duration]],
 midi:['Keyboard','MIDI 機器から再生やミックスを操作できます。'],
 pip:['PanelsTopLeft','他のウィンドウの映像を取り込み、本番映像に重ねます。'],
 spout:['MonitorUp','本番映像を同じ PC の Spout 対応アプリに送ります。']
}
function addonSwitch(name,act,key,on){
 return `<button class="addonSwitch${on?' on':''}" role="switch" aria-label="${esc(name)}" aria-checked="${on}"
  data-act="${act}" data-v="${esc(key)}"><span>${on?'有効':'無効'}</span><i></i></button>`
}
function addonRow(symbol,name,description,actions,summary='',keywords=''){
 return `<div class="addonRow" data-keywords="${esc(keywords)}">
  <span class="addonSymbol">${icon(symbol)}</span>
  <div class="addonCopy"><strong>${esc(name)}</strong>${description?'<p>'+esc(description)+'</p>':''}</div>
  ${summary?'<span class="addonValue">'+esc(summary)+'</span>':''}
  <div class="addonActions">${actions}</div>
 </div>`
}
function addonRows(){
 const rows=Object.fromEntries(addonGroups.map(([id])=>[id,[]]))
 const current=vj.catalog.find(m=>m.id===db.graph.mixer)
 const compatible=m=>m.channelModel?.sessionKey??(m.channelModel?m.id:'layers')
 const mixers=vj.catalog.filter(m=>m.kind==='mixer'&&m.input.length===current?.input.length&&
  (!db.graph.channels||m.channelMixer&&compatible(m)===compatible(current)))
 if(mixers.length>1){
  rows.playback.push(addonRow('SlidersHorizontal','ミキサー','使用するミキサーを選びます。',
   mixers.map(m=>graphButton(m.title,'mixer:'+m.id,m.id===db.graph.mixer?'on':'')).join('')))
 }
 for(const m of vj.catalog){
  if(m.kind==='layer')continue
  const fields=vj.fields(m)
  if(!m.optional&&!fields.length)continue
  const extra=!Object.hasOwn(addonInfo,m.id)
  const legacy=m.id==='compact'||m.id==='standard'
  if(legacy&&db.graph.channels)continue
  const connection=m.id==='midi'||['overlay','output'].includes(m.kind)
  const group=extra?'extensions':legacy?'legacy':connection?'connections':'playback'
  const [symbol,description,summary]=extra?['Blocks',m.description||m.id]:addonInfo[m.id]
  const toggle=m.optional?addonSwitch(m.title,'graph','toggle:'+m.id,enabled(m.id)):''
  const button=fields.length?settingsButton(m,extra):''
  const value=extra&&fields.length?fields.length+' 項目':summary?.(vj.settings(m.id),m.settings)
  const keywords=[m.id,...fields.flatMap(f=>[f.group,f.label])].join(' ')
  rows[group].push(addonRow(symbol,m.title,description,button+toggle,value,keywords))
 }
 for(const [id,symbol,name,,description] of modDefs){
  rows.media.push(addonRow(symbol,name,description,(id==='thumb'?padDisplaySetting():'')+addonSwitch(name,'toggle',id,!!db.mods[id])))
 }
 rows.connections.push(addonRow('ArrowRightLeft','外部ツール連携','Codex（MCP）の変更提案・AIの直接操作や、楽曲情報・解析候補の WebSocket 連携を設定します。',
  '<button data-act="bridge">'+icon('Settings')+'接続設定</button>','全ワークスペース共通'))
 rows.layers.push(layerControls(),addonRow('SquarePen','テキストオーバーレイ','合成レイヤーの手前に、A/B を切り替えても残る文字を表示します。',
  '<button data-act="caption" aria-label="テキストオーバーレイ の設定">'+icon('Settings')+'設定</button>'))
 return rows
}
function layerControls(){
 return addonRow('Layers','合成レイヤー・映像配線','ページ編集または映像ノードエディターで構成し、保存すると本番に反映されます。',graphButton('映像ノードエディター ↗','video'))
}
function modules(){
 const root=$('#modules')
 const rows=addonRows()
 const groups=addonGroups.filter(([id])=>rows[id].length)
 if(!root.childElementCount){
  root.innerHTML=`<aside class="addonSide">
   <h2>${icon('Blocks')}アドオン</h2>
   <div class="addonCategories" role="group" aria-label="カテゴリー"></div>
   <div class="addonPackages"><small>全ワークスペース共通</small>
    <button data-act="graph" data-v="packages">${icon('Plus')}アドオン管理</button>
    <span>追加・更新・アンインストール</span>
   </div>
  </aside>
  <div class="addonMain">
   <div class="addonToolbar">
    <div><h2>ワークスペース設定</h2><p></p></div>
    <label class="addonSearch">${icon('Search')}<input type="search" placeholder="名前・説明・設定項目で検索" aria-label="すべてのアドオンを検索"></label>
   </div>
   <div class="addonList"></div>
   <div class="addonEmpty" hidden><strong role="status">一致する機能がありません</strong><button>検索をクリア</button></div>
  </div>`
  const search=$('.addonSearch input')
  $('.addonCategories').onclick=e=>{
   const button=e.target.closest('[data-category]')
   if(!button)return
   search.value=''
   filterAddons(button.dataset.category)
  }
  search.oninput=()=>filterAddons('all')
  $('.addonEmpty button').onclick=()=>{search.value='';filterAddons('all');search.focus()}
 }
 $('.addonToolbar p').textContent='パネルの配置はパフォーマンス画面の「'+(vj.hasPages()?'ページ編集':'レイアウト')+'」で変更できます。'
 const list=$('.addonList'),search=$('.addonSearch input')
 const current=$('.addonCategories [aria-pressed=true]')?.dataset.category
 const focused=root.contains(document.activeElement)?document.activeElement:null
 const scroll=list.scrollTop
 $('.addonCategories').innerHTML=[['all','LayoutGrid','すべての機能'],...groups].map(([id,symbol,title])=>
  `<button data-category="${id}" aria-pressed="false">${icon(symbol)}${title}</button>`).join('')
 list.innerHTML=groups.map(([id,,title])=>
  `<section data-group="${id}"><h3>${title}</h3><div class="addonRows">${rows[id].join('')}</div></section>`).join('')
 if(addonReturn)search.value=addonReturn.search
 const category=addonReturn?.category??current
 filterAddons(groups.some(([id])=>id===category)?category:'all')
 list.scrollTop=addonReturn?.scroll??scroll
 const key=addonReturn?.key??(focused?.matches('[role=switch]')?focused.dataset.v:null)
 const target=key?Array.from(list.querySelectorAll('[data-v]')).find(b=>b.dataset.v===key):
  focused?.id==='padDisplay'?$('#padDisplay'):null
 target?.focus({preventScroll:true})
 addonReturn=null
}
function filterAddons(category){
 const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'')
 const term=normalize($('.addonSearch input').value)
 for(const button of $$('.addonCategories button'))button.setAttribute('aria-pressed',button.dataset.category===category)
 const list=$('.addonList')
 for(const group of list.children){
  const match=normalize(group.querySelector('h3').textContent).includes(term)
  const rows=group.querySelector('.addonRows')
  for(const row of rows.children)row.hidden=!match&&!normalize(row.textContent+' '+(row.dataset.keywords??'')).includes(term)
  group.hidden=(category!=='all'&&category!==group.dataset.group)||!rows.querySelector(':scope > :not([hidden])')
 }
 $('.addonEmpty').hidden=!!list.querySelector('section:not([hidden])')
 list.scrollTop=0
}

function optionEditor(id){
 const spec=vj.catalog.find(m=>m.id===id)
 const fields=vj.fields(spec).filter(f=>!db.graph.channels||spec.kind!=='ui'||!['deckCount','layerCount','left','right'].includes(f.key)),values=vj.settings(id)
 const detailed=!Object.hasOwn(addonInfo,id)
 const title=esc(spec.title)+(detailed?' の詳細設定':' の設定')
 modal(title,'<form id="addonForm"><div class="optionFields"></div><p class="error" role="alert"></p>'+
 '<div class="actions"><button type="button" data-act="close">キャンセル</button><button class="primary" type="submit" data-save="'+id+'">保存</button></div></form>')
 const form=$('#addonForm'),controls=new Map(),groups=new Map()
 const container=form.querySelector('.optionFields')
 if(detailed){
  const scope=document.createElement('p')
  scope.className='addonScope'
  scope.textContent='「'+db.title+'」の設定です。'+(spec.kind==='dock'?'同じアドオンの全パネルに適用されます。':'')
  form.prepend(scope)
  form.classList.add('addonDetails')
 }
 const control=vj.settingControl
 for(const f of fields){
  const label=document.createElement('label')
  const input=control.create(f,values[f.key])
  label.className=f.type==='boolean'?'check':'field'
  input.dataset.setting=f.key
  if(f.type==='boolean')label.append(input,f.label)
  else label.append(f.label,input)
  if(f.help){const hint=document.createElement('small');hint.textContent=f.help;label.append(hint)}
  const group=typeof f.group==='string'?f.group.trim():''
  if(group&&!groups.has(group)){
   const box=document.createElement('fieldset'),legend=document.createElement('legend')
   legend.textContent=group
   box.append(legend);container.append(box);groups.set(group,box)
  }
  const parent=groups.get(group)??container
  parent.append(label)
  controls.set(f.key,input)
 }
 function deckChoices(){
  const count=controls.get('deckCount')?.valueAsNumber
  let ids=D
  if(spec.kind==='ui'&&Number.isSafeInteger(count)&&count>=2&&controls.get('deckCount').validity.valid){
   ids=count>D.length?vj.resize(db.graph,count).decks:D.slice(0,count)
  }
  for(const f of fields.filter(f=>f.type==='deck')){
   const input=controls.get(f.key),value=input.value||values[f.key]
   input.replaceChildren(...ids.map(d=>new Option(d.toUpperCase(),d)))
   input.value=ids.includes(value)?value:ids[f.key==='right'?1:0]
  }
  return ids
 }
 deckChoices()
 const reset=document.createElement('button')
 reset.type='button';reset.textContent='初期値に戻す'
 reset.onclick=()=>{
  const initial=vj.initialSettings(spec)
  for(const [key,input] of controls)control.write(input,initial[key])
  deckChoices()
 }
 form.querySelector('.actions').prepend(reset)
 controls.get('deckCount')?.addEventListener('change',deckChoices)
 form.onsubmit=async event=>{
  event.preventDefault()
  const submit=form.querySelector('[type=submit]')
  if(submit.disabled)return
  submit.disabled=true
  try{
   const ids=deckChoices()
   const raw=Object.fromEntries([...controls].map(([key,el])=>[key,control.read(el)]))
   const parsed=vj.parseOptions({...spec,settings:Object.fromEntries(fields.map(f=>[f.key,f]))},raw,ids)
   if(id==='standard'&&parsed.left&&parsed.left===parsed.right)throw Error('左右に別々のデッキを選択してください')
   await vj.flush()
   if(spec.packageId&&vj.catalog.find(m=>m.id===id)?.url!==spec.url)
    throw Error('アドオンが変更されました。閉じてから設定を開き直してください。')
   const graph=structuredClone(vj.state.graph)
   if(id===graph.ui||graph.channels&&spec.sessionPresenter){
    if(id!==graph.ui){graph.options[id]=parsed;await vj.configure(graph)}
    const current=id===graph.ui?parsed:graph.options[graph.ui]??{}
    if(!await vj.switchUI(graph.ui,current))return
   }else{
    graph.options={...graph.options,[id]:parsed}
    await vj.edits.commit(spec.title,graph,['options'])
   }
   close();notice(spec.title+' の設定を保存しました')
  }catch(e){
   if(form.isConnected)form.querySelector('.error').textContent=e.message
   else notice(e.message)
  }finally{submit.disabled=false}
 }
}
async function graphAction(value){
 if(value==='packages')return vj.openPackages()
 const [act,key,addon]=value.split(':'),i=Number(key)
 if(act==='options')return optionEditor(key)
 if(act==='ui'){
  // Wait for the workspace dialog's close event before reusing it for live-output confirmation.
  if($('#modal').open)await new Promise(resolve=>{
   $('#modal').addEventListener('close',resolve,{once:true})
   close()
  })
  if(key===db.graph.ui)change('live')
  else await vj.switchUI(key)
  return
 }
 await vj.flush()
 const graph=structuredClone(vj.state.graph)
 switch(act){
  case 'mixer':graph.mixer=key;break
  case 'toggle':
   if(enabled(key))graph.disabled.push(key)
   else graph.disabled=graph.disabled.filter(id=>id!==key)
   break
  case 'port':
   graph.inputs[i]=addon
   if(graph.ui==='standard'&&graph.options?.standard)graph.options.standard[i?'right':'left']=addon
   break
  case 'video':return vj.openVideo('layers')
  default:return
 }
 await vj.configure(graph)
 if(act==='toggle'&&vj.catalog.find(m=>m.id===key).kind==='panel'){
  sessionStorage.setItem('returnModules',JSON.stringify({
   key:value,category:$('.addonCategories [aria-pressed=true]').dataset.category,
   search:$('.addonSearch input').value,scroll:$('.addonList').scrollTop
  }))
  return location.reload()
 }
 close()
}
function routeInput(i,d){
 const old=db.graph.inputs[i]
 const action='port:'+i+':'+d
 if(!db.graph.channels&&db.protect&&active(old))return modal('出力中の入力を変更','<p>'+old.toUpperCase()+' から '+d.toUpperCase()+' に切り替えますか？</p>'+actions('切り替える','graph',action))
 graphAction(action).catch(e=>notice(e.message))
}
document.addEventListener('change',e=>{
 if(e.target.dataset.port===undefined)return
 const i=+e.target.dataset.port,d=e.target.value
 e.target.value=db.graph.inputs[i]
 routeInput(i,d)
})
let addonReturn=JSON.parse(sessionStorage.getItem('returnModules'))
if(addonReturn){
 sessionStorage.removeItem('returnModules');page='modules'
}
