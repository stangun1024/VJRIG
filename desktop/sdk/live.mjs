// Runtime only. The controller renews held controls while it owns them.
export const effects={invert:'反転',mirror:'ミラー',blur:'ブラー',kick:'ズーム'}
export const layoutDefaults={x:96,y:6,size:18,opacity:100}
export function geometry(value={}){
 const out={}
 for(const [key,fallback] of Object.entries(layoutDefaults)){
  const n=value[key]
  out[key]=Number.isFinite(n)?Math.min(100,Math.max(key==='size'?1:0,n)):fallback
 }
 return out
}
export function logoSettings(saved){
 const ids=[...new Set((Array.isArray(saved?.ids)?saved.ids:[]).filter(x=>Number.isSafeInteger(x)&&x>0))]
 return {ids,selected:ids.includes(saved?.selected)?saved.selected:ids[0]??null,...geometry(saved)}
}
export function createLive(loadStill,now=()=>performance.now()){
 let stamp=0,bitmap=null,assetId=null,layout=geometry(),deadline=0
 const held=new Set()
 function hold(keys){
  held.clear()
  for(const key of keys)if(Object.hasOwn(effects,key)||/^flash\.\d+$/.test(key))held.add(key)
  deadline=now()+1100
 }
 function release(){held.clear();stamp++}
 function reset(){release();bitmap=null;assetId=null;layout=geometry()}
 async function logo({op,id,settings}){
  if(op==='hide'){stamp++;assetId=null;bitmap=null;return true}
  if(op==='adjust'){layout=geometry(settings);return true}
  if(op!=='show'||!Number.isSafeInteger(id)||id<=0)throw Error('ロゴの選択を確認してください')
  const token=++stamp
  const image=await loadStill(id)
  if(token!==stamp)return false
  layout=geometry(settings);bitmap=image;assetId=id
  return true
 }
 function background(ctx){
  if(!held.size)return
  const {width:w,height:h}=ctx.canvas
  if(held.has('mirror')){ctx.translate(w,0);ctx.scale(-1,1)}
  if(held.has('kick')){ctx.translate(-w*.075,-h*.045);ctx.scale(1.16,1.16)}
  const filters=[ctx.filter!=='none'?ctx.filter:'',held.has('invert')?'invert(1)':'',held.has('blur')?'blur(10px)':''].filter(Boolean)
  if(filters.length)ctx.filter=filters.join(' ')
 }
 function overlay(ctx){
  if(!bitmap||!layout.opacity)return
  const {width:w,height:h}=ctx.canvas
  const scale=Math.min(w/bitmap.naturalWidth,h/bitmap.naturalHeight)*layout.size/100
  const width=bitmap.naturalWidth*scale,height=bitmap.naturalHeight*scale
  ctx.save()
  try{
   ctx.globalAlpha=layout.opacity/100
   ctx.drawImage(bitmap,(w-width)*layout.x/100,(h-height)*layout.y/100,width,height)
  }finally{ctx.restore()}
 }
 return {hold,release,reset,logo,background,overlay,
  advance(){if(held.size&&now()>deadline)held.clear()},
  flashing:i=>held.has('flash.'+i),
  snapshot(){return {logo:{assetId,...layout},fx:Object.fromEntries([...held].map(k=>[k,true]))}}
 }
}
