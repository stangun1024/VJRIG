export function activate(){
 return {
  draw(ctx,{x,y,width,height,opacity,fit},frame,image){
   if(!image||!(opacity>0&&opacity<=100))return
   ctx.globalAlpha=opacity/100
   if(fit==='stretch')return ctx.drawImage(image,x,y,width,height)
   const w=image.videoWidth||image.naturalWidth||image.width,h=image.videoHeight||image.naturalHeight||image.height
   const scale=Math.min(width/w,height/h)
   ctx.drawImage(image,x+(width-w*scale)/2,y+(height-h*scale)/2,w*scale,h*scale)
  },
  create({amount=50,slots},id,{mix}={}){
   if(mix)return ({target:ctx,inputs})=>{
    const {width:w,height:h}=ctx.canvas
    const ab=mix.ab
    const p=ab?mix.amount()/100:0
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h)
    for(const [i,s] of slots.entries()){
     const r=mix.strip(i)
     const alpha=(r?.alpha??1)*s.opacity/100*(ab?(i?p:1-p):1)
     if(!alpha)continue
     ctx.save()
     try{
      ctx.globalAlpha=alpha
      ctx.globalCompositeOperation=ab?'lighter':s.blend==='source-over'?r?.blend??s.blend:s.blend
      ctx.filter=r?.filter||'none'
      const z=(r?.zoom??100)/100
      ctx.translate(w/2,h/2)
      ctx.scale(r?.mirror?-z:z,z)
      inputs[s.key].drawTo(ctx,-w/2,-h/2,w,h)
     }finally{ctx.restore()}
    }
   }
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
