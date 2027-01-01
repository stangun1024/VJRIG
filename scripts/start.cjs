const path=require('node:path')
const {spawn}=require('node:child_process')
const root=path.resolve(__dirname,'..')
const env={...process.env,VJ_DATA:process.env.VJ_DATA||path.join(root,'.runs','dev')}
const app=spawn(require('electron'),['.',...process.argv.slice(2)],{cwd:root,env,stdio:'inherit'})
app.on('exit',code=>{process.exitCode=code??1})
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>app.kill(signal))
