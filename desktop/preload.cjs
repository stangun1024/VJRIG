const {contextBridge,ipcRenderer:ipc,webUtils}=require('electron')
const invoke=(name,...args)=>ipc.invoke('vj',name,...args)
const watch=(name,fn)=>{
 const handler=(_, ...args)=>fn(...args)
 ipc.on(name,handler)
 return ()=>ipc.removeListener(name,handler)
}
ipc.on('link',event=>window.postMessage('vj-link','*',event.ports))
// Escape belongs to the open context menu before it can close the projector.
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!e.repeat&&!document.querySelector('.contextLayer'))ipc.send('controller-escape')
},true)
contextBridge.exposeInMainWorld('host',{
 updates:(op,value)=>invoke('updates',op,value),
 packages:(action,value)=>ipc.invoke('packages',action,value),
 onPackages:fn=>watch('package-change',fn),
 link:()=>ipc.send('link'),
 message:text=>invoke('message',text),
 available:id=>invoke('available',id),
 engineSettings:()=>invoke('engineSettings'),
 graph:value=>invoke('graph',value),
 forget:(id,p)=>invoke('forget',id,p),
 init:()=>ipc.sendSync('init'),
 save:(settings,changes)=>ipc.sendSync('save',settings,changes),
 choose:(folder,id)=>invoke('choose',folder,id),
 drop:files=>invoke('import',files.map(file=>webUtils.getPathForFile(file)).filter(Boolean)),
 scan:()=>invoke('scan'),
 folder:(action,id,value)=>invoke('folder',action,id,value),
 workspaces:()=>invoke('workspaces'),
 workspaceInfo:id=>invoke('workspaceInfo',id),
 switchWorkspace:(id,name,fresh=false,graph)=>invoke('switchWorkspace',id,name,fresh,graph),
 connect:mode=>invoke('connect',mode),
 assistant:mode=>invoke('assistant',mode),
 onAssistant:fn=>watch('vj-assistant',fn),
 assistantReply:(id,result,error)=>ipc.send('vj-assistant-reply',id,result,error),
 status:data=>invoke('status',data),
 onExternal:fn=>watch('external',fn),
 onPlayer:fn=>watch('player',fn),
 onAvailability:fn=>watch('availability',fn),
 resolve:id=>invoke('resolve',id),
 displays:()=>invoke('displays'),
 target:id=>invoke('target',id),
 sources:()=>invoke('sources'),
 capture:id=>invoke('capture',id),
 spout:pixels=>invoke('spout',pixels),
 videoIO:(key,op,value)=>invoke('videoIO',key,op,value),
 audioInput:(op,value)=>invoke('audioInput',op,value),
 recording:(op,value)=>invoke('recording',op,value),
 onFinishRecording:fn=>watch('finish-recording',fn),
 device:(...args)=>invoke('device',...args),
 onDevice:fn=>watch('vj-device',fn),
 onNotice:fn=>watch('notice',fn),
 onChange:fn=>watch('library.changed',fn)
})
