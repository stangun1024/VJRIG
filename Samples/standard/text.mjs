export function activate(){
 return {draw(ctx,{caption,x=960,y=964,size=72,opacity=90}){
  ctx.globalAlpha=opacity/100
  ctx.font='bold '+size+'px sans-serif'
  ctx.textAlign='center'
  ctx.fillStyle='white';ctx.shadowColor='black';ctx.shadowBlur=10
  ctx.fillText(caption,x,y,1800)
 }}
}
