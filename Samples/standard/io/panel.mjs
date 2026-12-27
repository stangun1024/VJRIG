import {usesLocalInputs} from '../sdk.mjs'
export function activate({addon,root,sdk,links,settings,change,subscribe,signal}){
 const type=addon.slice(5),key=type==='camera'?type:type+'in'
 const active=id=>sdk.state.active.includes(id)
 function button(el,run){
  el.onclick=async()=>{
   el.disabled=true
   try{await run()}catch(e){links.notice(e.message)}
   finally{el.disabled=false}
  }
 }
 if(type!=='recorder'){
  const id='video.'+key
  root.innerHTML='<div class="line"><strong>IN</strong><select aria-label="入力機器"></select><button>機器更新</button><button>入力開始</button></div>'+
   '<div class="line">直接合成<input type="range" min="0" max="100" aria-label="直接合成の不透明度"><output></output></div><small>配線だけで使う場合は 0% に設定</small>'
  const [refresh,start]=root.querySelectorAll('button'),select=root.querySelector('select')
  const range=root.querySelector('input'),pct=root.querySelector('output')
  const run=(action,values)=>sdk.command(key,{action,...values})
  const selected=()=>active(id)?sdk.state.io[id].id:settings.source
  const load=async()=>{
   const sources=await run('list')
   if(signal.aborted)return
   select.replaceChildren(...sources.map(([value,name])=>new Option(name,value)))
   if(sources.some(([value])=>value===selected()))select.value=selected()
   else if(selected())select.add(new Option('前回の入力なし · 選択してください','',true,true),0)
   else if(!sources.length)select.add(new Option(type==='camera'?'既定のカメラ':'入力なし',''))
  }
  select.onchange=()=>change({source:select.value})
  button(refresh,load)
  button(start,async()=>{
   if(active(id))return run('stop')
   if(!select.value&&(type!=='camera'||settings.source))throw Error('機器更新で入力を選択してください')
   if(settings.source!==select.value)change({source:select.value})
   await run('start',{id:select.value,level:+range.value})
  })
  const {video}=sdk.state.graph
  const wired=usesLocalInputs(video)&&video.nodes.some(n=>n.addon===id&&video.links.some(l=>l.from==='node:'+n.id+'.out'))
  range.value=active(id)?sdk.state.io[id].level:settings.level??(wired?0:100)
  pct.textContent=range.value+'%'
  range.oninput=()=>{
   pct.textContent=range.value+'%'
   if(active(id))run('opacity',{level:+range.value}).catch(e=>links.notice(e.message))
  }
  range.onchange=()=>change({level:+range.value})
  function update(){
   select.disabled=active(id)
   const label=active(id)?'入力停止':'入力開始',state=root.querySelector('strong')
   const value=!active(id)?'IN':sdk.state.io[id].ready?'IN · 受信中':'IN · 待機中'
   if(start.textContent!==label)start.textContent=label
   if(state.textContent!==value)state.textContent=value
  }
  if(type==='camera')load().catch(e=>links.notice(e.message))
  else select.add(new Option(selected()||'機器更新で検索',selected()||''))
  subscribe(update);update()
 }
 if(type==='camera')return
 const recording=type==='recorder',id=type==='ndi'?'ndiout':type
 const line=document.createElement('div')
 line.className='line'
 line.innerHTML='<strong></strong><button></button>'
 root.append(line)
 const toggle=line.querySelector('button'),status=line.querySelector('strong')
 const rate=document.createElement('select')
 if(type==='spout'){
  rate.setAttribute('aria-label','Spout 送信上限')
  for(const n of [15,24,30])rate.add(new Option(n+' fps',n))
  rate.value=settings.fps??30
  rate.onchange=()=>change({fps:+rate.value})
  toggle.before(rate)
 }
 function update(){
  const s=sdk.state.io[id]
  if(type==='spout'){
   rate.disabled=active(id)
   const fps=+s?.fps||settings.fps||30
   if(+rate.value!==fps)rate.value=fps
   line.hidden=sdk.state.graph.disabled.includes(id)
  }
  const text=(recording?'REC':'OUT')+' · '+(active(id)?s?.label||'送信中':'停止中')
  const label=(recording?'録画':'送信')+(active(id)?'停止':'開始')
  if(status.textContent!==text)status.textContent=text
  if(toggle.textContent!==label)toggle.textContent=label
  toggle.classList.toggle('on',active(id))
 }
 button(toggle,()=>sdk.command(id,type==='spout'?{fps:+rate.value}:undefined))
 subscribe(update);update()
}
