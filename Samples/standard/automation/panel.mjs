import {triggerSource} from './runtime.mjs'
const titles={macro:'Macro',step:'Sequencer',ramp:'Timeline'}
export function activate({root,id,settings,change,links,sdk,signal}){
 id=settings.instance??id
 const owner=sdk.modules.acquire('automation:'+id,settings)
 const {service}=owner,{path}=service
 settings=owner.settings
 root.classList.add('automation')
 root.innerHTML='<div class="line"><input aria-label="演出名" maxlength="36" type="text"><button>実行</button><button>停止</button><small>待機</small></div>'+
  '<div class="line">Trigger<select aria-label="トリガー"><option value="manual">ボタン / MIDI / OSC</option><option value="beat">Beat Generator</option><option value="signal">任意の信号</option></select><label>signal:<input aria-label="信号名" maxlength="64" placeholder="example.bass" size="14"></label><label>しきい値 <input aria-label="しきい値" type="number" min="1" max="100"> %</label><button>信号待ち</button></div>'+
  '<div class="steps"></div><div class="line"><button>＋ Macro</button><button>＋ Sequencer</button><button>＋ Timeline</button></div><small></small>'
 const [name,signalName,threshold]=root.querySelectorAll('input'),source=root.querySelector('select')
 const [run,stop,arm,...add]=root.querySelectorAll('button'),status=root.querySelector('small')
 const list=root.querySelector('.steps')
 const rows=[]
 run.dataset.control=path
 root.lastElementChild.textContent=path
 function save(){
   const patch={name:name.value,trigger:source.value,signalName:signalName.value.trim(),threshold:+threshold.value,length:rows.length}
  rows.forEach((row,i)=>patch['row'+i]=JSON.stringify(row))
  for(let i=rows.length;i<settings.length&&i<32;i++)patch['row'+i]=''
  owner.update(patch);change(patch)
 }
 function triggerUI(){
  arm.hidden=source.value==='manual'
  threshold.parentElement.hidden=signalName.parentElement.hidden=source.value!=='signal'
 }
 name.onchange=source.onchange=signalName.onchange=threshold.onchange=save
 stop.onclick=service.stop
 run.onclick=()=>{try{service.start()}catch(e){links.notice(e.message)}}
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
    el.onchange=()=>{update(el.value);save();draw()}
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
   if(row.type==='step'){
    number('at','開始拍');number('every','間隔',1,.25);number('count','回数',1,1,128,1)
   }
   const remove=document.createElement('button')
   remove.textContent='削除';remove.onclick=()=>{rows.splice(i,1);save();draw()}
   line.append(remove);list.append(line)
  })
  add.forEach(b=>b.disabled=rows.length>=32)
 }
 function refresh(config){
  run.disabled=service.progress!==null
  status.textContent=service.progress===null?'待機':service.progress.toFixed(1)+' 拍'
  arm.classList.toggle('on',service.armed);arm.textContent=service.armed?'待受解除':'信号待ち'
  if(!config)return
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
  draw();triggerUI()
 }
 add.forEach((btn,i)=>btn.onclick=()=>{
  rows.push({type:Object.keys(titles)[i],path:'',value:1,at:0,from:0,duration:4,every:1,count:1})
  save();draw()
 })
 owner.bind(refresh,signal);refresh(true)
}

export {automation as serviceFactory} from './runtime.mjs'
