import {automationPaths,triggerSource} from './runtime.mjs'
import {span} from './player.mjs'
const titles={macro:'Macro',step:'Sequencer',ramp:'Timeline'}

function holdButton(button,service,notice,signal){
 let key
 function press(input){
  if(key!=null||service.gated)return
  try{service.setGate(true);if(service.gated)key=input}catch(e){notice(e.message)}
 }
 function release(){
  if(key!=null)service.setGate(false)
  key=null
 }
 button.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return
  button.setPointerCapture(e.pointerId)
  press(e.pointerId)
 }
 button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
  if(key===e.pointerId)release()
 }
 button.onkeydown=e=>{
  if(e.key!==' '&&e.key!=='Enter')return
  e.preventDefault()
  if(!e.repeat)press(e.key)
 }
 button.onkeyup=e=>{if(key===e.key)release()}
 button.onblur=()=>{if(typeof key==='string')release()}
 window.addEventListener('blur',release,{signal})
 signal.addEventListener('abort',release,{once:true})
}

function overview(box,rows,labels,bpm){
 const {beats,seconds}=span(rows)
 const length=Math.max(beats,seconds*bpm/60)
 const width=length||1
 const scale=t=>100*t/width
 box.replaceChildren()
 box.hidden=!rows.length
 const track=(title,unit)=>{
  const name=document.createElement('span'),lane=document.createElement('div')
  name.textContent=title;name.title=title
  lane.className='lane'
  if(unit)lane.title=unit
  box.append(name,lane)
  return lane
 }
 const ruler=track(bpm.toFixed(1)+' BPM')
 ruler.classList.add('ruler')
 const interval=Math.max(1,2**Math.ceil(Math.log2(width/8)))
 box.style.setProperty('--grid',scale(interval)+'%')
 for(let t=0;t<width*.85;t+=interval){
  const mark=document.createElement('span')
  mark.textContent=t;mark.style.left=scale(t)+'%';ruler.append(mark)
 }
 const end=document.createElement('b')
 end.textContent=length?'↻ '+Number(length.toFixed(2))+' 拍':'単発'
 ruler.append(end)
 const lanes=rows.map((row,i)=>{
  const lane=track(labels[i]+(row.seconds?' · '+row.duration+' 秒':''),titles[row.type])
  const unit=row.seconds?bpm/60:1
  if(row.type==='ramp'){
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
   const line=document.createElementNS(svg.namespaceURI,'line')
   svg.setAttribute('viewBox','0 0 100 20')
   svg.setAttribute('preserveAspectRatio','none')
   for(const [k,v] of Object.entries({x1:scale(row.at*unit),x2:scale((row.at+row.duration)*unit),y1:18-row.from*16,y2:18-row.value*16}))
    line.setAttribute(k,v)
   svg.append(line);lane.append(svg)
   lane.title+=' · '+row.duration+(row.seconds?' 秒':' 拍')
  }else{
   const count=row.type==='macro'?1:Math.min(128,row.count)
   for(let n=0;n<count;n++){
    const mark=document.createElement('i')
    if(row.type==='macro')mark.className='macro'
    mark.style.left=scale(row.type==='macro'?0:row.at+n*row.every)+'%'
    lane.append(mark)
   }
  }
  return lane
 })
 return frame=>{
  const playing=frame?.beats!=null
  box.classList.toggle('playing',playing)
  if(!playing)return
  box.style.setProperty('--playhead',Math.min(100,scale(frame.beats))+'%')
  rows.forEach((row,i)=>{
   const t=(row.seconds?frame.seconds:frame.beats)-row.at
   const active=row.type==='ramp'?t>=0&&t<=row.duration:row.type==='macro'?frame.beats<.18:
    t>=0&&t<row.count*row.every&&t%row.every<.18
   lanes[i].classList.toggle('active',active)
  })
 }
}

export function activate({root,id,settings,change,links,sdk,signal}){
 id=settings.instance??id
 const owner=sdk.modules.acquire('automation:'+id,settings)
 const {service}=owner,{path,gatePath}=automationPaths(id)
 settings=owner.settings
 root.classList.add('automation')
 root.innerHTML=`
  <div class="playback">
   <div class="line"><input aria-label="演出名" maxlength="36" type="text"><small class="status"></small><button>停止</button></div>
   <div class="line"><span>Trigger</span><button title="単発で実行。値は維持します">実行</button>
    <select aria-label="再生モード"><option value="once">One Shot</option><option value="restart">Retrigger</option></select>
    <span>Gate</span><button title="押している間だけ ON">Hold</button><button title="押すたびに ON / OFF">Toggle</button>
    <label>開始 <select aria-label="開始タイミング"><option value="0">即時</option><option value="1">次の拍頭</option><option value="4">次の小節頭</option></select></label>
   </div>
  </div>
  <div class="score" aria-label="演出の時間軸"></div>
  <div class="line">入力<select aria-label="トリガー"><option value="manual">ボタン / MIDI / OSC</option><option value="beat">Beat Generator</option><option value="signal">任意の信号</option></select>
   <select aria-label="信号の動作"><option value="trigger">Trigger</option><option value="gate">Gate</option></select>
   <label>signal:<input aria-label="信号名" maxlength="64" placeholder="example.bass" size="14"></label>
   <label>しきい値 <input aria-label="しきい値" type="number" min="1" max="100"> %</label><button>信号待ち</button>
  </div>
  <div class="steps"></div><div class="line"><button>＋ Macro</button><button>＋ Sequencer</button><button>＋ Timeline</button></div>
  <details><summary>MIDI MAP・OSC の操作先</summary><small></small></details>`
 const [name,signalName,threshold]=root.querySelectorAll('input')
 const [mode,quantize,source,signalMode]=root.querySelectorAll('select')
 const [stop,run,hold,toggle,arm,...add]=root.querySelectorAll('button')
 const status=root.querySelector('.status'),score=root.querySelector('.score')
 const list=root.querySelector('.steps'),rows=[]
 run.dataset.control=path
 hold.dataset.control=toggle.dataset.control=gatePath
 root.querySelector('details small').textContent='Trigger　'+path+'\nGate　'+gatePath
 function save(){
  const patch={name:name.value,trigger:source.value,signalName:signalName.value.trim(),threshold:+threshold.value,
   quantize:+quantize.value,retrigger:mode.value==='restart',signalMode:signalMode.value,length:rows.length}
  rows.forEach((row,i)=>patch['row'+i]=JSON.stringify(row))
  for(let i=rows.length;i<settings.length&&i<32;i++)patch['row'+i]=''
  owner.update(patch);change(patch)
 }
 function triggerUI(){
  arm.hidden=signalMode.hidden=source.value==='manual'
  threshold.parentElement.hidden=signalName.parentElement.hidden=source.value!=='signal'
 }
 name.onchange=source.onchange=signalName.onchange=threshold.onchange=save
 mode.onchange=quantize.onchange=signalMode.onchange=save
 stop.onclick=service.stop
 run.onclick=()=>{try{service.start()}catch(e){links.notice(e.message)}}
 holdButton(hold,service,links.notice,signal)
 toggle.onclick=()=>{try{service.setGate(!service.gated)}catch(e){links.notice(e.message)}}
 arm.onclick=()=>{
  if(!service.armed&&source.value==='signal'&&(!threshold.checkValidity()||!threshold.value))return links.notice('しきい値は1〜100%です')
  try{service.arm()}catch(e){links.notice(e.message)}
 }
 function draw(){
  list.replaceChildren()
  rows.forEach((row,i)=>{
   const line=document.createElement('div')
   line.className='line'
   const header=document.createElement('strong')
   header.textContent=titles[row.type]
   line.append(header)
   const select=(label,options,value,update)=>{
    const el=document.createElement('select')
    el.setAttribute('aria-label',label)
    for(const [id,title] of options)el.add(new Option(title,id))
    el.value=value
    el.onchange=()=>{update(el.value);save()}
    line.append(el)
   }
   function number(key,label,mult=1,min=0,max=4096,step='any'){
    const group=document.createElement('label'),el=document.createElement('input')
    group.textContent=label+' '
    Object.assign(el,{type:'number',min,max,step,value:Math.round(row[key]*mult*1000)/1000,required:true})
    el.setAttribute('aria-label',label)
    el.onchange=()=>{
     if(!el.checkValidity()){el.value=row[key]*mult;return}
     row[key]=+el.value/mult;save()
    }
    group.append(el);line.append(group)
   }
   const targets=sdk.controls.list().filter(x=>!x.path.includes('/plugin/automation/')&&(row.type!=='ramp'||x.kind==='normalized'))
   select('操作先',[['','操作を選択'],...targets.map(x=>[x.path,x.title])],row.path,v=>{
    row.path=v;row.value=sdk.controls.kind(v)==='boolean'?true:1
   })
   const kind=sdk.controls.kind(row.path)
   if(row.type==='ramp'){
    select('時間単位',[['beats','拍'],['seconds','秒']],row.seconds?'seconds':'beats',v=>row.seconds=v==='seconds')
    number('at','開始');number('duration','長さ',1,.05);number('from','始点 %',100,0,100)
   }
   if(kind==='normalized')number('value',row.type==='ramp'?'終点 %':'値 %',100,0,100)
   if(kind==='boolean')select('値',[['on','ON'],['off','OFF']],row.value?'on':'off',v=>row.value=v==='on')
   if(row.type==='macro'&&kind!=='trigger'){
    const label=document.createElement('label'),restore=document.createElement('input')
    restore.type='checkbox';restore.checked=row.restore===true
    restore.onchange=()=>{row.restore=restore.checked;save()}
    label.className='restore'
    label.title='Gate OFF で復元します。Trigger の実行では値を維持します。'
    label.append(restore,'ボタンリリース時に元の値へ戻す（Gate OFF）')
    line.append(label)
   }
   if(row.type==='step'){
    number('at','開始拍');number('every','間隔',1,.25);number('count','回数',1,1,128,1)
   }
   const remove=document.createElement('button')
   remove.textContent='削除';remove.onclick=()=>{rows.splice(i,1);save()}
   line.append(remove);list.append(line)
  })
  add.forEach(b=>b.disabled=rows.length>=32)
 }
 let showPosition,tempo
 function redraw(){
  tempo=sdk.clock.read().bpm
  const labels=Array.from(list.querySelectorAll('[aria-label="操作先"]'),el=>el.selectedOptions[0]?.textContent??'未設定')
  showPosition=overview(score,rows,labels,tempo)
 }
 function refresh(config){
  const {frame,gated,armed}=service
  run.disabled=gated||!!frame&&!settings.retrigger
  toggle.classList.toggle('on',gated)
  toggle.setAttribute('aria-pressed',String(gated))
  arm.classList.toggle('on',armed);arm.textContent=armed?'待受解除':'信号待ち'
  const state=frame?.beats!=null?(gated?'↻ '+frame.cycle+' 周目':'▶ 再生中')+' · '+frame.beats.toFixed(1)+' 拍':
   gated?'Gate ON':armed?'◎ 信号待ち':'■ 停止'
  const text=frame?.remaining!=null?(frame.beats!=null?state+' / 再開':'開始待ち')+' 残り '+frame.remaining.toFixed(1)+' 拍':state
  if(status.textContent!==text)status.textContent=text
  status.classList.toggle('active',!!frame||gated)
  if(!config){
   if(frame&&frame.bpm!==tempo)redraw()
   showPosition?.(frame)
   return
  }
  mode.value=settings.retrigger?'restart':'once'
  quantize.value=String(settings.quantize??0)
  signalMode.value=settings.signalMode??'trigger'
  name.value=settings.name||'演出 '+id.slice(0,4)
  const trigger=triggerSource(settings)
  source.value=trigger.mode;signalName.value=trigger.name;threshold.value=settings.threshold??50
  rows.length=0
  for(let i=0;i<settings.length&&i<32;i++){
  try{
   const row=JSON.parse(settings['row'+i])
   if(!Object.hasOwn(titles,row.type)||typeof row.path!=='string')throw Error()
   rows.push(row)
  }catch{links.notice('Automation の行を復元できません　'+(i+1))}
 }
  draw();triggerUI();redraw();showPosition(frame)
 }
 add.forEach((btn,i)=>btn.onclick=()=>{
  const type=Object.keys(titles)[i]
  rows.push({type,path:'',value:1,at:0,from:0,duration:4,every:1,count:1,...(type==='macro'?{restore:true}:{})})
  save()
 })
 owner.bind(refresh,signal);refresh(true)
 sdk.clock.subscribe(s=>{if(s.bpm!==tempo){redraw();showPosition(service.frame)}},signal)
}

export {automation as serviceFactory} from './runtime.mjs'
