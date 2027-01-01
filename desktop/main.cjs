const {app,MessageChannelMain,BrowserWindow,Menu,dialog,ipcMain,protocol,screen,session,desktopCapturer}=require('electron')
const {pathToFileURL}=require('node:url')
const path=require('node:path'),fs=require('node:fs')
const Library=require('./library.cjs'),media=require('./media.cjs')
protocol.registerSchemesAsPrivileged([{scheme:'vj-addon',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}])
// PROGRAM must keep ticking even when Windows occludes all controller windows.
app.commandLine.appendSwitch('disable-background-timer-throttling')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
// Keep the original library and single-instance lock across the VJRIG rename.
const profile=process.env.VJ_DATA?path.resolve(process.env.VJ_DATA):path.join(app.getPath('appData'),'VJ System')
fs.mkdirSync(profile,{recursive:true})
app.setPath('userData',profile)
if(!app.requestSingleInstanceLock()){app.quit()}else{
 app.on('second-instance',(_,args)=>{
  win?.restore();win?.focus()
  if(args.includes('--vj-recovery'))dialog.showErrorBox('VJRIG','起動中の VJRIG を終了してからセーフモードを開いてください。')
 })
 app.whenReady().then(start).catch(e=>{console.error(e);app.exit(1)})
}
let win,engine,lib,out,target='obs',capture,importing=false
const send=(...args)=>{if(win&&!win.isDestroyed())win.webContents.send(...args)}
const notice=s=>send('notice',s)
function textMenus(window){
 window.webContents.on('context-menu',(_,params)=>{
  if(!params.isEditable)return
  const flags=params.editFlags
  const item=(role,label,enabled)=>({role,label,enabled})
  Menu.buildFromTemplate([
   item('undo','元に戻す',flags.canUndo),item('redo','やり直す',flags.canRedo),
   {type:'separator'},item('cut','切り取り',flags.canCut),item('copy','コピー',flags.canCopy),
   item('paste','貼り付け',flags.canPaste),{type:'separator'},item('selectAll','すべて選択',flags.canSelectAll)
  ]).popup({window})
 })
}
const screens=()=>screen.getAllDisplays().map(d=>({id:String(d.id),label:d.label||'Display '+d.id,bounds:d.bounds,primary:d.id===screen.getPrimaryDisplay().id}))
function position(){
 if(!out||out.isDestroyed())return
 if(target==='obs'){out.setFullScreen(false);out.setBounds({x:80,y:80,width:960,height:540});out.showInactive();return}
 const d=screens().find(d=>d.id===target)
 if(!d){out.hide();notice('出力先の再接続を待っています');return}
 out.setFullScreen(false);out.setBounds(d.bounds);out.showInactive();out.setFullScreen(true)
}
async function ingest(paths,id){
 if(importing)throw Error('読み込み中です')
 importing=true
 const expected=id?lib.get(id):null
 const imported=new Set()
 let count=0,failed=0,first
 try{
  for await(const p of media.walk(paths)){
   try{
    notice('照合中　'+path.basename(p))
    const asset=await lib.register(p,expected)
    if(asset){count++;first??=asset;imported.add(asset)}
   }catch(e){console.warn(p,e.message);failed++}
  }
  return {files:lib.list(),first,count,failed,imported:[...imported]}
 }finally{importing=false}
}
const video=require('./video-io.cjs')()
const audioInput=require('./audio-input.cjs').audioInput()
const emitDevice=(...args)=>send('vj-device',...args)
const devices={osc:require('./osc.cjs').createOSC(emitDevice),streamdeck:require('./stream-deck.cjs')(emitDevice)}
function closeDevices(){
 devices.osc.stop()
 devices.streamdeck.stop().catch(console.error)
}
const recording=require('./recording.cjs')(async()=>{
 const result=await dialog.showOpenDialog(win,{title:'録画先フォルダーを選択',properties:['openDirectory','createDirectory']})
 return result.canceled?null:result.filePaths[0]
})
let bridge,updates
const assistant=require('./assistant.cjs')(ipcMain,()=>win?.webContents,send)
function state(){return {files:lib.list(),folders:lib.folders(),settings:lib.settings(),nextCue:lib.nextCue()}}
const actions={
 updates:(op,value)=>updates(op,value),
 device:(key,token,op,arg)=>{
  if(!Object.hasOwn(devices,key)||typeof token!=='string')throw Error('不明な機器です')
  return devices[key].action(token,op,arg)
 },
 message:notice,
 available:id=>{const asset=lib.get(id);send('availability',asset);return !!asset&&!asset.archived},
 engineSettings:()=>lib.settings(),
 graph:graph=>lib.save({...lib.settings(),graph},[]),
 folder:(action,id,value)=>lib.editFolder(action,id,value),
 forget(id,p){
  const x=lib.get(id)
  if(!x.locations.some(l=>l.path===p))throw Error('保存場所がありません')
  lib.q('DELETE FROM location WHERE file=? AND path=?').run(x.fileId,p)
  lib.emit('library.changed',{assetId:id})
  return lib.get(id)
 },
 workspaces:()=>lib.workspaces(),
 workspaceInfo:id=>({current:lib.workspace,settings:lib.settings(id??lib.workspace)}),
 switchWorkspace(id,title,fresh,graph){lib.switchWorkspace(id,title,fresh,graph);return state()},
 async connect(mode){
  if(!bridge&&mode==='start')bridge=await require('./bridge.cjs')(lib,id=>send('external',lib.get(id),lib.nextCue()),(id,status)=>send('player',id,status))
  if(bridge&&mode==='stop'){bridge.stop();bridge=null}
  return bridge?.info
 },
 assistant:mode=>assistant.connect(mode),
 status:data=>bridge?.broadcast('deck.status',data),
 async choose(folder,id){
  const {filePaths}=await dialog.showOpenDialog(win,{properties:[folder?'openDirectory':'openFile','multiSelections'],filters:folder?[]:[{name:'動画・静止画',extensions:['mp4','mov','m4v','webm','mkv','ogv','png','jpg','jpeg','webp','bmp']}]})
  if(filePaths.length)return ingest(filePaths,id)
 },
 import:paths=>ingest(paths),
 async scan(){
  for(const {file} of lib.q('SELECT file FROM asset ORDER BY id DESC').all())await lib.resolve(file)
  return {files:lib.list()}
 },
 async resolve(id){
  const x=lib.get(id)
  if(!x||x.archived)throw Error('素材を選択してください')
  const p=await lib.resolve(x.fileId,true,true)
  return {url:p?pathToFileURL(p).href:null,asset:lib.get(id)}
 },
 displays:screens,
 target(id){target=id;position()},
 async sources(){
  return (await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:0,height:0}})).map(({id,name})=>({id,name}))
 },
 capture(id){capture=id},
 spout:pixels=>video.action('spout',pixels?'send':'stop',pixels),
 audioInput:audioInput.action,videoIO:video.action,recording:(op,value)=>op==='finished'?finishClose():recording.action(op,value)
}
let closing=false
function finishClose(){if(closing&&!win.isDestroyed())win.destroy()}
async function start(){
 const dir=app.getPath('userData')
 if(process.argv.includes('--vj-recovery')){
  win=require('./recovery.cjs').open(dir)
  return
 }
 if(require('../package.json').vjDistribution&&!await require('./media-tools.cjs').prepare(dir)){
  app.quit()
  return
 }
 const first=!fs.existsSync(path.join(dir,'library.sqlite'))
 updates=require('./updates.cjs').createUpdates(dir,url=>require('electron').shell.openExternal(url))
 lib=new Library(dir)
 if(first){
  const {newGraph,workspaceTemplates}=await import('./base/templates.mjs')
  const {catalog}=await import('./addons/catalog.mjs')
  const graph=newGraph(catalog)
  lib.save({title:workspaceTemplates(catalog).find(([id])=>id===graph.ui)[1],graph},[])
 }
 if(require('../package.json').vjDistribution){
  try{await require('./starter.cjs').starterLibrary(lib,path.resolve(__dirname,'../Samples/Videos'),first)}
  catch(error){
   dialog.showErrorBox('練習映像を登録できません',error.message+'\nZIP をすべて展開し、必要に応じて Samples/Videos を「素材を追加」から読み込んでください。')
  }
 }
 lib.on('library.changed',msg=>send('library.changed',msg))
 protocol.handle('frame',async req=>{
  try{
   const u=new URL(req.url)
   const bytes=await lib.frame(Number(u.hostname),Number(u.pathname.slice(1)))
   return new Response(bytes,{headers:{'Content-Type':'image/jpeg'}})
  }catch{return new Response(null,{status:404})}
 })
 session.defaultSession.setDisplayMediaRequestHandler(async(req,cb)=>{
  const id=capture;capture=null
  if(!id||req.frame!==engine.webContents.mainFrame)return cb({})
  try{
   const src=(await desktopCapturer.getSources({types:['window']})).find(v=>v.id===id)
   cb(src?{video:src}:{})
  }catch{cb({})}
 })
 const prefs={contextIsolation:true,sandbox:true,nodeIntegration:false,backgroundThrottling:false,autoplayPolicy:'no-user-gesture-required'}
 win=new BrowserWindow({title:'VJRIG',width:1500,height:950,minWidth:1080,minHeight:710,backgroundColor:'#121318',autoHideMenuBar:true,webPreferences:{...prefs,preload:path.join(__dirname,'preload.cjs')}})
 win.removeMenu()
 win.on('page-title-updated',e=>e.preventDefault())
 win.setTitle('VJRIG v'+app.getVersion())
 textMenus(win)
 ipcMain.on('controller-escape',e=>{
  if(e.sender===win.webContents&&target!=='obs'&&out?.isFullScreen())out.close()
 })
 win.webContents.on('will-navigate',(e,url)=>{
  if(url!==pathToFileURL(path.join(__dirname,'index.html')).href)e.preventDefault()
 })
 const dockURL=pathToFileURL(path.join(__dirname,'dock.html')).href
 win.webContents.setWindowOpenHandler(({url})=>url===dockURL?{action:'allow',overrideBrowserWindowOptions:{
  autoHideMenuBar:true,backgroundColor:'#14171f',minWidth:280,minHeight:160,webPreferences:{...prefs,preload:undefined}
 }}:{action:'deny'})
 win.webContents.on('did-create-window',child=>{
  child.removeMenu()
  textMenus(child)
  child.webContents.on('will-navigate',(e,url)=>{if(url!==dockURL)e.preventDefault()})
  child.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 })
 engine=new BrowserWindow({show:false,webPreferences:{...prefs,preload:path.join(__dirname,'preload.cjs')}})
 engine.removeMenu()
 await require('./packages/host.cjs')(dir,win,engine,first)
 engine.webContents.on('will-navigate',e=>e.preventDefault())
 // Only the engine owns PROGRAM. A replacement controller receives a fresh port.
 let ready=false,waiting=false
 function connect(){
  if(!ready||!waiting||win.isDestroyed())return
  waiting=false
  const {port1,port2}=new MessageChannelMain()
  engine.webContents.postMessage('link',null,[port1])
  win.webContents.postMessage('link',null,[port2])
 }
 ipcMain.on('link',e=>{
  if(e.sender===win.webContents){waiting=true;bridge?.replay()}
  if(e.sender===engine.webContents)ready=true
  connect()
 })
 win.webContents.on('render-process-gone',()=>{
  if(!win.isDestroyed())win.webContents.reload()
 })
 engine.webContents.on('render-process-gone',()=>{ready=false;notice('再生エンジンが停止しました。アプリを再起動してください')})
 engine.webContents.setWindowOpenHandler(({url})=>url===pathToFileURL(path.join(__dirname,'projector.html')).href?{action:'allow',overrideBrowserWindowOptions:{frame:false,backgroundColor:'#000',show:false,webPreferences:{...prefs,preload:undefined}}}:{action:'deny'})
 engine.webContents.on('did-create-window',child=>{
  out=child;out.removeMenu();out.setAspectRatio(16/9)
  child.webContents.on('will-navigate',(e,url)=>{if(url!==pathToFileURL(path.join(__dirname,'projector.html')).href)e.preventDefault()})
  child.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  child.webContents.on('before-input-event',(e,k)=>{if(k.key==='Escape'&&k.type==='keyDown')child.close()})
  child.once('closed',()=>{if(out===child)out=null})
  child.once('ready-to-show',position)
 })
 for(const event of ['display-added','display-removed','display-metrics-changed'])screen.on(event,()=>{if(target!=='obs')position()})
 ipcMain.on('init',e=>{e.returnValue=e.sender===win.webContents?state():null})
 ipcMain.on('save',(e,settings,changes)=>{
  try{if(e.sender!==win.webContents)throw Error('invalid sender');e.returnValue={ids:lib.saveSettings(settings,changes)}}
  catch(err){e.returnValue={error:err.message}}
 })
 ipcMain.handle('vj',(e,key,...args)=>{
  const internal=['message','available','engineSettings','resolve','target','capture','spout','status','videoIO','audioInput','recording']
  const owner=internal.includes(key)?engine:win
  if(e.sender!==owner.webContents||!Object.hasOwn(actions,key))throw Error('invalid request')
  return actions[key](...args)
 })
 const stopModules=require('./modules.cjs')(lib,id=>send('external',lib.get(id),lib.nextCue()))
 win.webContents.on('render-process-gone',closeDevices)
 win.webContents.on('did-start-loading',closeDevices)
 win.on('closed',closeDevices)
 win.on('closed',assistant.stop)
 engine.webContents.on('did-start-loading',audioInput.dispose)
 engine.webContents.on('render-process-gone',audioInput.dispose)
 engine.on('closed',audioInput.dispose)
 win.on('closed',audioInput.dispose)
 engine.webContents.on('render-process-gone',()=>{video.dispose();recording.close().catch(console.error)})
 win.on('close',e=>{
  if(!recording.active)return
  e.preventDefault()
  if(closing)return
  closing=true
  engine.webContents.send('finish-recording')
  setTimeout(finishClose,10000)
 })
 win.on('closed',()=>{stopModules();out?.destroy();engine.destroy();video.dispose();bridge?.stop();recording.close().catch(console.error).finally(()=>app.quit())})
 engine.loadFile(path.join(__dirname,'engine.html'))
 win.loadFile(path.join(__dirname,'index.html')).then(async()=>{
  for(const {id,file} of lib.q('SELECT id,file FROM asset').all()){
   await lib.resolve(file,false)
   send('availability',lib.get(id))
  }
 })
}
