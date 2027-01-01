const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('recovery',(action,id)=>ipcRenderer.invoke('recovery',action,id))
