const path=require('node:path')
module.exports=path.resolve(process.env.VJ_DATA||path.join(process.env.LOCALAPPDATA||require('node:os').homedir(),'VJSystem'),'codex-session.json')
