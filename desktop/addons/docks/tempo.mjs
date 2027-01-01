export function activate(ctx){
 const {root,sdk,links,signal}=ctx,clock=sdk.clock
 root.innerHTML='<div class="line"><strong style="font-size:22px"></strong><small></small></div>'+
  '<div class="line"><button data-control="/vj/cmd/plugin/tempo/tap">TAP</button><input aria-label="BPM" type="number" step=".1" min="20" max="300" style="width:70px;color:inherit;background:#101218"><button>適用</button><button>保存</button></div>'+
  '<div class="line"><button>MIDI 接続</button><select aria-label="Clock IN"></select><select aria-label="Clock OUT"></select><button>同期を適用</button></div>'+
  '<small>4拍子 · MIDI Clock はテンポ同期のみ。入出力を循環させないでください。</small>'
 const [tap,set,save,connect,apply]=root.querySelectorAll('button')
 const [from,to]=root.querySelectorAll('select'),bpm=root.querySelector('input')
 const label=root.querySelector('strong'),state=root.querySelector('small')
 const beats=document.createElement('div')
 beats.style.cssText='display:flex;gap:4px;margin:4px 0'
 const marks=Array.from({length:4},()=>{
  const el=document.createElement('i')
  el.style.cssText='height:4px;flex:1;border-radius:2px'
  beats.append(el);return el
 })
 label.parentElement.after(beats)
 let key
 function refresh(){
  const s=clock.read(),m=sdk.mapping.access
  label.textContent=s.bpm.toFixed(1)+' BPM'
  const sync=s.synced?'同期 · 揺れ '+s.jitterMs.toFixed(1)+' ms':s.ageMs===null?'信号待ち':s.ageMs>=1000?'同期断 · BPM保持':'計測中 '+s.pulses+'/24'
  state.textContent=s.bar+' 小節 '+s.beatInBar+' 拍　'+(s.input?sync:'内部')+(s.output?' · OUT':'')
  state.style.color=s.input&&!s.synced?'#eabd78':''
  marks.forEach((el,i)=>el.style.background=i===s.beatInBar-1?'#64e7b1':'#465364')
  if(!bpm.matches(':focus'))bpm.value=s.bpm
  tap.disabled=set.disabled=bpm.disabled=!!s.input
  connect.textContent=m?'機器更新':'MIDI 接続'
  const signature=JSON.stringify([s.input,s.output,!!m,...[...m?.inputs.values()??[],...m?.outputs?.values()??[]].map(p=>[p.id,p.state])])
  if(signature!==key){
   key=signature
   for(const [el,ports,value,prefix] of [[from,m?.inputs,s.input,'IN'],[to,m?.outputs,s.output,'OUT']]){
    el.replaceChildren(new Option(prefix==='IN'?'内部テンポ':'OUT 停止',''))
    for(const p of ports?.values()??[])if(p.state!=='disconnected')el.add(new Option(prefix+' · '+(p.name||p.id),p.id))
    el.value=value
   }
  }
 }
 const run=fn=>async()=>{try{await fn();refresh()}catch(e){links.notice(e.message)}}
 tap.onclick=run(()=>clock.tap())
 set.onclick=run(()=>clock.set(+bpm.value))
 bpm.onchange=set.onclick
 save.onclick=run(async()=>{
  await sdk.flush()
  await sdk.edits.commit('初期BPM',{tempo:{bpm:clock.read().bpm}},['tempo'])
  links.notice('初期BPMを保存しました')
 })
 connect.onclick=run(async()=>{await sdk.mapping.connect();key=null})
 apply.onclick=run(()=>clock.ports(from.value,to.value))
 refresh()
 const timer=setInterval(refresh,125)
 signal.addEventListener('abort',()=>clearInterval(timer))
}
