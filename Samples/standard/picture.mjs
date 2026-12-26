export function activate({source}){
 return {
  onAir(d,settings){return settings.deck===d&&settings.opacity!==0},
  draw(ctx,{deck,x=1248,y=36,width=636,height=358,opacity=100},frame,el=source(deck)){
   if(!el||el.readyState<2)return
   ctx.globalAlpha=opacity/100
   ctx.drawImage(el,x,y,width,height)
  }
 }
}
