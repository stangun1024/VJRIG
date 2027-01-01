const path=require('node:path'),fs=require('node:fs')
const createSDK=require('./sdk.cjs')
// This is a trusted, explicitly configured development entry point with Node privileges.
module.exports=function startModules(lib,notify){
 const dir=path.resolve(__dirname,'../sdk')
 const config=JSON.parse(fs.readFileSync(path.join(dir,'modules.json'),'utf8'))
 const ids=new Set(),cleanup=[]
 for(const item of config.local){
  try{
   if(!/^[a-z][a-z0-9.-]+$/.test(item.id)||/^(standard|external)\./.test(item.id)||ids.has(item.id)||!/^[-a-zA-Z0-9_]+\.cjs$/.test(item.entry))throw Error('不正なモジュール定義')
   ids.add(item.id)
   const plugin=require(path.join(dir,item.entry))
   if(plugin.id!==item.id||plugin.api!==config.api)throw Error('APIまたはIDの不一致')
   const sdk=createSDK(lib,item.id)
   for(const [group,method] of [['analysis','publish'],['tags','assign'],['cues','save']]){
    const write=sdk[group][method]
    sdk[group][method]=(...args)=>{
     const result=write(...args)
     notify(result.assetId)
     return result
    }
   }
   const subscribe=sdk.onChange
   sdk.onChange=fn=>subscribe(event=>setImmediate(()=>Promise.resolve().then(()=>fn(event)).catch(e=>console.error(item.id,e))))
   const stop=plugin.activate(sdk)
   if(typeof stop==='function')cleanup.push(stop)
  }catch(e){console.error(item.id,e)}
 }
 return ()=>{for(const stop of cleanup)try{stop()}catch(e){console.error(e)}}
}
