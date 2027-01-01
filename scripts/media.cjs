const fs=require('node:fs/promises')
const path=require('node:path')
const {install,valid,url}=require('../desktop/media-tools.cjs')

async function setup(){
 if(process.platform!=='win32'||process.arch!=='x64')throw Error('Windows x64 専用です。MACOS.md を参照してください。')
 const root=path.resolve(__dirname,'../runtime'),dir=path.join(root,'ffmpeg')
 if(await valid(dir))return
 await fs.mkdir(root,{recursive:true})
 if((await fs.readdir(root)).some(f=>f.toLowerCase()==='ffmpeg'))throw Error('既存の runtime/ffmpeg を確認してください。上書きはしません。')
 console.log('FFmpeg / FFprobe 9.0.1 essentials',url)
 const cache=await fs.mkdtemp(path.join(root,'media-'))
 const installed=await install(cache)
 await fs.rename(installed,dir)
 await fs.rmdir(cache)
}
setup().then(()=>console.log('FFmpeg / FFprobe OK')).catch(e=>{console.error(e.message);process.exitCode=1})
