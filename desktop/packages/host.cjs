const {dialog,ipcMain,protocol,shell}=require('electron')
const {watch}=require('node:fs')
const fs=require('node:fs/promises')
const {createStore}=require('./store.cjs')
const {mime}=require('./archive.cjs')

module.exports=async function packages(dir,win,engine,first){
 const {catalog}=await import('../addons/catalog.mjs?standard')
 const {checkCatalog}=await import('../base/graph.mjs')
 const {vjDistribution,spectrumSha256}=require('../../package.json')
 const starter=first&&vjDistribution&&spectrumSha256&&{
  id:'vj.spectrum',file:require('node:path').resolve(__dirname,'../../Samples/video-spectrum.zip'),sha256:spectrumSha256
 }
 const store=await createStore(dir,catalog,checkCatalog,undefined,starter)
 if(store.starterError)dialog.showErrorBox('Video Spectrum を登録できません',
  store.starterError+'\n配布版を再展開し、アドオン管理から正規の Samples/video-spectrum.zip を導入してください。')
 const trace=require('../recovery.cjs').trace(dir)
 protocol.handle('vj-addon',req=>{
  try{
   const u=new URL(req.url),name=decodeURIComponent(u.pathname.slice(1))
   const bytes=store.resource(u.hostname,name)
   if(bytes&&req.method==='GET')return new Response(bytes,{headers:{
    'Content-Type':mime(name),'Access-Control-Allow-Origin':'*','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'"}})
  }catch{}
  return new Response(null,{status:404})
 })
 const watchers=new Map()
 let queue=Promise.resolve()
 function serial(fn){
  const result=queue.then(fn)
  queue=result.catch(()=>{})
  return result
 }
 function send(message,refresh=false){
  if(!win.isDestroyed())win.webContents.send('package-change',{message,refresh})
 }
 function watchFolders(){
  for(const stop of watchers.values())stop()
  watchers.clear()
  for(const p of store.list().items){
   if(!p.dev||!p.enabled||!p.watch||!p.live)continue
   let timer
   const error=e=>{store.report(p.id,e.message);send(p.title+'　'+e.message)}
   try{
    const watcher=watch(p.dev,{recursive:true},()=>{
     clearTimeout(timer)
     timer=setTimeout(()=>serial(async()=>{
      const current=store.list().items.find(x=>x.id===p.id)
      if(current?.dev!==p.dev||!current.watch||!current.enabled)return
      const changed=await store.modify(p.id,'reload')
      if(changed)send(p.title+' を再読み込みしました',true)
     }).catch(error),400)
    })
    watcher.on('error',error)
    watchers.set(p.id,()=>{clearTimeout(timer);watcher.close()})
   }catch(e){error(e)}
  }
 }
 watchFolders()
 win.once('closed',()=>{for(const stop of watchers.values())stop()})
 async function confirm(message,detail,label){
  const {response}=await dialog.showMessageBox(win,{type:'warning',message,detail,
   buttons:['キャンセル',label],defaultId:0,cancelId:0,noLink:true})
  return response===1
 }
 async function manage(action,value){
  let changed=false,message=''
  if(['zip','dev','inbox','remote'].includes(action)){
   if(action==='zip'||action==='dev'){
    const picked=await dialog.showOpenDialog(win,action==='dev'?
     {title:'開発フォルダを登録',properties:['openDirectory']}:
     {title:'アドオンのZIPを選択',properties:['openFile'],filters:[{name:'ZIP',extensions:['zip']}]})
    if(picked.canceled||!picked.filePaths.length)return
    value=picked.filePaths[0]
   }
   const item=await store.candidate(action,value)
   const origin=action==='remote'?store.list().remote.find(x=>x.id===value).url:value
   let accepted=false
   changed=await store.install(item,async(p,current)=>{
    const label=current?'更新':'導入'
    accepted=await confirm(p.title+' を'+label+'しますか？',[
     p.id+'　'+(current?current.version+' → ':'')+p.version,'種類　'+p.kinds.join(' / '),
     ...(p.replaces.length?['標準アドオンを差し替えます（再起動後）　'+p.replaces.join('、'),'無効化または削除後に再起動すると標準版に戻ります。']:[]),
     '提供元　'+origin,'パッケージ内容のSHA-256　'+p.digest,
     'このコードはアプリと同じ権限で素材や出力を操作できます。信頼できる提供元だけを許可してください。',
     ...(action==='dev'?['このフォルダの変更は再読み込み時にも実行されます。']:[])
    ].join('\n'),p.replaces.length?'標準版を差し替えて'+label:label)
    return accepted
   })
   if(!accepted)return
   message=item.title+' を登録しました'
   await store.scan()
  }else if(action==='setEnabled'){
   const item=store.list().items.find(x=>x.id===value.id)
   if(!item||item.digest!==value.digest||typeof value.enabled!=='boolean'||item.enabled===value.enabled)throw Error('パッケージの状態が変わりました')
   if(value.enabled&&item.replaces.length&&!await confirm('標準版の差し替えを有効にしますか？',item.title+'　'+item.replaces.join('、'),'有効にする'))return
   changed=await store.modify(item.id,'toggle')
   message=item.title+' の設定を反映しました'
   send(message,changed)
  }else if(['toggle','remove','reload','watch'].includes(action)){
   const item=store.list().items.find(x=>x.id===value)
   if(!item)throw Error('対象が見つかりません')
   if(action==='remove'&&!await confirm(item.title+' を解除しますか？',item.dev?
    '開発元のファイルは残ります。':'管理用ZIPを削除します。元のファイルとワークスペースの配置は残ります。','解除'))return
   if(action==='watch'&&(!item.dev||!item.live))throw Error('自動反映は開発用パネルのみ対応します')
   changed=await store.modify(value,action)
   if(action==='remove')await store.scan()
   message=item.title+' の設定を反映しました'
  }else if(action==='scan')await store.scan()
  else if(action==='open'){
   const error=await shell.openPath(store.list().inbox)
   if(error)throw Error(error)
  }else if(action==='export'){
   const {bytes,name,sha256}=await store.exportZip(value)
   const pick=await dialog.showSaveDialog(win,{title:'アドオンを書き出し',defaultPath:name,filters:[{name:'ZIP',extensions:['zip']}]})
   if(pick.canceled||!pick.filePath)return
   await fs.writeFile(pick.filePath,bytes)
   message='書き出しました　SHA-256　'+sha256
  }else if(action==='check'){
   await store.check(value)
   message='カタログを更新しました'
  }else if(action!=='list')throw Error('不明な操作です')
  if(!['list','scan','open','export','check'].includes(action))watchFolders()
  return {...store.list(),changed,message}
 }
 ipcMain.handle('packages',(event,action,value)=>{
  if(event.senderFrame!==event.sender.mainFrame||![win.webContents,engine.webContents].includes(event.sender))throw Error('invalid sender')
  if(action==='catalog')return store.catalog()
  if(action==='report'){trace(value.id,'error');store.report(value.id,value.message);return}
  if(action==='load'||action==='loaded'){trace(value,action);return}
  if(event.sender!==win.webContents)throw Error('invalid sender')
  return serial(()=>manage(action,value))
 })
}
