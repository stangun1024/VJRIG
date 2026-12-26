export function activate(){
 return {
  draw(ctx,{x,y,width,height,opacity},frame,image){
   if(!image||!(opacity>0&&opacity<=100))return
   const w=image.videoWidth||image.naturalWidth||image.width,h=image.videoHeight||image.naturalHeight||image.height
   const scale=Math.min(width/w,height/h)
   ctx.globalAlpha=opacity/100
   ctx.drawImage(image,x+(width-w*scale)/2,y+(height-h*scale)/2,w*scale,h*scale)
  },
  create({amount=50}){
   if(!Number.isFinite(amount)||amount<0||amount>100)throw Error('映像処理の設定が不正です')
   return ({target,inputs,liveValue})=>{
    target.filter='none'
    inputs.in.drawTo(target)
    target.globalAlpha=(liveValue??amount)/100
    inputs.over.drawTo(target)
   }
  }
 }
}
