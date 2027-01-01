import {registerChannelModels} from '../base/channel-model.mjs'
import {layerModel} from './layer-model.mjs'
import * as tools from './sdk.mjs'
import {classify} from '../base/panel-behavior.mjs'
import {capabilities} from '../packages/contract.mjs'
import {checkCatalog} from '../base/graph.mjs'
if(typeof window!=='undefined'&&!Object.hasOwn(globalThis,'vjTools'))Object.defineProperty(globalThis,'vjTools',{value:tools})
const spec=(id,title,kind,input,output,commands,settings={},extra={})=>({
 id,title,kind,input,output,commands,settings,entry:'./'+id+'.mjs',
 api:1,requires:[],multiple:kind==='layer',optional:false,
 ...(['video','layer','overlay'].includes(kind)?{preview:true}:{}),...extra
})
const optional={optional:true}
const panel=(id,title,input,commands,extra={})=>spec(id,title,'panel',input,['controls'],commands,{},{
 entry:'./standard/panels.mjs',...extra
})
const standard=checkCatalog([
 ...[['beat','Beat Generator'],['automation','Automation']].map(([key,title])=>
  spec('dock.'+key,title,'dock',['state'],['commands'],[],{},{multiple:key==='automation',service:key,providers:['serviceFactory'],
   entry:key==='automation'?'./automation/panel.mjs':'./automation/generator.mjs'})),
 ...[['osc','OSC IN / OUT'],['streamdeck','Stream Deck']].map(([key,title])=>
  spec('dock.'+key,title,'dock',['state'],['commands'],[],{},{entry:'./io/control.mjs'})),
 ...[['camera','Web Camera IN'],['spoutin','Spout IN'],['ndiin','NDI IN']].map(([key,title])=>
  spec('video.'+key,title,'video',[],['out'],[key],{},{entry:'./io/input.mjs',liveInput:true})),
 ...[['camera','Web Camera IN'],['spout','Spout IN / OUT'],['ndi','NDI IN / OUT'],['recorder','Recorder']].map(([key,title])=>
  spec('dock.'+key,title,'dock',['state'],['commands'],[],{},{entry:'./io/panel.mjs'})),
 spec('dock.module','映像処理・レイヤー操作','dock',['state'],['commands'],[],{},{multiple:true,entry:'./docks/module.mjs'}),
 spec('dock.empty','空の枠','dock',[],[],[],{},{entry:'./docks/empty.mjs'}),
 ...[['tempo','テンポ・MIDI Clock'],['overview','全デッキ一覧'],['folders','プレイリスト一覧'],['inspector','素材詳細'],['cues','キュー一覧'],['program','PROGRAM モニター'],['fade','クロスフェーダー']].map(([key,title])=>
  spec('dock.'+key,title,'dock',['state','library'],['commands'],[],{},{multiple:true,entry:'./docks/'+key+'.mjs',
   ...(key==='fade'?{views:['standard','compact','matrix.six']}:{} )})),
 ...[['match','楽曲連動・素材候補'],['browser','素材ブラウザ'],['preview','映像モニター'],['transport','再生操作'],['wave','波形・シーク'],['pads','ホットキュー'],['status','選択・再生状況']].map(([key,title])=>
  spec('dock.'+key,title,'dock',['state','library'],['commands'],[],{},{multiple:true,entry:'./docks/'+key+'.mjs',
   requires:['pads','wave'].includes(key)?[key]:[]})),
 spec('dock.channel','段別ミキサー・FX','dock',['state'],['commands'],['matrix.set'],{},{multiple:true,entry:'./docks/channel.mjs',managed:true,views:['matrix.six']}),
 spec('compact','全デッキ一覧','ui',['state','library'],['commands'],[],{
  deckCount:{type:'integer',label:'映像デッキ数',min:2,default:2},
  columns:{type:'integer',label:'横に並べる台数',min:1,max:6,default:2},
  size:{type:'select',label:'プレビューサイズ',choices:{small:'小',medium:'中',large:'大'},default:'medium'},
  controls:{type:'boolean',label:'ロード・再生ボタンを表示',default:true}
 },{workspace:'overview',providers:['templates'],requires:['mixer'],description:'全デッキの映像と再生状態を一覧で確認'}),
 spec('standard','標準パフォーマンス','ui',['state','library'],['commands'],[],{
  deckCount:{type:'integer',label:'映像デッキ数',min:2,default:2},
  left:{type:'deck',label:'左の入力',default:'a'},right:{type:'deck',label:'右の入力',default:'b'},
  pads:{type:'select',label:'ホットキュー表示数',choices:{0:'表示しない',4:'4 枠',8:'8 枠'},default:'8'},
  waveform:{type:'boolean',label:'波形を表示',default:true},
  effects:{type:'boolean',label:'エフェクトパネルを表示',default:true},
  layout:{type:'select',label:'レイアウト',choices:{center:'中央に PROGRAM',left:'左に PROGRAM',right:'右に PROGRAM'},default:'center'}
 },{
  workspace:'standard',providers:['templates'],description:'左右のデッキとクロスフェーダーで映像を切り替え',
  requires:['library','deck','monitor','mixer']
 }),
 panel('library','素材ブラウザー',['library'],['load','save']),
 panel('deck','映像デッキ',['deck'],['play','seek','tempo','loop','lock'],{multiple:true}),
 panel('monitor','ヘッドホン・本番音声',['audio'],['audio','listen','volume']),
 panel('pads','ホットキュー',['cue'],['play','save'],optional),
 panel('wave','波形表示',['waveform'],[],optional),
 panel('midi','MIDI コントローラー',['midi'],['play','mix','listen','transition'],optional),
 spec('mixer','クロスフェーダー','mixer',['deck','deck'],['video','gain'],['mix','transition'],{
  duration:{type:'select',label:'AUTO の初期時間',default:'1000',choices:{500:'0.5 秒',1000:'1 秒',2000:'2 秒',4000:'4 秒'}}
 },{channelMixer:true,providers:['channelModel']}),
 spec('text','テキスト','layer',['text'],['video'],[],{
  caption:{type:'text',label:'テキスト',required:true},x:{type:'number',label:'X',default:960},y:{type:'number',label:'Y',default:964},
  size:{type:'number',label:'文字サイズ',min:1,default:72},opacity:{type:'number',label:'不透明度（%）',min:0,max:100,default:90}
 }),
 spec('route','映像レイヤー','layer',['video'],['video'],[],{
  fit:{type:'select',label:'表示方法',choices:{contain:'縦横比を維持',stretch:'枠に引き伸ばす'},default:'contain'},
  x:{type:'number',label:'左端 X',default:0},y:{type:'number',label:'上端 Y',default:0},
  width:{type:'number',label:'幅',min:1,default:640},height:{type:'number',label:'高さ',min:1,default:360},
  opacity:{type:'number',label:'不透明度（%）',min:0,max:100,default:100}
 },{entry:'./video.mjs',layerInput:'video'}),
 spec('video.fx','FX','video',['in'],['out'],[],{},{entry:'./effects.mjs',multiple:true,mixThrough:true}),
 spec('video.mix','MIX','video',['in','over'],['out'],[],{},{entry:'./video.mjs',multiple:true}),
 spec('video.blend','A/B MIX','video',['in','over'],['out'],[],{},{entry:'./video.mjs',multiple:true}),
 spec('pip','ウィンドウ入力','overlay',['window'],['video'],['pickWindow','endPip'],{},optional),
 spec('recorder','Recorder 録画','output',['program'],['file'],['recorder'],{},{entry:'./io/recorder.mjs'}),
 spec('ndiout','NDI 送信','output',['program'],['ndi'],['ndiout'],{},{entry:'./spout.mjs'}),
 spec('spout','Spout 送信','output',['program'],['spout'],['spout'],{},optional)
])
export const catalog=standard.map(classify)
export let catalogError=''
const metadataOnly=import.meta.url.endsWith('?standard')
try{
 const {default:local}=metadataOnly?await import('./matrix-six/manifest.mjs'):await import('./local.mjs')
 checkCatalog([...standard,...local])
 catalog.push(...local.map(classify))
}catch(e){
 catalogError='追加アドオンの定義を読み込めません　'+e.message
 console.error(catalogError)
}
export const entry=m=>m.packageId?m.url:new URL(m.entry,import.meta.url).href
export async function attachProviders(m){
 capabilities(m)
 if(!m.providers||m.kind!=='mixer'&&globalThis.location?.pathname.endsWith('/engine.html'))return m
 return loadAddon(m,mod=>{
  for(const key of m.providers){
   const provider=mod[key]
   if(key==='channelModel'){
    if(!Array.isArray(provider?.buses)||!provider.buses.includes(provider.defaultBus)||
      ['route','validate','describe'].some(k=>typeof provider[k]!=='function'))throw Error(m.id+' のチャンネル定義が不正です')
    m[key]={...provider,ports:m.input.length,mixer:m.id}
    continue
   }
   if(typeof (key==='templates'?provider?.defaults:provider)!=='function')throw Error(m.id+' に '+key+' がありません')
   m[key]=provider
  }
  return m
 })
}
if(!metadataOnly)await Promise.all(catalog.map(attachProviders))
if(!metadataOnly)registerChannelModels(catalog,layerModel)
const fixed=catalog.slice()
export function reportPackage(spec,error){
 if(spec?.packageId)globalThis.host?.packages?.('report',{id:spec.packageId,message:error.message??String(error)}).catch(console.error)
}
// Preserve the order of the original slots (notably overlays and shell panels).
function merged(items){
 const replacements=new Map(items.filter(m=>m.replaces).map(m=>[m.id,m]))
 return [...fixed.map(m=>replacements.get(m.id)??m),...items.filter(m=>!m.replaces)]
}
export function checkedPackages(items){
 const next=[],groups=new Map(),taken=new Set()
 for(const m of items){
  const key=m.packageId??m.id
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(m)
 }
 for(const group of groups.values()){
  try{
   for(const m of group){
    if(taken.has(m.id)||m.replaces&&!fixed.some(s=>s.id===m.id&&s.kind===m.kind))throw Error('差し替え先が不正です　'+m.id)
   }
   checkCatalog(merged([...next,...group]))
   next.push(...group)
   for(const m of group)taken.add(m.id)
  }catch(e){reportPackage(group[0],e)}
 }
 return next.map(classify)
}
export async function applyPackages(items){
 const accepted=checkedPackages(items),failed=new Set()
 for(const spec of accepted){
  if(!spec.providers||failed.has(spec.packageId))continue
  try{await attachProviders(spec)}
  catch(e){failed.add(spec.packageId);reportPackage(spec,e)}
 }
 catalog.splice(0,catalog.length,...merged(accepted.filter(m=>!failed.has(m.packageId))))
}
if(globalThis.host?.packages)await applyPackages(await host.packages('catalog'))
export async function loadAddon(spec,start){
 const load=async()=>{
  const mod=await import(entry(spec))
  if(typeof mod.activate!=='function')throw Error('activate がありません　'+spec.id)
  return start?start(mod):mod
 }
 if(!spec.packageId)return load()
 let timer
 try{
  globalThis.host?.packages?.('load',spec.packageId).catch(console.error)
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('読み込みがタイムアウトしました　'+spec.id)),8000)})
  const result=await Promise.race([load(),timeout])
  globalThis.host?.packages?.('loaded',spec.packageId).catch(console.error)
  return result
 }finally{clearTimeout(timer)}
}
