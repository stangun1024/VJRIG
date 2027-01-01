import {checkRequest} from '../assistant-tools.mjs'
import {libraryView,editAssets,layoutView,arrange,routingView,route} from './assistant-edits.mjs'
import {validate} from './graph.mjs'
import {patchDialog} from './patch-dialog.mjs'

const reads={vj_edit_assets:'vj_library',vj_set_plugin:'vj_plugins',vj_arrange:'vj_layout',vj_route:'vj_routing'}
const stale='対象が変更されました。最新の状態を取得して提案し直してください'
export function assistantController(sdk,chrome,layout,workspace){
 const {links}=chrome,button=document.querySelector('#codexReview')
 const snapshots=new Map()
 let pending,last={status:'none'},enabled=false,direct=false,generation=0
 const previous=sessionStorage.getItem('vjAssistantReload')
 if(previous){
  sessionStorage.removeItem('vjAssistantReload')
  last=JSON.parse(previous)
 }
 function setMode(value){
  enabled=value.enabled
  // Never promote a request prepared under the previous permission.
  if(direct!==value.direct)snapshots.clear()
  direct=value.direct
  button.hidden=!enabled
  if(!enabled){
   generation++;snapshots.clear();pending=null;last={status:'none'}
   document.querySelector('#assistantReview')?.close()
  }
  draw()
 }
 function draw(){
  const review=pending&&!pending.direct
  button.textContent=direct?(review?'AI 直接操作 · 提案':'AI 直接操作'):review?'Codex 提案':'Codex'
  button.classList.toggle('on',!!review)
  button.classList.toggle('direct',direct)
  button.title=review?'提案を確認':direct?'AI の直接操作を解除・連携を設定':'Codex 連携の設定'
 }
 async function read(name,args){
  const g=sdk.state.graph
  switch(name){
   case 'vj_library':return libraryView(links.assets(),args)
   case 'vj_plugins':{
    const {items}=await host.packages('list')
    return {workspace:sdk.catalog.map(({id,title,kind,optional,requires,packageId})=>({
     id,title,kind,optional,requires,packageId,enabled:!g.disabled.includes(id)
    })),packages:items.map(({id,title,version,enabled,live,pending,digest})=>({id,title,version,enabled,live,pending,digest}))}
   }
   case 'vj_layout':return layoutView(layout()?.snapshot(),layout()?.specs,g.decks)
   case 'vj_routing':return routingView(g,sdk.catalog)
  }
 }
 function version(name,data){
  const {ui,disabled,video,layers,inputs}=sdk.state.graph
  return JSON.stringify([workspace(),ui,data,name==='vj_routing'&&[disabled,video,layers,inputs],name==='vj_layout'&&layout()?.snapshot().tree])
 }
 function ready(){
  if(!enabled||sdk.editing()||!sdk.inputReady()||document.querySelector('dialog[open]'))throw Error('編集中の内容を保存または破棄し、ダイアログを閉じてください')
 }
 async function checked(snapshot){
  const {name,args,key,session}=snapshot
  const data=await read(name,args)
  if(session!==generation||key!==version(name,data))throw Error(stale)
  return data
 }
 function build(name,args,data){
  const {id,enabled,scope,edits}=args,g=sdk.state.graph
  if(name==='vj_edit_assets'){
   const {lines,changes}=editAssets(data,edits,links.parseTags)
   return {title:'共有ライブラリ',lines,apply:()=>links.updateAssets(changes)}
  }
  if(name==='vj_set_plugin'){
   const global=scope==='package',item=(global?data.packages:data.workspace).find(m=>m.id===id)
   if(!item||!global&&!item.optional||item.enabled===enabled)throw Error('変更可能な機能と現在と異なる有効状態を指定してください')
   const lines=[item.title+'（'+id+'）を'+(enabled?'有効化':'無効化')]
   if(global){
    lines.push('全ワークスペース共通 · v'+item.version+(item.live?'':' · 再起動後に反映'))
    if(enabled)lines.push('追加コードがアプリと同じ権限で動きます。信頼できる提供元か確認してください。')
    return {title:'追加パッケージ',lines,async apply(){
     const result=await host.packages('setEnabled',{id,enabled,digest:item.digest})
     return {restartPending:result.items.find(m=>m.id===id)?.pending}
    }}
   }
   const disabled=enabled?g.disabled.filter(x=>x!==id):[...g.disabled,id]
   validate({...g,disabled},sdk.catalog)
   const reload=item.kind==='panel'
   if(reload)lines.push('操作画面を再読み込みします。MIDI 機器は再接続が必要です。')
   return {title:'ワークスペースの機能',lines,reload,apply:()=>sdk.configure({...sdk.state.graph,disabled})}
  }
  if(name==='vj_arrange'){
   const target=layout()
   const {tree,lines}=arrange(target.snapshot(),target.specs,edits,g.decks)
   return {title:'配置 · '+(data.pages?.find(p=>p.id===data.page)?.name??g.ui),lines,apply:()=>{
    if(target!==layout())throw Error(stale)
    target.stageTree(tree)
    return sdk.finishEditing(true)
   }}
  }
  const {lines}=route(g,sdk.catalog,edits)
  return {title:'映像配線 · 本番出力に反映',lines,apply:()=>{
   const {next}=route(sdk.state.graph,sdk.catalog,edits)
   sdk.draft.edit(d=>{d.channels=next.channels;d.video=next.video;d.layers=next.layers})
   return sdk.finishEditing(true)
  }}
 }
 async function handle({name,args}){
  checkRequest(name,args)
  if(!enabled)throw Error('連携は停止中です')
  if(name==='vj_review')return {...last,direct}
  const session=generation
  if(!reads[name]){
   const data=await read(name,args),snapshot=crypto.randomUUID()
   if(session!==generation)throw Error(stale)
   if(snapshots.size>=16)snapshots.delete(snapshots.keys().next().value)
   snapshots.set(snapshot,{name,args,key:version(name,data),session})
   return {snapshot,direct,...data}
  }
  const snapshot=snapshots.get(args.snapshot)
  if(snapshot?.name!==reads[name])throw Error(stale)
  const data=await checked(snapshot)
  if(snapshots.get(args.snapshot)!==snapshot)throw Error(stale)
  if(pending)throw Error(last.status==='applying'?'変更を適用中です':'確認待ちの提案があります')
  ready()
  const proposal=build(name,args,data)
  pending={...proposal,snapshot,direct}
  last={status:'pending',id:crypto.randomUUID(),title:proposal.title,lines:proposal.lines}
  if(direct)return apply(pending)
  draw();links.notice('画面下部の「Codex 提案」で変更を確認できます')
  return last
 }
 function finish(status,detail={}){
  last={...last,status,...detail}
  pending=null;draw()
 }
 async function apply(plan){
  last.status='applying'
  try{
   await sdk.flush()
   await checked(plan.snapshot)
   if(plan!==pending||sdk.editing())throw Error(stale)
   if(plan.direct){
    if(!direct)throw Error('直接操作の許可が解除されました')
    ready()
   }
   const result=await plan.apply()
   if(plan!==pending)throw Error(stale)
   finish('applied',result)
   links.notice(result?.restartPending?'保存しました。再起動後に反映されます':
    plan.direct?'AI が変更を保存しました　'+plan.title:'Codex の提案を保存しました')
   if(plan.reload){
    sessionStorage.setItem('vjAssistantReload',JSON.stringify(last))
    // Return the MCP result before replacing the controller.
    setTimeout(()=>location.reload(),0)
   }
   return last
  }catch(error){
   if(pending===plan)finish('failed',{message:error.message})
   throw error
  }
 }
 button.onclick=()=>{
  if(!pending){links.openConnection();return}
  if(last.status==='applying')return
  const plan=pending
  const ui=patchDialog('Codex 提案 · '+plan.title,'assistantReview')
  ui.dialog.oncancel=e=>{if(ui.dialog.inert)e.preventDefault()}
  ui.status.textContent='適用すると保存されます。閉じると提案を保留します。'
  for(const text of plan.lines)ui.row(text)
  ui.button('破棄',()=>{finish('discarded');ui.dialog.close()})
  ui.button('適用して保存',async()=>{
   ui.dialog.inert=true
   try{
    await apply(plan)
    ui.dialog.close()
   }catch(error){
    ui.dialog.querySelector('.actions').replaceChildren()
    ui.status.textContent=error.message
   }finally{ui.dialog.inert=false}
  }).className='primary'
 }
 host.onAssistant((id,request)=>{
  if(id===null){setMode(request);return}
  handle(request).then(result=>host.assistantReply(id,result),error=>host.assistantReply(id,null,error.message))
 })
 host.assistant().then(setMode).catch(e=>links.notice(e.message))
}
