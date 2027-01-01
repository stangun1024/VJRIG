import {patchDialog,historyButtons} from './patch-dialog.mjs'
import {validateMapping} from './midi-map.mjs'
import {validateMappings} from './graph.mjs'

function pickControl(sdk,edit,notice){
 if(sdk.editing())return notice('先にページ編集を終了してください')
 const abort=new AbortController(),{signal}=abort
 const controls=[...document.querySelectorAll('.dk-widget')].flatMap(el=>[...el.shadowRoot.querySelectorAll('[data-control]')])
 controls.push(...document.querySelectorAll('[data-control]'))
 const paths=new Set(sdk.controls.list().map(c=>c.path))
 const highlighted=controls.filter(el=>paths.has(el.dataset.control)&&!el.disabled&&el.getClientRects().length)
 if(!highlighted.length)return notice('このページには選択可能な操作がありません。一覧から選んでください。')
 const banner=document.createElement('button')
 banner.className='mappingBanner';banner.textContent='MIDI MAP　枠内の操作を選択　·　Esc で終了'
 document.body.append(banner)
 for(const el of highlighted){
  const old=el.style.outline
  el.style.outline='2px solid '+(sdk.state.graph.mappings?.some(m=>m.path===el.dataset.control)?'#78efbe':'#85adff')
  signal.addEventListener('abort',()=>{el.style.outline=old})
 }
 signal.addEventListener('abort',()=>banner.remove())
 const stop=e=>{e.preventDefault();e.stopImmediatePropagation()}
 for(const type of ['pointerdown','mousedown','keydown','click'])window.addEventListener(type,e=>{
  stop(e)
  if(type==='keydown'&&e.key==='Escape')abort.abort()
  if(type!=='click')return
  const el=e.composedPath().find(node=>highlighted.includes(node))
  abort.abort()
  if(el)edit(el.dataset.control)
 },{capture:true,signal})
 window.addEventListener('blur',()=>abort.abort(),{signal})
}
export function editMidi(sdk,notice,path,index=-1,copy=false){
 try{validateMappings(sdk.state.graph)}catch(e){return notice(e.message+'　「診断」を開いてください')}
 const map=sdk.mapping,access=map.access
 const ui=patchDialog('MIDI MAP　操作とフィードバック','mappingEditor')
 const {dialog,select,number,button,submit,row,status,fields}=ui
 const list=sdk.state.graph.mappings??[],controls=sdk.controls.list()
 const saved=list[index],editing=saved&&!copy
 const again=(next=path,i=-1,clone=false)=>{dialog.close();editMidi(sdk,notice,next,i,clone)}
 historyButtons(ui,sdk,()=>again())
 if(saved?.path&&!controls.some(c=>c.path===saved.path))controls.push({path:saved.path,title:'未接続　'+saved.path})
 const choose=select('操作対象','target',controls.map(x=>[x.path,x.title]),path,true)
 const tools=document.createElement('div');tools.className='line wide';fields.append(tools)
 button(access?'接続を解除':'MIDI IN / OUT を接続',async()=>{
  if(access){sdk.clock.ports();map.disconnect()}
  else await map.connect()
  if(dialog.open)again(choose.value,index,copy)
 },tools)
 button('演奏画面から選ぶ',()=>{
  dialog.close();document.querySelector('nav [data-v=live]').click()
  pickControl(sdk,next=>editMidi(sdk,notice,next,index,copy),notice)
 },tools)
 const ports=which=>[['','なし'],...[...(access?.[which]?.values()??[])].filter(p=>p.state!=='disconnected').map(p=>[p.id,p.name||p.id])]
 const input=select('入力機器','input',ports('inputs'))
 if(input.options.length>1)input.selectedIndex=1
 const learn=button('信号を学習',()=>{
  if(!input.value)throw Error('入力機器を選択してください')
  learn.textContent='入力待ち…'
  map.learn(input.value,msg=>{code=msg.code;learn.textContent=code+'　再学習';conflict.replaceChildren()})
 },fields)
 let code=''
 input.onchange=()=>{map.cancel();code='';learn.textContent='信号を学習'}
 const mode=select('操作方法','mode',[]),shift=select('条件','shift',[['','通常'],['yes','SHIFT 中']])
 const min=number('出力下限 (%)','min',0,0,100),max=number('出力上限 (%)','max',100,0,100)
 const invert=select('入力の反転','invert',[['','なし'],['yes','反転']])
 const curve=number('カーブ','curve',1,.1,5,.1)
 const step=number('相対値の刻み (%)','step',1,.01,100,.01)
 function options(){
  const kind=controls.find(c=>c.path===choose.value)?.kind
  mode.replaceChildren()
  const entries=kind==='normalized'?[['value','絶対値・ベロシティ'],['relative','相対値（2の補数）']]:
   [...(kind==='boolean'?[['toggle','トグル'],['hold','ホールド'],['value','値を閾値で判定']]:[['press','押したとき']]),
    ['release','離したとき'],['long','長押し 500ms'],['double','2回押し 300ms']]
  for(const [v,label] of [...entries,['shift','SHIFT キー']])mode.add(new Option(label,v))
  update()
 }
 function update(){
  for(const el of [min,max,invert,curve])el.parentNode.hidden=mode.value!=='value'
  step.parentNode.hidden=mode.value!=='relative'
  shift.disabled=mode.value==='shift'
 }
 mode.onchange=update;choose.onchange=options;options()
 const output=select('出力機器（独立）','output',ports('outputs'),'',true)
 const type=select('送信形式','type',[['Note','Note On'],['CC','CC']])
 const ch=number('チャンネル','channel',1,1,16)
 const num=number('番号','number',36,0,127)
 const feedback=select('出力値','feedback',[['follow','状態・値に連動'],['gate','閾値で切替'],['fixed','固定値']])
 const off=number('OFF / 最小値','off',0,0,127),on=number('ON / 最大値','on',127,0,127)
 const threshold=number('出力閾値 (%)','threshold',50,0,100)
 output.onchange=()=>{for(const el of [type,ch,num,feedback,off,on,threshold])el.parentNode.hidden=!output.value}
 if(saved){
  const restore=(el,id)=>{
   if(id&&![...el.options].some(o=>o.value===id))el.add(new Option('未接続　'+id,id))
   el.value=id||''
  }
  restore(input,saved.input);restore(output,saved.output?.id)
  code=saved.code??''
  if(code)learn.textContent=code+'　再学習'
  if([...mode.options].some(o=>o.value===saved.mode))mode.value=saved.mode
  shift.value=saved.shift?'yes':''
  const t=saved.transform??{},o=saved.output
  min.value=Math.round((t.min??0)*100);max.value=Math.round((t.max??1)*100);curve.value=t.curve??1
  invert.value=t.invert?'yes':'';step.value=+(100*(saved.step??.01)).toFixed(2)
  if(o){
   type.value=o.type;ch.value=o.channel;num.value=o.number
   feedback.value=o.mode;off.value=o.off;on.value=o.on;threshold.value=Math.round(o.threshold*100)
  }
  update()
  button('新規に戻る',()=>again(choose.value),tools)
 }
 output.onchange()
 dialog.addEventListener('close',()=>map.cancel(),{once:true})
 const save=async rows=>{
  await sdk.flush()
  if(JSON.stringify(sdk.state.graph.mappings??[])!==JSON.stringify(list))throw Error('割り当てが変更されました。開き直してください')
  await sdk.edits.commit('MIDI MAP',{mappings:rows},['mappings'])
  if(dialog.open)again(choose.value)
 }
 status.textContent='新しい割り当ては従来のMIDI設定より優先します。演奏画面で有効です。'
 const conflict=document.createElement('div')
 conflict.className='line';status.after(conflict)
 ui.form.oninput=()=>conflict.replaceChildren()
 submit(editing?'変更を保存':copy?'複製を追加':'割り当てを追加',async()=>{
  const m={...saved,input:input.value,code,mode:mode.value,path:mode.value==='shift'?'':choose.value,
   shift:mode.value!=='shift'&&!!shift.value,step:+step.value/100,
   transform:{...saved?.transform,min:+min.value/100,max:+max.value/100,invert:!!invert.value,curve:+curve.value}}
  delete m.output
  if(output.value)m.output={id:output.value,type:type.value,channel:+ch.value,number:+num.value,
   on:+on.value,off:+off.value,mode:feedback.value,threshold:+threshold.value/100}
  if(!m.path&&m.output)throw Error('SHIFT キーは入力だけを指定してください')
  validateMapping(m)
  const same=x=>m.input&&x.input===m.input&&x.code===m.code&&(!!x.shift===m.shift||x.mode==='shift'||m.mode==='shift')
  const legacy=m.input&&sdk.legacyMidiConflict(m.input,m.code)
  const remaining=editing?list.filter((_,j)=>j!==index):list
  const matches=remaining.filter(same)
  const append=()=>save(editing?list.map((r,j)=>j===index?m:r):[...list,m])
  if(!matches.length&&!legacy)return append()
  status.textContent='競合　'+code+' は '+[...matches.map(r=>r.path||'SHIFT'),...legacy?['従来の設定']:[]].join('、')+' に割り当て済みです。'
  conflict.replaceChildren()
  button(legacy?'新設定を優先':'置換',()=>save([...remaining.filter(x=>!same(x)),m]),conflict)
  if(matches.length&&!legacy)button('両方に割り当て',append,conflict)
  button('キャンセル',()=>{conflict.replaceChildren();status.textContent='変更を取り消しました'},conflict)
 })
 if(list.length){
  const bar=document.createElement('div'),q=document.createElement('input')
  bar.className='line patchSearch'
  q.type='search';q.placeholder='操作名・信号・機器で検索';q.setAttribute('aria-label','割り当て検索')
  q.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
  bar.append(q);ui.list.before(bar)
  q.oninput=()=>{for(const line of ui.list.children)line.hidden=!line.textContent.toLowerCase().includes(q.value.trim().toLowerCase())}
  const disable=list.some(m=>!m.disabled)
  button(disable?'すべて無効':'すべて有効',()=>save(list.map(m=>({...m,disabled:disable}))),bar)
 }
 list.forEach((m,i)=>{
  const out=m.output
  const line=row((m.input?(access?.inputs.get(m.input)?.name||m.input)+' · '+(m.shift?'SHIFT + ':'')+m.code+' · '+m.mode+' → ':'')+
   (controls.find(c=>c.path===m.path)?.title||m.path||'SHIFT')+
   (out?' → '+(access?.outputs?.get(out.id)?.name||out.id)+' · '+out.type+' '+out.number+' CH'+out.channel:''))
  line.classList.toggle('muted',!!m.disabled)
  button(m.disabled?'有効化':'無効化',()=>save(list.map((r,j)=>i===j?{...r,disabled:!r.disabled}:r)),line)
  button('編集',()=>again(m.path||undefined,i),line)
  button('複製',()=>again(m.path||undefined,i,true),line)
  button('解除',()=>save(list.filter((_,j)=>j!==i)),line)
 })
}
