const buses=['Red','Green','Blue']
export const channelModel=vjTools.createChannelModel({
 title:'Three Bus CUT',buses,columns:16,initial:{selected:'Red'},channel:{gain:1}
})

// Take the frontmost deck on the selected bus. Use the same selection for audio.
export function activate(sdk){
 let active,volume=0
 return {
  configure(graph){
   const row=graph.channels.findLast(c=>c.bus===graph.mixState.selected)
   active=row?.deck
   volume=Math.min(1,Math.max(0,Number(row?.state.gain)||0))
  },
  value:0,
  mix(){throw Error('送出先をバスボタンで選んでください')},
  transition(){throw Error('送出先をバスボタンで選んでください')},
  advance(){},
  onAir(deck){return deck===active},
  gain(deck){return deck===active?volume:0},
  draw(ctx,inputs,read){
   if(active)sdk.paint(ctx,active,1,read)
   else {ctx.fillStyle='black';ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)}
  }
 }
}
