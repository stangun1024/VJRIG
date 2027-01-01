import {deckKey} from './panel-behavior.mjs'
import {layoutSave} from './layout-save.mjs'
import {contextMenu} from './context-menu.mjs'
import {fillPanelMenu,panelActions,panelChoices,panelMenuItems} from './panel-add.mjs'
import {moduleAt,moduleOrigin} from './composition.mjs'
import {pageBar} from './pages.mjs'
import {entry} from '../addons/catalog.mjs'
import {make,button,alignFixed,buildGrid} from './layout-grid.mjs'
import {layoutPanels} from './layout-panels.mjs'
import {layoutEdit} from './layout-edit.mjs'
import {item,leaf,split,leaves,panels,normalize,remove,insert} from './layout-tree.mjs'
export {item,leaf,split}
export {captureNodes} from './layout-tools.mjs'
export function createLayout(sdk,adapter,links){
 const ui=sdk.state.graph.ui,open=document.querySelector('#layoutEdit')
 const specs=new Map(Object.entries(adapter.titles).map(([id,title])=>[id,{id,title,native:true}]))
 function readDocks(){
  for(const spec of sdk.catalog){
   if(spec.kind!=='dock'||spec.managed&&sdk.state.graph.channels&&!sdk.session||spec.views&&!spec.views.includes(ui)&&!(sdk.session&&spec.managed))continue
   specs.set(spec.id,{...spec,get blocked(){
    const disabled=sdk.state.graph.disabled
    return disabled.includes(spec.id)||spec.requires.some(id=>disabled.includes(id))
   }})
  }
 }
 readDocks()
 const title=p=>p.title||specs.get(p.addon).title
 function tabTitle(p){
  if(!editing)return title(p)
  const name=title(p),matches=panels(tree).filter(q=>title(q)===name)
  return matches.length>1?name+' ('+(matches.indexOf(p)+1)+')':name
 }
 const host=adapter.host
 const frame=host.host??host
 let tree=null,presets=[],editing=false,selected,source,container,stage,park,tools,dialog
 let unsaved=false,suspended=true
 let grid=null,gridFactory,selectionName,duplicate,openPanelMenu
 let pages, fixed=false
 const session=layoutEdit(sdk,()=>({tree,fixed,selected,presets,pages:pages?.snapshot()}),prev=>{
  ;({tree,fixed,selected,presets}=prev)
  pages?.rollback(prev.pages)
  render();sdk.draftChanged()
 })
 const {history,removed,snapshot}=session
 const autosave=layoutSave({sdk,ui,editing:()=>editing,capture:snapshot,saveStatus,notice:links.notice})
 const {persist,changed}=autosave
 const widgets=layoutPanels({sdk,links,specs,title,clipsVisible,changed,checkClips,
  state:()=>({tree,pages,source,fixed,editing,matrix:adapter.matrix??grid?.matrix,place:adapter.place??grid?.place})
 })
 const {panelBody,mount,dispose}=widgets
 const align=()=>alignFixed(stage,tree,adapter.fixedBounds())
 const observer=new ResizeObserver(()=>{if(fixed&&container)align()})
 function restore(){
  suspend()
  grid?.dispose();grid=null
  const saved=sdk.state.graph.layouts?.[ui]
  pages=null
  presets=[];tree=null;editing=false;fixed=false;autosave.reset()
  try{
   const load=node=>{
    // Saved instances survive an absent extension. Never load code from the saved ID.
    const valid=normalize(node,specs,id=>{
     const spec={id,title:id+'（アドオン未登録）',multiple:true,blocked:true,missing:true}
     specs.set(id,spec)
     return spec
    })
    if(!adapter.upgrade||saved?.version===2)return valid
    try{return normalize(adapter.upgrade(valid),specs)}catch{return valid}
   }
   if(saved?.tree)tree=load(saved.tree)
   else if(adapter.initial)tree=normalize(adapter.initial(),specs)
   for(const p of saved?.presets??[])presets.push({name:String(p.name).slice(0,36),tree:load(p.tree)})
   if(sdk.state.graph.channels&&adapter.initial&&tree){
    // Warm only registered, enabled modules of saved pages. Their DOM and subscriptions
    // are created on demand, so hidden pages request no preview frames.
    if(saved?.pages?.length>1){
     const idle=requestIdleCallback(()=>{
      const wanted=new Set()
      for(const page of saved.pages){
       if(!page.tree)continue
       try{for(const p of panels(normalize(page.tree,specs)))wanted.add(p.addon)}catch{continue}
      }
      for(const id of wanted){
       const spec=specs.get(id)
       if(!spec.native&&!spec.blocked)import(entry(spec)).catch(()=>{})
      }
     })
     sdk.signal.addEventListener('abort',()=>cancelIdleCallback(idle),{once:true})
    }
    pages=pageBar({sdk,links,adapter,load,read:()=>tree,editing:()=>editing,presets:()=>presets,edit,presetMenu,
     show(next){tree=next;selected=null;render();sdk.draftChanged()},
     record:()=>{if(editing)sdk.draft.recordLayout(history)},
     closeWindows(id){
      widgets.discard(i=>i.page===id)
     },
     save:autosave.save})
   }
  }catch(e){links.notice('レイアウトの読み込み　'+e.message)}
  if(sdk.active())refresh()
 }
 function saveStatus(failed){
  unsaved=failed
  open.textContent=failed?'配置未保存・再試行':sdk.state.graph.channels?'ページ編集':'レイアウト'
  if(editing&&tools?.querySelector('.dk-primary'))tools.querySelector('.dk-primary').textContent=failed?'未保存・再試行':'保存・ロック'
 }
 const current=()=>panels(tree).find(p=>p.id===selected)
 function record(mutate){
  if(!editing)return
  session.record(mutate,pages?.name)
  fixed=false
 }
 function apply(next,id,mutate){
  try{
   let valid
   if(mutate)record(g=>{mutate(g);valid=normalize(next,specs)})
   else{valid=normalize(next,specs);record()}
   tree=valid;selected=id
   render();sdk.draftChanged()
  }catch(e){links.notice(e.message)}
 }
 function focus(id){
  selected=id
  if(!editing)return
  for(const el of stage.querySelectorAll('.dk-group'))el.classList.toggle('dk-selected',el.dataset.active===id)
  stage.querySelector('.dk-tabs>button[aria-current=true]')?.removeAttribute('aria-current')
  const tab=stage.querySelector('.dk-selected>.dk-tabs>button[aria-pressed=true]')
  tab.setAttribute('aria-current','true')
  if(!pages){
   selectionName.title=selectionName.textContent=tab.textContent
   duplicate.disabled=!specs.get(current().addon).multiple
  }
  const strip=tab.parentElement
  if(strip.children.length>1){
   const r=tab.getBoundingClientRect(),bounds=strip.getBoundingClientRect()
   if(r.left<bounds.left||r.right>bounds.right)strip.scrollLeft+=r.left-bounds.left
  }
 }
 function suspend(keepWindows=false){
  suspended=true
  widgets.prepare(null)
  dispose(keepWindows)
  if(!container)return
  observer.disconnect()
  source?.release();source=null
  tools.remove()
  container.remove();container=null
  frame.classList.remove('dk-host')
 }
 function refresh(){
  suspended=false
  if(tree&&!container)render()
  else {grid?.refresh();for(const inst of widgets.instances)inst.hooks?.refresh?.()}
 }
 function clipsVisible(){
  if(suspended||editing)return false
  if(!tree)return !!adapter.clipsVisible?.()
  return widgets.instances.some(i=>i.spec.clips&&i.ready&&i.node.isConnected&&i.node.clientWidth&&i.node.clientHeight&&!i.node.ownerDocument.hidden)
 }
 function edit(){
  if(editing)return
  sdk.session?.resetTools()
  session.begin(autosave.dirty,pages?.name)
  fixed=!tree&&!!adapter.fixedBounds
  tree??=adapter.defaults()
  editing=true;render();sdk.draftChanged()
 }
 function draftPages(){return editing?session.names()||adapter.name:''}
 function allPanels(){
  const data=snapshot()
  if(!data.pages)return data.tree?panels(data.tree).map(p=>({p,name:adapter.name})):[]
  return data.pages.flatMap(page=>panels(page.tree??data.tree).map(p=>({p,name:page.name})))
 }
 function references(id,monitors=false){
  return allPanels().filter(({p})=>!monitors&&p.settings.module===id||p.settings.target==='video:'+id+'.out').map(({p,name})=>name+' / '+(p.title||specs.get(p.addon)?.title||p.addon))
 }
 function checkReferences(next,removedFx){
  for(const {p,name} of allPanels()){
   const {module,target}=p.settings
   if(p.addon==='dock.module'&&removedFx?.has(module))continue
   const key=deckKey(p.addon),deck=key&&p.settings[key]
   if(editing&&deck&&/^[a-z]+$/.test(deck)&&!['left','right','air','layer','follow','program','output'].includes(deck)&&!next.decks.includes(deck))
    throw Error(name+' の「'+(p.title||p.addon)+'」が参照するデッキ '+deck.toUpperCase()+' がありません')
   const id=module??(target?.startsWith?.('video:node:')?target.slice(6,-4):null)
   if(id&&!moduleAt(next,id)&&(moduleAt(sdk.state.graph,id)||editing))
    throw Error(name+' の「'+(p.title||p.addon)+'」に接続先がありません。パネルを外してください')
  }
 }
 function finish(save){
  sdk.finishEditing(save).catch(e=>{saveStatus(true);links.notice('構成を保存できません　'+e.message)})
 }
 function complete(save){
  const original=session.finish()
  if(fixed)tree=null
  fixed=false
  if(!save){
   tree=original.tree;presets=original.presets
   pages?.rollback(original.pages)
  }
  autosave.reset(!save&&original.dirty)
  editing=false;saveStatus(false)
  if(!tree){grid?.dispose();grid=null;suspend();suspended=false;adapter.restored?.(links)}else render()
  if(autosave.dirty)changed()
 }
 function dock(){
  observer.disconnect()
  container.classList.remove('dk-fixed')
  stage.removeAttribute('style')
  frame.classList.add('dk-host')
  source=adapter.capture()
 }
 function resize(){
  record()
  if(source)return
  // Keep the captured divider alive while switching to the resizable grid.
  dock()
  for(const body of stage.querySelectorAll('.dk-body')){
   const id=body.dataset.addon
   if(source.nodes[id])body.append(source.nodes[id])
   else if(!specs.get(id).native&&!specs.get(id).blocked)mount(panels(tree).find(p=>p.id===body.dataset.panelId),specs.get(id),body)
  }
 }
 function render(){
  if(!tree||suspended)return
  if(fixed&&source){suspend();suspended=false}
  dispose(!!pages||!editing)
  widgets.prepare(editing?tree:null)
  if(!container){
   container=make('div','dk-shell')
   tools=make('div',pages?'pageEditActions push':'dk-tools dk-legacy-tools')
   stage=make('div','dk-stage')
   park=make('div','dk-park')
   dialog=make('dialog','dk-dialog')
   container.append(stage,park,dialog)
   host.append(container)
  }
  if(!adapter.matrix){
   const provide=panels(tree).map(p=>specs.get(p.addon).grid).find(Boolean)
   if(grid&&(!provide||provide!==gridFactory||String(grid.matrix.inputs)!==String(sdk.state.graph.inputs)||
    grid.stale?.())){
    grid.dispose();grid=null
   }
   if(provide){
    if(grid)grid.refresh()
    else {grid=provide(sdk,links);gridFactory=provide}
   }
  }
  if(!fixed&&!source)dock()
  if(source)for(const el of Object.values(source.nodes)){
   if(!el)continue
   if(adapter.detachUnused)el.remove()
   else park.append(el)
  }
  container.classList.toggle('dk-fixed',fixed)
  container.classList.toggle('dk-editing',editing)
  const groups=leaves(tree)
  if(!groups.some(g=>g.active===selected))selected=groups[0].active
  if(!editing)tools.remove()
  stage.replaceChildren(buildGrid(tree,stage,{
   editing,resize,tabTitle,panelBody,previewButton,focus,record,changed,checkClips,apply,
   openMenu:(e,group)=>openPanelMenu(e,group)
  }))
  if(!fixed&&panels(tree).some(p=>specs.get(p.addon).native))adapter.restored?.(links)
  if(fixed){align();observer.observe(frame);observer.observe(document.body)}
  if(editing){
   toolbar()
   if(pages)document.querySelector('#pageBar').append(tools)
   else container.prepend(tools)
   focus(selected)
  }
 }
 function checkClips(){
  const clips=adapter.matrix??grid?.matrix
  if(clips?.armed&&!clipsVisible())clips.arm(null)
 }
 function previewButton(panel,body){
  const spec=specs.get(panel.addon)
  if(spec.missing||spec.blocked)return
  if(panel.addon==='dock.module'){
   const g=sdk.draft.graph(),id=panel.settings.module,n=moduleAt(g,id)
   if(!n||!moduleOrigin(g,id)&&!n.settings?.deck)return
  }else if(!['dock.preview','dock.program','dock.overview','mx.sources','mx.output','std.left','std.right','std.program'].includes(panel.addon))return
  const toggle=button('','プレビュー表示　'+tabTitle(panel),()=>{
   focus(panel.id)
   const wasFixed=fixed
   record()
   if(panel.preview===false)delete panel.preview
   else panel.preview=false
   if(wasFixed)render()
   else{
    body.toggleAttribute('data-preview-off',panel.preview===false)
    body.querySelector('.dk-widget')?.toggleAttribute('data-preview-off',panel.preview===false)
    update()
   }
   sdk.draftChanged()
  })
  toggle.className='dk-preview-toggle'
  const label=make('span','','プレビュー')
  function update(){
   const on=panel.preview!==false
   toggle.replaceChildren(label,on?'ON':'OFF')
   toggle.setAttribute('aria-pressed',String(on))
   toggle.title=tabTitle(panel)+' のプレビューを'+(on?'非表示にする':'表示する')
  }
  update()
  return toggle
 }
 function toolbar(){
  const side=make('select')
  side.setAttribute('aria-label','追加位置')
  const available=()=>panelChoices(sdk,specs,panels(tree),removed,allPanels)
  for(const [id,label] of Object.entries({left:'左',right:'右',top:'上',bottom:'下',tab:'タブ'}))side.add(new Option(label,id))
  side.value='right'
  const insertPanel=(q,fn)=>apply(current().addon==='dock.empty'?leaf(q):insert(tree,q,selected,side.value),q.id,fn)
  const actions=panelActions({sdk,current,dialog,links,insert:insertPanel,treePanels:()=>panels(tree),
   automationRefs:id=>allPanels().filter(({p})=>p.addon==='dock.automation'&&(p.settings.instance??p.id)===id).map(row=>row.name),
   drop:(fn,key)=>{
    apply(remove(tree,selected)??leaf(item('dock.empty')),undefined,fn)
    if(key){removed.add(key);toolbar();focus(selected)}
   }})
  const rename=()=>form('パネル名',title(current()),false,value=>{
   record();current().title=value.slice(0,36);render()
  })
  openPanelMenu=(e,group)=>{
   const panel=current(),empty=panel.addon==='dock.empty'
   const items=panelMenuItems(available(),sdk,actions,insertPanel)
   if(!empty){
    const multiple=specs.get(panel.addon).multiple
    if(multiple)items.push({label:'複製',group:true,run:actions.duplicate})
    items.push({label:'名前を変更',group:!multiple,run:rename},
     {label:'パネルを外す',danger:true,group:true,run:actions.remove})
   }
   contextMenu(e,tabTitle(panel),items,()=>group.isConnected&&selected===panel.id,{
    ready:()=>editing&&!suspended&&!sdk.signal.aborted,positions:empty?null:side
   })
  }
  const back=button('戻す','直前の配置を元に戻す',()=>{
   if(!sdk.draft.canUndo)return
   if(!sdk.draft.canUndoLayout)return links.notice('直前の操作は映像ノードエディターで戻せます')
   sdk.draft.undo()
  })
  const saveLabel=sdk.draft.processing?'保存・ロック（本番にも反映）':'保存・ロック'
  const ok=button(unsaved?'未保存・再試行':saveLabel,'保存して演奏に戻る',()=>finish(true))
  ok.title=draftPages()+(sdk.draft.processing?' ／ 全ページの映像処理・PROGRAM':'')
  ok.className='dk-primary'
  const cancel=button('取消','編集前の配置に戻す',()=>finish(false))
  if(pages){
   tools.replaceChildren(back,cancel,ok)
   return
  }
  const add=make('select')
  add.setAttribute('aria-label','追加するパネル')
  add.append(new Option('追加するパネル…',''))
  fillPanelMenu(add,available())
  duplicate=button('複製','選択パネルを複製',actions.duplicate)
  const selection=make('span','dk-selection','選択中')
  selection.setAttribute('role','status')
  selectionName=make('b')
  selection.append(selectionName)
  const del=button('外す','パネルを外す',actions.remove)
  del.disabled=current()?.addon==='dock.empty'
  tools.replaceChildren(make('strong','','配置編集'),selection,add,side,
   button('＋ 追加','選択位置に追加',()=>add.value?actions.add(add.value):add.focus()),duplicate,del,
   button('名前','選択パネルを改名',rename),back,button('プリセット','プリセットと共有',presetMenu),
   cancel,ok)
 }
 function form(label,value,long,accept){
  dialog.replaceChildren(make('h3','',label))
  const field=make(long?'textarea':'input')
  field.setAttribute('aria-label',label);field.value=value
  if(!long)field.maxLength=36
  const error=make('p','dk-error')
  const submit=button(accept?'決定':'閉じる','決定',()=>{
   try{
    if(accept)accept(field.value.trim())
    dialog.close()
   }catch(e){error.textContent=e.message}
  })
  dialog.append(field,error,button('取消','取消',()=>dialog.close()),submit)
  if(!dialog.open)dialog.showModal()
  field.select()
 }
 function presetMenu(){
  dialog.replaceChildren(make('h3','','レイアウトプリセット'))
  const restoreButton=button(adapter.initial?'初期配置に戻す':'元の固定レイアウトに戻す',adapter.initial?'初期配置に戻す':'固定レイアウトを使用',()=>{
   dialog.close();if(adapter.initial)apply(adapter.initial());else{tree=null;finish(true)}
  })
  const builtins=adapter.pagePresets??[
   ['default',adapter.name,adapter.defaults],
   ...Object.entries(adapter.presets??{}).map(([name,build])=>[name,name,build])
  ]
  for(const [id,name,build] of builtins){
   const b=button(name,!adapter.pagePresets&&id==='default'?'標準配置':name,()=>{dialog.close();apply(build())})
   b.dataset.preset=id
   dialog.append(b)
  }
  dialog.append(
   button('名前を付けて保存','配置をプリセットに追加',()=>form('プリセット名','',false,name=>{
    if(!name||builtins.some(([,label])=>label===name)||presets.some(p=>p.name===name))throw Error('別の名前を入力してください')
    if(presets.length>=24)throw Error('プリセットは24件までです')
    sdk.draft.recordLayout(history);presets.push({name,tree:structuredClone(tree)})
    links.notice('保存・ロックでプリセットを確定します')
   })))
  if(presets.length)dialog.append(make('hr'),make('h4','','保存した配置'))
  for(const p of presets){
   const row=make('div','dk-preset')
   row.append(button(p.name,p.name,()=>{dialog.close();apply(p.tree)}),
    button('削除','プリセットを削除',()=>{sdk.draft.recordLayout(history);presets.splice(presets.indexOf(p),1);presetMenu()}))
   dialog.append(row)
  }
  dialog.append(make('hr'),button('JSON 書き出し','配置をコピー',()=>form('配置をコピー（検索語・プレイリストIDを含む）',JSON.stringify({version:1,ui,tree}),true)),
   button('JSON 読み込み','配置を貼り付け',()=>form('配置を貼り付け','',true,value=>{
    if(value.length>200000)throw Error('データが大きすぎます')
    const decoded=JSON.parse(value)
    if(decoded.version!==1||!adapter.initial&&decoded.ui!==ui)throw Error('同じパフォーマンス画面の配置を指定してください')
    apply(normalize(decoded.tree,new Map([...specs].filter(([,s])=>!s.missing))))
   })),make('hr'),restoreButton)
  if(!dialog.open)dialog.showModal()
 }
 saveStatus(false)
 open.addEventListener('click',edit,{signal:sdk.signal})
 sdk.signal.addEventListener('abort',()=>{grid?.dispose();suspend()})
 sdk.library.onExternal(()=>{grid?.refresh();for(const inst of widgets.instances)inst.hooks?.refresh?.()})
 sdk.library.onAvailability(()=>{grid?.refresh();for(const inst of widgets.instances)inst.hooks?.refresh?.()})
 restore()
 function focusedPanel(){
  return widgets.instances.find(i=>i.popup?.document?.hasFocus())?.popup.document
 }
 function search(){
  const browsers=widgets.instances.filter(i=>i.spec.id==='dock.browser'&&i.node.clientWidth&&i.node.isConnected)
  const target=browsers.find(i=>i.node.ownerDocument.hasFocus())??browsers.find(i=>!i.popup)??browsers[0]
  return target?.node.shadowRoot.querySelector('input[type=search]')
 }
 function reloadPackages(){
  for(const [id,spec] of specs)if(spec.packageId)
   specs.set(id,{id,title:spec.title+'（未登録）',multiple:true,blocked:true,missing:true})
  readDocks()
  widgets.discard(inst=>inst.spec.packageId&&inst.spec.url!==specs.get(inst.spec.id)?.url)
  if(tree&&!suspended)render()
 }
 return {reloadPackages,refresh,suspend,restore,finish,complete,snapshot,draftPages,references,checkReferences,
  specs,
  stageTree(next){
   const valid=normalize(next,specs)
   edit();record();tree=valid;render();sdk.draftChanged()
  },
  redraw:render,clipsVisible,focusedPanel,search,
  get pages(){return !!pages},
  get matrix(){return adapter.matrix??grid?.matrix},
  get editing(){return editing},
  async flush(){await grid?.flush();await persist()},
  releaseRemoved(){for(const key of removed)sdk.modules.drop(key)},
  captureDraft:session.captureDraft,
  resumeDraft(draft){
   edit()
   session.resumeDraft(draft)
   saveStatus(true)
  },
  requests(detachedOnly=false){
   const views={}
   for(const {canvas,target} of widgets.instances.flatMap(x=>detachedOnly&&!x.popup?[]:x.previews)){
    const id=target()
    if(id&&canvas.clientWidth&&(!views[id]||canvas.clientWidth>views[id].clientWidth))views[id]=canvas
   }
   return views
  },
  targets(id){return widgets.instances.flatMap(x=>x.previews).filter(x=>x.canvas.clientWidth&&x.target()===id).map(x=>x.canvas)}
 }
}
