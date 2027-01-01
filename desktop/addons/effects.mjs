import {fxSettings} from './sdk.mjs'

function draw(ctx,fx){
 if(!fx.on)return
 if(fx.mirror){ctx.translate(ctx.canvas.width,0);ctx.scale(-1,1)}
 const filters=[]
 if(fx.effect==='mono')filters.push('grayscale(1)')
 if(fx.effect==='sepia')filters.push('sepia(1)')
 if(fx.light!==100)filters.push('brightness('+fx.light+'%)')
 if(fx.sat!==100)filters.push('saturate('+fx.sat+'%)')
 if(fx.hue)filters.push('hue-rotate('+fx.hue+'deg)')
 if(fx.blur)filters.push('blur('+fx.blur+'px)')
 if(fx.invert)filters.push('invert(1)')
 if(filters.length)ctx.filter=filters.join(' ')
}
export function activate(){
 return {create(settings){
  const initial=fxSettings(settings,true)
  return ({target,inputs,liveValue})=>{
   draw(target,liveValue??initial)
   inputs.in.drawTo(target)
  }
 }}
}
