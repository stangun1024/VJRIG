'use strict'
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]');
 if(el?.matches('.pad')&&e.shiftKey){
  e.preventDefault();
  clearPad(el.closest('.deck').dataset.deck,+el.dataset.slot);
  return;
 }
 if(el)command(el.dataset.act,el.dataset.v,el,e);
 if(e.target===$('#modal')&&!full){let r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}
});
$('#modal').addEventListener('close',()=>{if(!$('#modal').open)full=null});
document.addEventListener('input',e=>{
 const t=e.target;
 if(t.id==='padDisplay')setPadMode(t.value==='images');
 if(t.id==='fade'){setMix(+t.value)}
 if(t.id==='fxColor')send('fx',{on:true,effect:t.value})
 if(t.id==='speed')vj.crossfade.setDuration(parseFloat(t.value)*1000)
 if(t.dataset.seek){
  const d=t.dataset.seek;if(!t.disabled)seek(d,+t.value)
 }
 if(t.dataset.rate)setTempo(t.dataset.rate,+t.value);
 if(t.dataset.range){
  const d=t.dataset.range
  const slider=$('#'+deckId(d)+' [data-rate]')
  slider.min=-t.value;slider.max=t.value
  setTempo(d,+slider.value)
 }
 if(t.id==='search'||t.id==='sort'){results();$('#results').scrollTop=0}
 if(t.dataset.fx){fx.on=true;fx[t.dataset.fx]=+t.value;t.style.setProperty('--pct',t.value/t.max*100+'%');t.parentElement.querySelector('output').textContent=t.value;applyFx(t.dataset.fx)}
});
document.addEventListener('dblclick',e=>{
 if(e.target.dataset.rate)setTempo(e.target.dataset.rate,0)
 const key=e.target.dataset.fx
 if(key){fx[key]=fxDefaults[key];drawKnobs();applyFx(key)}
})
document.addEventListener('keyup',e=>{if(e.key==='Shift')document.body.classList.remove('erase')});
window.addEventListener('blur',()=>document.body.classList.remove('erase'));
function searchField(){
 return vj.search()??($('#search')?.clientWidth?$('#search'):null)
}
function performanceKeys(){
 return vj.shortcuts({search:!!searchField(),cues:!!window.hotCue})
}
function performanceInputReady(){
 let el=(vj.focusedPanel()??document).activeElement
 while(el?.shadowRoot?.activeElement)el=el.shadowRoot.activeElement
 return page==='live'&&!$('#modal').open&&vj.inputReady()&&!el?.matches('input:not([type=range]),select,textarea')&&!el?.isContentEditable
}
function handlePerformanceKey(e){
 if(e.defaultPrevented||e.isComposing||e.repeat||e.altKey)return
 const path=e.composedPath(),el=path[0]
 if($('#newTitle')&&$('#modal').open&&e.key==='Enter'&&el.id==='newTitle'){e.preventDefault();command('createWorkspace');return}
 if(!vj.inputReady()||$('#modal').open&&!full||page!=='live'&&!full)return
 if(path.some(el=>el.classList?.contains('dk-tools')||el.classList?.contains('dk-dialog')))return
 if(e.key==='Escape'&&!full){vj.escapeTools();el.blur?.();return}
 if(el.matches?.('input,select,textarea')||el.isContentEditable)return
 if(e.key==='Shift')document.body.classList.add('erase')
 if(e.shiftKey&&el.matches?.('.pad')&&['Enter',' '].includes(e.key)){
  e.preventDefault();clearPad(el.closest('.deck').dataset.deck,+el.dataset.slot);return
 }
 if(['Enter',' '].includes(e.key)&&el.closest?.('button,[role=button],a')){
  if(e.key==='Enter'&&el.matches('[role=button]')){el.click();e.preventDefault()}
  return
 }
 const key=(e.ctrlKey||e.metaKey?'ctrl+':'')+e.key.toLowerCase()
 if(e.shiftKey||full&&!['o','q','w',' ','enter'].includes(key))return
 const op=performanceKeys().get(key)
 if(!op||op.action==='undoCue'&&!deletedCues.length)return
 e.preventDefault()
 command(full&&key==='o'?'close':op.action,op.value)
}
document.addEventListener('keydown',handlePerformanceKey)
document.addEventListener('dragstart',e=>{const el=e.target.closest('.asset');if(el)e.dataTransfer.setData('application/x-vj',el.dataset.v)});
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('drop',e=>{if(e.defaultPrevented)return;e.preventDefault();if(e.dataTransfer.files.length)ingest('drop',[...e.dataTransfer.files],e.target.closest('.deck')?.dataset.deck)});
$$('[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i));
const audioMixer=new MonitorPanel();
let phonesSave;
$('#phonesVolume').oninput=e=>audioMixer.volume(+e.target.value);
$('#phonesVolume').onchange=()=>save([]);
$('#workspace span').textContent=db.title;drawKnobs();mountDecks();change(page);updateStatus();
setInterval(()=>{$('time').textContent=new Date().toLocaleTimeString('ja-JP',{hour12:false})},1000);
$('#midi').hidden=!enabled('midi')
const master=document.createElement('canvas')
$('#programMix').append(master)
vj.previews(()=>{
 if(full)return {[full==='output'?'program':full]:$('#screen canvas')}
 if(page!=='live')return {}
 const classic=db.graph.ui==='standard'&&!db.graph.channels
 return Object.fromEntries([...(classic?[['program',master]]:[]),...D.map(d=>[d,$('#'+deckId(d)+' canvas')])].filter(([,el])=>el?.clientWidth))
})
vj.subscribe((next,previous)=>{
 const old=previous.deck
 deck=next.deck;fx=next.fx;mix=next.mix
 if(db.graph!==next.graph){
  const panelsChanged=vj.catalog.some(m=>m.kind==='panel'&&db.graph.disabled.includes(m.id)!==next.graph.disabled.includes(m.id))
  if(panelsChanged)return
  const oldLayout=db.graph
  const newLayout=next.graph
  db.graph=next.graph;D=db.graph.decks
  if(['inputs','decks','disabled','options','ui','mixer'].some(k=>JSON.stringify(oldLayout[k])!==JSON.stringify(newLayout[k]))){
   mountDecks();change(page);drawKnobs();updateMix()
   if(oldLayout.options?.mixer?.duration!==newLayout.options?.mixer?.duration)vj.crossfade.setDuration(Number(vj.settings('mixer').duration))
   if($('#speed'))$('#speed').value=(vj.crossfade.duration/1000).toFixed(1)+'s'
  }
 }
 if(next.audio!==previous.audio)audioMixer.sync(next.audio)
 $('#routing').classList.toggle('on',next.projecting||!!next.active.length)
 const routeTitle=next.active.includes('recorder')?'● REC · 外部出力':'外部出力'
 if($('#routing').textContent!==routeTitle)$('#routing').textContent=routeTitle
 if(D.some(d=>!deck[d]))return
 updateStatus()
 if((db.graph.ui!=='standard'||db.graph.channels)&&!document.querySelector('.deck[data-mounted]'))return
 let changed=previous.mix!==mix||previous.fx!==fx
 for(const d of D){
  const a=deck[d],b=old[d]
  if(!a||!b||!file(a.id))continue
  if(a.onAir!==b.onAir)changed=true
  if(!$('#'+deckId(d)))continue
  if(['id','playing','loop','lock'].some(k=>a[k]!==b[k]))drawDeck(d)
  else{
   if(a.rate!==b.rate||a.range!==b.range)drawRate(d)
   if(a.pos!==b.pos)drawTime(d)
  }
 }
 if(changed){
  updateMix()
  for(const el of document.querySelectorAll('#knobs [data-fx]')){
   const value=fx[el.dataset.fx]
   if(+el.value===value||document.activeElement===el)continue
   el.value=value;el.style.setProperty('--pct',value/el.max*100+'%')
   el.parentElement.querySelector('output').textContent=value
  }
 }
})
