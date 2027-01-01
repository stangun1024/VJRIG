module.exports=function createDeck(emit,driver=()=>require('@elgato-stream-deck/node')){
 let current
 async function stop(){
  const s=current
  current=null
  if(!s?.deck)return
  s.deck.removeAllListeners('down')
  try{await s.deck.clearPanel()}finally{await s.deck.close()}
 }
 async function action(token,op,arg){
  if(op==='list')return (await driver().listStreamDecks()).map(d=>[d.path,d.modelInfo.name+' '+(d.serialNumber??'')])
  if(op==='start'){
   if(current)throw Error('Stream Deck は接続中です')
   const s=current={token}
   try{
    const devices=await driver().listStreamDecks()
    if(!devices.some(d=>d.path===arg))throw Error('機器が見つかりません')
    const deck=await driver().openStreamDeck(arg)
    if(current!==s){await deck.close();return []}
    s.deck=deck
    s.buttons=deck.modelInfo.controls.filter(c=>c.type==='button')
    deck.on('error',e=>{
     if(current!==s)return
     stop().catch(()=>{})
     emit(token,'error',String(e))
    })
    deck.on('down',key=>{
     if(current===s&&key.type==='button')emit(token,'key',key.index)
    })
    return s.buttons.map(b=>b.index)
   }catch(e){if(current===s)await stop();throw e}
  }
  if(!current||current.token!==token)return
  if(op==='stop')return stop()
  if(op==='color'){
   const {index,on}=arg
   const key=current.buttons?.find(b=>b.index===index)
   if(key&&key.feedbackType!=='none')await current.deck.fillKeyColor(index,...(on?[20,185,128]:[40,53,90]))
  }
 }
 return {action,stop}
}
