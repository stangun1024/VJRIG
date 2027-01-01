import {parseOptions} from './options.mjs'
import {item,leaf,panels,remove} from './layout-tree.mjs'

export const fxFields={
 on:{type:'boolean',label:'FX 有効',default:true},
 effect:{type:'select',label:'カラー',choices:{none:'通常',mono:'モノクロ',sepia:'セピア'},default:'none'},
 light:{type:'integer',label:'明るさ（%）',min:0,max:200,default:100},
 sat:{type:'integer',label:'彩度（%）',min:0,max:200,default:100},
 hue:{type:'integer',label:'色相',min:0,max:360,default:0},
 blur:{type:'integer',label:'ブラー',min:0,max:16,default:0},
 mirror:{type:'boolean',label:'ミラー',default:false},
 invert:{type:'boolean',label:'色反転',default:false}
}
export const neutralFx=Object.fromEntries(Object.entries(fxFields).map(([k,f])=>[k,f.default]))
export const effects={mono:'モノクロ',invert:'色反転',sepia:'セピア',mirror:'左右反転',blur:'ブラー'}
const spec={id:'video.fx',settings:fxFields}

export const fxNodes=g=>Array.isArray(g.video?.nodes)?g.video.nodes.filter(n=>n?.addon==='video.fx'):[]
export const aliasFx=g=>fxNodes(g).find(n=>n.id===g.fxAlias)
export const fxPath=(g,id)=>'/vj/set/fx/'+(id===g.fxAlias?'':id+'/')

function layoutTrees(layouts,visit){
 for(const layout of Object.values(layouts??{})){
  for(const owner of [layout,...layout.pages??[],...layout.presets??[]]){
   if(owner.tree)visit(owner)
  }
 }
}

// Keep layer IDs stable for saved panel references and PROGRAM wiring.
export function withFxNodes(graph){
 const base=withMaster(graph)
 if(!base.layers?.some(l=>l.addon==='picture'||l.addon==='branch'||l.addon==='route'&&l.settings?.fit===undefined))return base
 const g=structuredClone(base)
 const video=g.video??={version:1,nodes:[],links:[]}
 if(!Array.isArray(video.nodes)||!Array.isArray(video.links))return g
 const shared=new Map()
 let index=0
 for(const layer of g.layers){
  if(layer.addon==='route'){layer.settings.fit??='contain';continue}
  if(!['picture','branch'].includes(layer.addon))continue
  const {deck,filter,reactive,x=1248,y=36,width=636,height=358,opacity=100}=layer.settings
  const to='layer:'+layer.id+'.in',branch=layer.addon==='branch'
  const link=video.links.find(l=>l.to===to)
  const cut=video.disconnected?.indexOf(to)??-1
  if(cut<0||branch){
   let from=link?.from??'deck:'+deck+'.out'
   if(branch){
    const key=cut<0?from+'|'+filter:to
    if(!shared.has(key)){
     if(!['mono','sepia','invert'].includes(filter))throw Error('未知の映像加工です')
     let id,name
     do{
      id='branch-'+(++index);name=effects[filter]+' '+index
     }while(id===g.fxAlias||video.nodes.some(n=>n.id===id||n.name===name))
     video.nodes.push({id,name,addon:'video.fx',resolution:'auto',settings:fxSettings({effect:filter})})
     // A cut before the old combined effect now precedes the new FX.
     if(cut>=0)video.disconnected[cut]='node:'+id+'.in'
     else video.links.push({from,to:'node:'+id+'.in'})
     shared.set(key,'node:'+id+'.out')
    }
    from=shared.get(key)
   }
   if(link)link.from=from
   else video.links.push({from,to})
  }
  // A stopped analyser used to hide this layer. Never turn it on during upgrade.
  if(branch&&reactive)layer.legacyReactive=layer.settings
  layer.addon='route';layer.layerInput='video'
  layer.settings={x,y,width,height,opacity:branch&&reactive?0:opacity,fit:branch?'contain':'stretch'}
 }
 return g
}
// The alias keeps old MIDI/OSC addresses stable and distinguishes an intentionally deleted master.
function withMaster(graph){
 if(Object.hasOwn(graph,'fxAlias'))return graph
 const g=structuredClone(graph)
 const disabled=g.disabled.includes('effects')
 g.disabled=g.disabled.filter(id=>id!=='effects')
 const settings=fxSettings(g.options?.effects)
 if(disabled)settings.on=false
 if(g.options)delete g.options.effects
 const video=g.video??={version:1,nodes:[],links:[]}
 if(!Array.isArray(video.nodes)||!Array.isArray(video.links))return g
 let id='master',name='マスターFX'
 for(let i=2;video.nodes.some(n=>n?.id===id||n?.name===name);i++){
  id='master-'+i;name='マスターFX '+i
 }
 g.fxAlias=id
 const key='node:'+id
 const link=video.links.find(l=>l?.to==='program.mix')
 video.nodes.push({id,name,addon:'video.fx',resolution:'full',settings})
 video.links.push({from:link?.from??'mix.out',to:key+'.in'})
 if(link)link.from=key+'.out'
 else video.links.push({from:key+'.out',to:'program.mix'})
 const positions=g.nodeView?.positions
 if(positions?.master){positions[key]=positions.master;delete positions.master}
 layoutTrees(g.layouts,owner=>{
  for(const p of panels(owner.tree))if(['dock.effects','std.fx'].includes(p.addon)){
   p.addon='dock.module';p.settings={module:key}
  }
 })
 return g
}

export function removeFxPanels(graph,ids){
 if(!ids.size)return false
 const layouts=structuredClone(graph.layouts)
 let changed=false
 layoutTrees(layouts,owner=>{
  for(const p of panels(owner.tree)){
   if(p.addon!=='dock.module'||!ids.has(p.settings?.module))continue
   owner.tree=remove(owner.tree,p.id)??leaf(item('dock.empty'))
   changed=true
  }
 })
 if(changed)graph.layouts=layouts
 return changed
}

// Old single-filter nodes omitted the mode for monochrome. A new FX starts neutral.
export function fxSettings(raw={},legacy=false){
 const fx={...neutralFx,...raw}
 if(legacy&&!Object.keys(fxFields).some(key=>Object.hasOwn(raw,key)))fx.effect='mono'
 if(['invert','mirror','blur'].includes(fx.effect)){
  fx[fx.effect]=fx.effect==='blur'?5:true
  fx.effect='none'
 }
 return parseOptions(spec,fx,[])
}
export function fxTitle(raw,legacy=false){
 const fx=fxSettings(raw,legacy)
 if(!fx.on)return 'FX OFF'
 const list=[]
 if(fx.effect!=='none')list.push(effects[fx.effect])
 for(const k of ['invert','mirror','blur'])if(fx[k])list.push(effects[k])
 for(const k of ['light','sat','hue'])if(fx[k]!==neutralFx[k])list.push(fxFields[k].label.replace('（%）',''))
 return list.join(' · ')||'FX'
}
