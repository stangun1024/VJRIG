import {patchDialog,historyButtons} from './patch-dialog.mjs'
import {extensionIssues,recoverExtensions} from './graph.mjs'

export function midiActivity(mapping){
 const log=[],clock={IN:0,OUT:0}
 mapping.monitor((direction,id,bytes)=>{
  if(bytes[0]===248){clock[direction]++;return}
  if(bytes[0]===254)return
  const ports=direction==='IN'?mapping.access?.inputs:mapping.access?.outputs
  const port=ports?.get(id)
  const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(' ').toUpperCase()
  log.unshift(direction.padEnd(3)+'  '+hex.padEnd(8)+'  '+(port?.name||id))
  if(log.length>20)log.pop()
 })
 return {
  clear(){log.length=0;clock.IN=clock.OUT=0},
  read(){return ['Clock IN '+clock.IN+'  /  OUT '+clock.OUT,...log].join('\n')}
 }
}
export function diagnostics(sdk){
 const ui=patchDialog('診断　映像・操作・MIDI','runtimeDiagnostics')
 const {dialog,fields,status,button}=ui
 const reopen=()=>{dialog.close();diagnostics(sdk)}
 historyButtons(ui,sdk,reopen)
 function block(title){
  const section=document.createElement('section')
  const head=document.createElement('strong'),body=document.createElement('pre')
  head.textContent=title;section.className='wide'
  section.append(head,body);fields.append(section)
  return body
 }
 const frames=block('PROGRAM　描画と処理時間')
 const nodes=block('映像ノード　平均 / 最大（CPU側）')
 for(const n of sdk.state.graph.video?.nodes??[])button((n.name||n.id)+' ↗',()=>{dialog.close();sdk.openVideo('node:'+n.id)},nodes.parentElement)
 const connections=block('操作先　割り当て・変調・ホールド')
 const log=block('MIDI　最新20件（16進数）')
 button('履歴を消去',()=>sdk.midiActivity.clear(),log.parentElement)
 const graph=sdk.state.graph,issues=extensionIssues(graph,sdk.catalog)
 if(issues.length){
  status.textContent=issues.map(x=>x.message).join('　')
  const repair=button('不正な設定を退避',async()=>{
   if(!repair.dataset.confirm){
    repair.dataset.confirm='1'
    status.textContent='不正な項目をワークスペース内に退避し、該当機能を初期化します。映像配線の退避はレイヤーを外します。'
    repair.textContent='退避して初期化する'
    return
   }
   await sdk.flush()
   const current=sdk.state.graph
   if(JSON.stringify(issues)!==JSON.stringify(extensionIssues(current,sdk.catalog)))throw Error('設定が変更されました')
   await sdk.configure(recoverExtensions(current,issues))
   sdk.edits.clear()
   reopen()
  })
 }else status.textContent='設定検査 OK　·　欠落フレーム数は描画間隔からの推定です。'
 let last,busy=false
 const refresh=async()=>{
  if(busy||!dialog.open)return
  busy=true
  try{
   const d=await sdk.command('diagnostics')
   if(!dialog.open)return
   const fps=last&&d.now>last.now?((d.frames-last.frames)*1000/(d.now-last.now)).toFixed(1):'—'
   const rate=last&&d.now>last.now?((d.transfer.bytes-last.transfer.bytes)*1000/1048576/(d.now-last.now)).toFixed(2):'—'
   last=d
   frames.textContent=fps+' fps　·　累計欠落 '+d.missed+'　·　最大間隔 '+d.maxGap.toFixed(1)+' ms\n平均描画 '+(d.renderMs/Math.max(1,d.frames)).toFixed(2)+' ms　·　空き描画面 '+d.surfaces
   frames.textContent+='\nプレビュー画素 '+rate+' MiB/s　·　転送 '+d.transfer.sent+' 枚　·　再利用 '+d.transfer.reused+' 枚'
   const rows=d.nodes.map(n=>n.name+'　'+(n.error||(!n.frames?'未描画':n.width+'×'+n.height+'　'+(n.ms/n.frames).toFixed(2)+' / '+n.maxMs.toFixed(2)+' ms')))
   for(const id of d.missing)rows.push('未接続　'+id)
   nodes.textContent=rows.join('\n')||'追加ノードなし'
   const mappings=Array.isArray(graph.mappings)?graph.mappings.filter(m=>m?.path&&!m.disabled):[]
   const controls=sdk.controls.list(),lines=[]
   for(const c of controls){
    const active=sdk.controls.inspect(c.path)
    const count=mappings.filter(m=>m.path===c.path).length
    if(!active&&!count)continue
    const parts=[c.title]
    if(count)parts.push('MIDI ×'+count)
    if(active)parts.push('基本 '+active.base+' → 実効 '+active.value,'変調 '+active.modulations+' / ホールド '+active.holds)
    lines.push(parts.join('　'))
   }
   for(const m of mappings){
    if(!controls.some(c=>c.path===m.path))lines.push('未接続　'+m.path)
    for(const [id,ports] of [[m.input,sdk.mapping.access?.inputs],[m.output?.id,sdk.mapping.access?.outputs]]){
     if(id&&(!ports?.get(id)||ports.get(id).state==='disconnected'))lines.push('機器未接続　'+id)
    }
   }
   connections.textContent=[...new Set(lines)].join('\n')||'割り当てなし'
   log.textContent=sdk.midiActivity.read()
  }catch(e){status.textContent=e.message}
  finally{busy=false}
 }
 const timer=setInterval(refresh,500)
 dialog.addEventListener('close',()=>clearInterval(timer),{once:true})
 refresh()
}
