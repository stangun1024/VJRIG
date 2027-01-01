const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value))
function transform({inputMin=0,inputMax=1,min=0,max=1,invert=false,curve=1,gain=1,
 deadZone=0,smoothing=0,step=0,threshold=null}={}){
 if(![inputMin,inputMax,min,max,curve,gain,deadZone,smoothing,step].every(Number.isFinite)||
    inputMin>=inputMax||min>max||curve<=0||gain<0||deadZone<0||deadZone>=1||step<0||
    smoothing<0||typeof invert!=='boolean'||threshold!==null&&(!Number.isFinite(threshold)||threshold<0||threshold>1))
  throw Error('制御値の範囲・変換を確認してください')
 let current,time
 return (value,now=performance.now())=>{
  if(value===null){time=current=undefined;return null}
  if(!Number.isFinite(value)||!Number.isFinite(now))throw Error('有限の数値を指定してください')
  let x=clamp((value-inputMin)/(inputMax-inputMin))
  if(deadZone){
   const offset=x*2-1
   x=.5+.5*Math.sign(offset)*Math.max(0,Math.abs(offset)-deadZone)/(1-deadZone)
  }
  x=clamp((invert?1-x:x)**curve*gain)
  if(smoothing&&time!==undefined&&now>=time)x=current+(x-current)*-Math.expm1(-(now-time)/smoothing)
  time=now;current=x
  if(threshold!==null)return x>=threshold
  const range=x*(max-min)
  return clamp(min+(step?Math.round(range/step)*step:range),min,max)
 }
}
function combine(mode,base,value,min=0,max=1){
 if(![base,value,min,max].every(Number.isFinite)||min>max)throw Error('合成範囲が不正です')
 switch(mode){
  case 'replace':return clamp(value,min,max)
  case 'add':return clamp(base+value,min,max)
  case 'multiply':return clamp(base*value,min,max)
  case 'min':return clamp(Math.min(base,value),min,max)
  case 'max':return clamp(Math.max(base,value),min,max)
  default:throw Error('合成方法が不正です')
 }
}
export const signals=Object.freeze({transform,combine})
