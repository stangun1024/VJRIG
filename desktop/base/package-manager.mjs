import {applyPackages,checkedPackages,catalog,reportPackage,loadAddon} from '../addons/catalog.mjs'
import {patchDialog} from './patch-dialog.mjs'

export function packageManager(sdk,layout,notice,catalogChanged){
 let refreshDialog,updates=Promise.resolve()
 function reload(){
  const run=async()=>{
   await sdk.flush()
   const items=checkedPackages(await host.packages('catalog'))
   // Syntax/import failures in a development build should not tear down a
   // previously mounted dock. Its old module is still in the renderer cache.
   const failed=new Set()
   for(const spec of items){
    if(spec.kind!=='dock'||catalog.some(m=>m.url===spec.url))continue
    try{await loadAddon(spec)}
    catch(e){failed.add(spec.packageId);reportPackage(spec,e);notice(spec.title+'　'+e.message)}
   }
   const next=[...items.filter(s=>!failed.has(s.packageId)),...catalog.filter(s=>failed.has(s.packageId))]
   const signature=list=>list.filter(s=>s.packageId).map(s=>s.id+'@'+s.url).sort().join(',')
   if(signature(next)!==signature(catalog)){
    await applyPackages(next)
    layout()?.reloadPackages()
    catalogChanged()
   }
   return !failed.size
  }
  updates=updates.then(run,run)
  return updates
 }
 host.onPackages(async({message,refresh})=>{
  try{
   if(refresh&&!await reload())return
   notice(message)
  }catch(e){notice(e.message)}
  finally{refreshDialog?.()}
 })
 return async function open(){
  if(document.querySelector('#packages'))return
  const ui=patchDialog('アドオン管理','packages')
  const {dialog,fields,status,list,button}=ui
  ui.form.onsubmit=e=>e.preventDefault()
  const make=(parent,tag,text,style)=>{
   const el=document.createElement(tag)
   if(style)el.className=style
   if(text)el.textContent=text
   parent.append(el)
   return el
  }
  const tools=make(fields,'div','','line wide')
  const tabs=make(fields,'div','','line wide packageTabs')
  const restart=make(fields,'div','','wide packageWarning')
  const body=make(fields,'div','','wide')
  let tab='installed',data,busy=false,filter='',url=''
  dialog.addEventListener('close',()=>{refreshDialog=null},{once:true})
  function show(text,error=false){
   status.textContent=text
   status.classList.toggle('packageError',error)
  }
  async function run(action,value){
   if(busy)return
   busy=true
   fields.inert=list.inert=true
   show(action==='check'?'カタログを取得中…':'確認中…')
   try{
    const result=await host.packages(action,value)
    if(!result){show('キャンセルしました');return}
    const fresh=!data
    data=result
    if(fresh)url=data.feedURL
    if(['zip','dev','inbox','remote'].includes(action)){tab='installed';filter=''}
    if(data.changed){
     const ok=await reload()
     data=await host.packages('list')
     if(!ok)result.message='読み込めないパネルがあります。エラーを確認してください。'
    }
    draw()
    show(result.message||data.loadError||'',!!data.loadError)
   }catch(e){show(e.message.replace(/^Error invoking remote method .*?Error: /,''),true)}
   finally{busy=false;fields.inert=list.inert=false}
  }
  refreshDialog=()=>run('list')
  button('ZIPをインストール',()=>run('zip'),tools).classList.add('primary')
  button('開発フォルダを登録',()=>run('dev'),tools)
  button('再検出',()=>run('scan'),tools).classList.add('push')
  const row=(title,detail,badge,error)=>{
   const el=make(list,'div','','packageRow')
   const info=make(el,'div','','packageInfo')
   const heading=make(info,'div','','line')
   make(heading,'strong',title)
   if(badge)make(heading,'small',badge,'packageTag')
   make(info,'small',detail)
   if(error)make(info,'p',error,'packageError')
   return make(el,'div','','line packageActions')
  }
  function draw(){
   tabs.replaceChildren();body.replaceChildren();list.replaceChildren()
   const waiting=[...data.items.filter(p=>p.pending).map(p=>p.title),...data.pending]
   restart.hidden=!waiting.length
   restart.textContent='再起動後に反映　'+waiting.join('、')+'。送出終了後にアプリを終了して開き直してください。'
   const errors=[...data.broken,...data.items.filter(p=>p.error)]
   const updates=data.remote.filter(r=>r.status==='update').length
   for(const [id,title] of [['installed','導入済み '+data.items.length],['folder','フォルダ '+data.candidates.length],
    ['online','オンライン'+(updates?' ↑'+updates:'')],['builtins','標準・手動登録'],['errors','エラー '+errors.length]]){
    const b=button(title,()=>{tab=id;filter='';draw()},tabs)
    b.classList.toggle('on',tab===id)
    b.setAttribute('aria-pressed',String(tab===id))
   }
   const hint=text=>make(body,'p',text)
   const match=p=>[p.title,p.id,p.kind].join(' ').toLowerCase().includes(filter.toLowerCase())
   if(tab==='online'){
    hint('配布元のHTTPSカタログを指定してください。更新は選んだパッケージだけに適用します。')
    const line=make(body,'div','','line')
    const input=make(line,'input')
    input.type='url';input.placeholder='https://…/catalog.json';input.value=url
    input.setAttribute('aria-label','配布カタログURL')
    input.oninput=()=>{url=input.value.trim()}
    button('更新を確認',()=>run('check',url),line)
    for(const r of data.remote){
     const actions=row(r.title+'　'+r.version,r.id+'　'+r.url,r.status==='update'?'更新あり':r.status==='current'?'導入済み':'')
     if(r.status!=='current')button(r.status==='update'?'更新':'インストール',()=>run('remote',r.id),actions)
    }
   }else if(tab==='folder'){
    hint('addon.json のあるフォルダをここに置き、「再検出」で確認します。検出しただけでは実行されません。')
    const line=make(body,'div','','line')
    make(line,'small',data.inbox)
    button('フォルダを開く',()=>run('open'),line)
    for(const p of data.candidates){
     const actions=row(p.title+'　'+p.version,p.name+'　·　'+p.id)
     button('インストール',()=>run('inbox',p.name),actions)
    }
   }else if(tab==='errors'){
    hint('不具合のある定義や読み込み先を確認し、修正後に再検出または再読み込みしてください。')
    for(const p of errors)row(p.title||p.name,p.id||data.inbox,'',p.error)
   }else{
    const built=tab==='builtins'
    hint(built?'標準機能と local.mjs の登録分です。ワークスペースごとの設定は「アドオン」画面で変更します。':
     'パッケージは全ワークスペースで共有します。パネルの配置は演奏画面の「ページ編集」から行えます。')
    const rows=built?catalog.filter(m=>!m.packageId&&!m.unavailable):data.items
    if(rows.length){
     const search=make(body,'input')
     search.placeholder='名前・IDで検索';search.value=filter
     search.setAttribute('aria-label','アドオンを検索')
     search.oninput=()=>{filter=search.value;renderList()}
    }
    function renderList(){
     list.replaceChildren()
     for(const p of rows.filter(match)){
      if(built){row(p.title,p.id,p.kind);continue}
      const deps=Object.entries(p.dependencies??{}).map(([id,v])=>id+' '+v)
      const detail=[p.id,p.replaces?.length?'標準版の差し替え '+p.replaces.join('、'):'',...p.kinds,p.dev,...deps].filter(Boolean).join('　·　')
      const actions=row(p.title+'　'+p.version,detail,p.pending?'再起動待ち':p.error?'要確認':p.enabled?'有効':'無効',p.error)
      if(p.dev&&p.live)button(p.watch?'自動反映を停止':'自動反映',()=>run('watch',p.id),actions)
      if(p.dev||p.error)button('再読み込み',()=>run('reload',p.id),actions)
      button(p.enabled?'無効にする':'有効にする',()=>run('toggle',p.id),actions)
      button('ZIP書き出し',()=>run('export',p.id),actions)
      button(p.dev?'登録解除':'アンインストール',()=>run('remove',p.id),actions)
     }
    }
    renderList()
   }
   if(!list.children.length)make(list,'p',filter?'検索結果はありません。':tab==='installed'?'導入済みの追加パッケージはありません。ZIPまたは開発フォルダを選んでください。':tab==='errors'?'エラーはありません。':tab==='folder'?'未登録のフォルダはありません。':'')
  }
  await run('scan')
 }
}
