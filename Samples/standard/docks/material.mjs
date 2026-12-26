// Read-only source selection for panels that can also follow a non-playing asset.
export function material(ctx,render){
 const {sdk,root,signal,links}=ctx
 const select=root.querySelector('select')
 const options=[['browser','素材選択'],...ctx.browsers.map(b=>['browser:'+b.id,b.title]),
  ...(ctx.matrix?[['matrix','選択枠']]:[]),...sdk.state.graph.decks.map(d=>['deck:'+d,'DECK '+d.toUpperCase()])]
 for(const [key,title] of options)select.add(new Option(title,key))
 select.value=ctx.settings.source??'browser'
 let off
 const read=()=>sdk.board.read(select.value)
 function draw(){
  const value=read(),asset=value?.assetId?links.asset(value.assetId):null
  render(asset,value?.cueId??null)
 }
 function bind(){
  off?.()
  off=sdk.board.subscribe(select.value,draw,signal)
 }
 select.onchange=()=>{ctx.change({source:select.value});bind()}
 bind()
 return {refresh:draw}
}
