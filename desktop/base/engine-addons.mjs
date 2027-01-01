import {catalog,loadAddon,reportPackage} from '../addons/catalog.mjs'
import {defaults} from './graph.mjs'

export const mixerConfiguration=graph=>({graph,routes:graph.channels?.map(c=>c.deck)??graph.inputs})

// Providers may read the selected graph during activation, including a retry.
export async function prepareInitialMixer(initial,{prepare,unavailable},select){
 async function load(graph){
  select(mixerConfiguration(graph))
  await prepare(graph)
 }
 await load(initial)
 if(unavailable.has(initial.mixer))await load(defaults())
}

async function loadStill(id){
 const {asset,url}=await host.resolve(id)
 if(!url||!asset?.photo||asset.archived)throw Error('利用できる静止画を選択してください')
 const image=new Image()
 image.src=url
 await image.decode()
 if(!image.naturalWidth||!await host.available(id))throw Error('静止画を読み込めません')
 return image
}

export function engineAddons(api,{pixels,program,warn}){
 const sdk={...api,loadStill}
 const addons=new Map()
 const unavailable=new Set()
 async function prepare(next){
  for(const spec of catalog){
   if(spec.unavailable||spec.packageId&&unavailable.has(spec.id)){unavailable.add(spec.id);continue}
   if(['ui','panel','dock'].includes(spec.kind)||next.disabled.includes(spec.id)||addons.has(spec.id))continue
   try{
    const instance=await loadAddon(spec,module=>module.activate({...sdk,id:spec.id,key:spec.commands[0],pixels,program}))
    if(spec.kind==='video'?typeof instance?.create!=='function':
      typeof instance?.draw!=='function'&&!(spec.kind==='layer'&&typeof instance?.bindLayers==='function'))throw Error('アドオンの生成・描画処理がありません')
    if(spec.kind==='mixer'&&(!Number.isFinite(instance.value)||
     ['gain','mix','advance','transition'].some(k=>typeof instance[k]!=='function')))throw Error('ミキサーの定義が不正です')
    addons.set(spec.id,instance)
    unavailable.delete(spec.id)
   }catch(e){
    reportPackage(spec,e)
    unavailable.add(spec.id)
    const warning=spec.title+' を読み込めません　'+e.message
    warn(warning);console.error(warning)
   }
  }
 }
 // Build a replacement without mutating the running renderers. One factory can
 // share its intermediate images across independently positioned layers.
 function bindLayers(next,recover=false){
  const groups=new Map(),bound=new Map()
  for(const layer of next.layers){
   const id=layer.addon
   if(next.disabled.includes(id)||!addons.get(id)?.bindLayers)continue
   if(!groups.has(id))groups.set(id,[])
   groups.get(id).push(layer)
  }
  for(const [id,layers] of groups){
   try{
    const renderers=addons.get(id).bindLayers(layers)
    for(const layer of layers){
     const renderer=renderers.get(layer.id)
     if(typeof renderer?.draw!=='function')throw Error(id+' の描画先がありません　'+layer.id)
     bound.set(layer.id,renderer)
    }
   }catch(e){
    const spec=catalog.find(m=>m.id===id)
    reportPackage(spec,e)
    if(!recover)throw e
    warn(id+' の配線を開けません　'+e.message)
    for(const layer of layers)bound.set(layer.id,{draw(){}})
   }
  }
  return bound
 }
 return {addons,unavailable,prepare,bindLayers}
}
