export const templates={
 setup:{decks:3,mixer:'sample.three.mix',buses:['Red','Green','Blue']},
 defaults:()=>vjTools.leaf(vjTools.item('dock.program'))
}
export function activate(sdk){
 const {root}=sdk
 if(sdk.state.graph.mixer!==templates.setup.mixer){
  root.textContent='新規ワークスペースで Three Bus を選択してください。'
  return
 }
 root.style.cssText='display:flex;flex-direction:column;gap:6px;padding:10px;overflow:auto'
 const toolbar=document.createElement('div'),panels=document.createElement('div')
 panels.style.cssText='display:flex;gap:8px;flex:1;min-height:360px;overflow:auto'
 const assets=document.createElement('select'),status=document.createElement('span')
 assets.add(new Option('素材を選んで枠に登録',''))
 function refresh(){
  const id=assets.value
  assets.length=1
  for(const f of sdk.library.init().files)if(!f.offline&&!f.archived)assets.add(new Option(f.name,f.id))
  assets.value=id
 }
 refresh()
 root.append(toolbar,panels)
 let pending=false
 function button(parent,label,action){
  const el=document.createElement('button')
  el.textContent=label
  el.onclick=async()=>{
   if(pending||sdk.signal.aborted)return
   pending=true
   try{await action();update()}catch(e){sdk.notice(e.message)}finally{pending=false}
  }
  parent.append(el)
  return el
 }
 const takes=sdk.routingInfo(sdk.state.graph).buses.map(bus=>button(toolbar,bus,async()=>{
  const next=structuredClone(sdk.state.graph)
  next.mixState.selected=bus
  await sdk.configure(next)
 }))
 toolbar.append('　',assets,'　',status)
 const rows=sdk.state.graph.channels.map((channel,i)=>{
  const deck=sdk.mountPanel('deck',panels,{deck:channel.deck})
  deck.style.cssText='flex:1;min-width:310px;--d:#77e5be;--slots:4'
  const line=document.createElement('div')
  line.style.cssText='display:grid;grid-template-columns:100px repeat(16,minmax(30px,1fr));gap:4px'
  line.append(channel.deck.toUpperCase()+' / '+channel.bus)
  root.append(line)
  return channel.slots.map((_,j)=>button(line,String(j+1),async()=>{
   const slots=sdk.state.graph.channels.map(c=>c.slots.slice())
   if(assets.value){
    slots[i][j]=Number(assets.value)
    await sdk.saveGrid({slots})
    assets.value=''
   }else if(slots[i][j]){
    await sdk.command('load',{assetId:slots[i][j]},channel.deck)
   }
  }))
 })
 function update(){
  const {mixState,channels}=sdk.state.graph
  status.textContent='送出 '+mixState.selected
  for(const el of takes)el.classList.toggle('on',el.textContent===mixState.selected)
  rows.forEach((row,i)=>row.forEach((el,j)=>{
   const slot=channels[i].slots[j]
   el.textContent=(slot?'● ':'')+(j+1)
   el.title=slot?'クリックでロード':'空き枠'
  }))
 }
 update()
 return {refresh}
}
