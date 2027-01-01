export function activate({sdk,links,signal,root}){
 const external=document.createElement('div')
 root.append(external)
 let off=[]
 sdk.board.subscribe('players',ids=>{
  off.forEach(fn=>fn())
  external.replaceChildren()
  external.hidden=!ids
  off=(ids??[]).map(id=>{
   const line=document.createElement('div'),tag=document.createElement('small'),value=document.createElement('strong')
   line.className='line';tag.textContent='PLAYER '+id;line.append(tag,value);external.append(line)
   return sdk.board.subscribe('player:'+id,x=>{
    if(!x)return
    const text=x.loaded===false?'未ロード':[x.title||x.trackId||'曲名不明',x.artist].filter(Boolean).join(' · ')
    const title=(x.onAir?'送出 ':'')+(x.playing?'▶ ':x.playing===false?'Ⅱ ':'')+text
    if(value.title!==title)value.textContent=value.title=title
    value.style.color=x.onAir?'#77e5be':''
   },signal)
  })
 },signal)
 const matrix=sdk.state.graph.channels||sdk.state.graph.ui==='matrix.six'?[['matrix','選択枠'],['matrix:logo','LOGO'],['matrix:fx','HOLD']]:[]
 for(const [key,label] of [['browser','素材選択'],...matrix,...sdk.state.graph.decks.map(d=>['deck:'+d,'DECK '+d.toUpperCase()])]){
  const line=document.createElement('div'),tag=document.createElement('small'),value=document.createElement('strong')
  line.className='line';line.append(tag,value);root.append(line)
  sdk.board.subscribe(key,x=>{
   if(key==='matrix:fx'){
    const names={mirror:'ミラー',invert:'反転',blur:'ブラー',kick:'ズーム'}
    const keys=Object.keys(x??{})
    line.hidden=!keys.length;tag.textContent=label
    value.textContent=keys.map(k=>names[k]??'L'+(Number(k.split('.')[1])+1)).join(' / ')
    return
   }
   if(key==='matrix:logo')line.hidden=!x?.assetId
   const file=x?.assetId?links.asset(x.assetId):null
   const cue=x?.cueName||file?.cues.find(c=>c.id===x?.cueId)?.name
   tag.textContent=key==='matrix'&&x?label+' L'+x.row+' / '+x.column:label
   const state=key==='matrix:logo'?(x?.onAir?'送出 ':'待機 '):x?.deck&&x.assetId?(x.onAir?'送出 ':'待機 ')+(x.playing&&x.rate?'▶ ':'Ⅱ '):''
   value.textContent=value.title=x?.assetId?state+'#'+x.assetId+' '+(cue?cue+' · ':'')+(x.name||file?.name||'参照なし'):'—'
   value.style.color=x?.onAir?'#77e5be':''
  },signal)
 }
}
