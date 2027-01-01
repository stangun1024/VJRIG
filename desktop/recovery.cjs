// The recovery window never imports a user module or opens the library database.
const fs=require('node:fs'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const {validId}=require('./packages/manifest.cjs')
const logFile=dir=>path.join(dir,'addon-events.log')
function history(dir){
 try{
  return fs.readFileSync(logFile(dir),'utf8').split('\n').filter(line=>{
   const [time,stage,id,...extra]=line.split(' ')
   return /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(time)&&
    ['load','loaded','error','disabled'].includes(stage)&&validId(id)&&!extra.length
  }).slice(-80)
 }catch{return []}
}
function trace(dir){
 const entries=history(dir)
 return (id,stage)=>{
  if(!validId(id))return
  entries.push(new Date().toISOString()+' '+stage+' '+id)
  if(entries.length>80)entries.shift()
  try{fs.writeFileSync(logFile(dir),entries.join('\n')+'\n')}catch(e){console.warn('診断記録に失敗',e.code)}
 }
}
function inspect(dir){
 const file=path.join(dir,'addon-store','registry.json')
 let original
 try{original=fs.readFileSync(file,'utf8')}catch(e){if(e.code!=='ENOENT')throw e}
 const data=original?JSON.parse(original):{version:1,packages:[]}
 if(data.version!==1||!Array.isArray(data.packages)||data.packages.some(p=>!validId(p?.id)||typeof p.enabled!=='boolean')||
    new Set(data.packages.map(p=>p.id)).size!==data.packages.length)throw Error('登録情報を読み取れません')
 return {
  items:data.packages.map(({id,title,enabled})=>({id,title:String(title??id).slice(0,100),enabled})),
  disable(id){
   const row=data.packages.find(p=>p.id===id)
   if(!row?.enabled||fs.readFileSync(file,'utf8')!==original)throw Error('登録情報が変わりました')
   row.enabled=false
   const tmp=file+'.'+randomUUID()+'.tmp'
   fs.writeFileSync(tmp,JSON.stringify(data,null,2),{flag:'wx'})
   fs.renameSync(tmp,file)
   trace(dir)(id,'disabled')
  }
 }
}
function open(dir){
 const {app,BrowserWindow,ipcMain,dialog,shell}=require('electron')
 const win=new BrowserWindow({width:800,height:690,minWidth:560,minHeight:480,autoHideMenuBar:true,
  backgroundColor:'#15181e',webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'recovery-preload.cjs')}})
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 win.webContents.on('will-navigate',e=>e.preventDefault())
 ipcMain.handle('recovery',async(e,action,id)=>{
  if(e.sender!==win.webContents||e.senderFrame!==e.sender.mainFrame)throw Error('invalid sender')
  const report=['VJRIG v'+app.getVersion(),...history(dir)].join('\n')
  if(action==='export'){
   const pick=await dialog.showSaveDialog(win,{defaultPath:'VJRIG-diagnostics.txt'})
   if(pick.filePath)await fs.promises.writeFile(pick.filePath,report)
  }else if(action==='folder'){
   const error=await shell.openPath(dir)
   if(error)throw Error(error)
  }else if(action==='disable'){
   const store=inspect(dir)
   const {response}=await dialog.showMessageBox(win,{message:id+' を無効にしますか？',detail:'依存するアドオンも読み込まれなくなります。設定と配置は残ります。',buttons:['キャンセル','無効にする'],cancelId:0,defaultId:0})
   if(response===1)store.disable(id)
  }else if(action!=='list')throw Error('unknown action')
  try{return {items:inspect(dir).items,log:history(dir)}}
  catch{return {items:[],log:history(dir),error:'登録情報が壊れています。バックアップから復元してください。'}}
 })
 win.on('closed',()=>app.quit())
 win.loadFile(path.join(__dirname,'recovery.html'))
 return win
}
module.exports={open,inspect,trace,history}
