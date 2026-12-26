export function activate({root,sdk,addon,signal,change,settings,links,subscribe}){
 const key=addon.slice(5),osc=key==='osc',controls=sdk.controls
 const token=crypto.randomUUID()
 const request=(op,arg)=>sdk.library.device(key,token,op,arg)
 const report=e=>links.notice(e.message)
 const info=document.createElement('small'),toggle=document.createElement('button')
 let connected=false,keys=[],session
 const colors=new Map()
 function update(){
  toggle.textContent=connected?'切断':'接続'
  toggle.classList.toggle('on',connected)
  for(const el of root.querySelectorAll('.config input,.config select,.config button'))el.disabled=connected
  if(!connected)info.textContent='未接続'
 }
 function stop(){
  connected=false
  session?.abort();colors.clear()
  return request('stop').catch(report)
 }
 const off=sdk.library.onDevice((id,event,data)=>{
  if(token!==id)return
  if(event==='error'){stop();update();links.notice(data);return}
  if(!connected||!sdk.inputReady())return
  const {path,value}=osc?data:{path:settings['key'+data]}
  const kind=path&&controls.kind(path)
  if(!kind)return
  info.textContent='IN · '+path
  if(kind==='trigger'){
   if(value!==0)controls.dispatch(path).catch(report)
  }else if(!osc)controls.toggle(path).catch(report)
  else if(value!=null)controls.dispatch(path,kind==='boolean'?value>=.5:value).catch(report)
 })
 signal.addEventListener('abort',()=>{off();stop()},{once:true})
 let start
 if(osc){
  root.innerHTML='<div class="line config">相手 IPv4<input aria-label="相手 IPv4" type="text"></div>'+
   '<div class="line config">IN<input aria-label="OSC IN" type="number">OUT<input aria-label="OSC OUT" type="number"></div>'+
   '<small>0 で片方向を停止 · LAN は信頼できる端末のみ</small>'
  const [peer,input,output]=root.querySelectorAll('input')
  peer.value=settings.peer??'127.0.0.1';input.value=settings.input??9000;output.value=settings.output??9001
  start=async()=>{
   const config={peer:peer.value.trim(),input:+input.value,output:+output.value}
   await request('start',config)
   if(signal.aborted)return
   change(config)
   if(config.output){
    const paths=['mixer/crossfade',...['black','on','mirror','invert','light','sat','hue','blur'].map(k=>'fx/'+k)]
    for(const d of sdk.state.graph.decks)for(const k of ['playing','loop','onAir'])paths.push('deck/'+d+'/'+k)
    for(const k of paths){
     const path='/vj/state/'+k
     controls.subscribe(path,value=>{
      if(connected)request('send',{path,value}).catch(report)
     },session.signal)
    }
   }
   info.textContent='接続中 · '+config.peer
  }
 }else{
  root.innerHTML='<div class="line config"><select aria-label="Stream Deck"></select><button>機器更新</button></div><div class="line"><select aria-label="キー番号"></select><select aria-label="キー操作"></select></div>'
  const [device,index,target]=root.querySelectorAll('select')
  const load=async()=>{
   const items=await request('list')
   device.replaceChildren(...items.map(([path,name])=>new Option(name,path)))
   if(!items.length)device.add(new Option('未検出',''))
  }
  root.querySelector('button').onclick=()=>load().catch(report)
  load().catch(report)
  function choices(){
   const options=controls.list().filter(x=>x.kind!=='normalized')
   target.replaceChildren(new Option('割り当てなし',''),...options.map(x=>new Option(x.title,x.path)))
   target.value=settings['key'+index.value]??''
  }
  function setKeys(items){
   keys=items
   index.replaceChildren(...items.map(k=>new Option('キー '+(k+1),k)))
   choices()
  }
  setKeys(Array.from({length:15},(_,i)=>i))
  index.onchange=choices;target.onfocus=choices
  target.onchange=()=>change({['key'+index.value]:target.value})
  subscribe(()=>{
   if(!connected)return
   for(const index of keys){
    const path=settings['key'+index]
    const on=!!path&&!!controls.read(path)
    if(colors.get(index)===on)continue
    colors.set(index,on)
    request('color',{index,on}).catch(report)
   }
  })
  start=async()=>{
   if(!device.value)throw Error('Stream Deck を選択してください')
   setKeys(await request('start',device.value))
   info.textContent='接続中 · '+keys.length+' キー'
  }
 }
 toggle.onclick=async()=>{
  toggle.disabled=true
  try{
   if(connected)await stop()
   else{
    session=new AbortController()
    await start()
    connected=!signal.aborted
   }
  }catch(e){await stop();report(e)}
  finally{toggle.disabled=false;update()}
 }
 const row=document.createElement('div')
 row.className='line'
 row.append(toggle,info);root.append(row);update()
 return {keepRunning:()=>connected}
}
