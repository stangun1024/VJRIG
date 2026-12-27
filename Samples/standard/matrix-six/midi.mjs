import {esc,num} from './view.mjs'
import {effects} from './live.mjs'


export function midiControls({bindings,save,act,notify,dialog,body,indices,columns,sdk,live}){
 let access,port,learn,unwatch,unlisten
 sdk.signal.addEventListener('abort',()=>{
  unwatch?.();unlisten?.()
 })
 const held=new Set()
 const momentary=new Set()
 function release(id){
  if(momentary.delete(id))live.press(id,null)
  held.delete(id)
 }
 const common=[['master','MASTER'],['black','暗転'],...columns.map(j=>['col.'+j,'列 '+num(j+1)]),
  ['logo.show','選択ロゴを送出'],['logo.hide','ロゴを消す'],
  ...Object.entries(effects).map(([key,label])=>['hold.'+key,'HOLD · '+label]),
  ...indices.map(i=>['volume.'+i,'L'+(i+1)+'　音量']),
  ...indices.map(i=>['hold.flash.'+i,'HOLD · L'+(i+1)+' を一時表示']),
  ...(sdk.state.graph.channels||indices.length>3?[['cross','グループ A / B フェーダー'],['toA','A側へ切替'],['toB','B側へ切替']]:[]),
  ['group.2','背景全体 ミュート'],['group.0','グループ A ミュート'],...(sdk.state.graph.channels||indices.length>3?[['group.1','グループ B ミュート']]:[]),
  ...[...indices].reverse().flatMap(i=>columns.map(j=>['clip.'+i+'.'+j,'L'+(i+1)+'　クリップ '+num(j+1)]))]
 const strip=(key,title)=>['opacity','solo','mute'].map((k,n)=>[k+'.'+key,title+'　'+['不透明度','ソロ','ミュート'][n]])
 let mappedVideo,targets
 function mappings(){
  const {video}=sdk.state.graph
  if(targets&&mappedVideo===video)return targets
  mappedVideo=video
  const rows=video?.localInputs?video.nodes.flatMap(n=>['video.mix','video.blend'].includes(n.addon)?
   n.settings.slots.flatMap((s,i)=>strip(n.id+'.'+s.key,esc(n.name)+' ・ '+(n.addon==='video.blend'?'AB'[i]:i+1))):[]):
   indices.flatMap(i=>strip(i,'L'+(i+1)))
  const orphaned=video?.localInputs?[...new Set(Object.values(bindings))].filter(k=>/^(opacity|mute|solo)\.\d+$/.test(k))
   .map(k=>[k,'旧 L'+(+k.split('.')[1]+1)+' ・ '+k.split('.')[0]+'（要再割り当て）']):[]
  return targets=[...common,...rows,...orphaned]
 }
 const continuous=key=>key==='master'||key==='cross'||key.startsWith('opacity.')||key.startsWith('volume.')
 function input(event){
  if(!port||event.target!==port)return
  const msg=sdk.midi.decode(event)
  if(!msg)return
  const {code,value,cc,down}=msg
  const id=JSON.stringify([port.id,code])
  const key=bindings[id]
  if(!down)release(id)
  if(!sdk.active()||sdk.state.graph.disabled.includes('midi'))return
  if(dialog.open){
   if(learn&&body.querySelector('#mapping')){
    if(continuous(learn)&&!cc)return
    if(!cc&&!down)return
    if(key&&key!==learn){body.querySelector('#learnInfo').textContent=code+' は割り当て済みです';return}
    remove(learn);bindings[id]=learn;learn=null;save();list()
   }
   return
  }
  if(!sdk.performanceInputReady()||!mappings().some(([target])=>target===key))return
  if(/^(col|clip)\./.test(key)&&!sdk.clipsVisible()&&!sdk.backgroundMidi())return
  if(continuous(key))return act(key,Math.round(value*100/127))
  if(!down||held.has(id))return
  held.add(id)
  if(key.startsWith('hold.')){
   momentary.add(id);live.press(id,key.slice(5));return
  }
  if(key==='logo.show')return live.show()
  if(key==='logo.hide')return live.hide()
  act(key)
 }
 function remove(key){
  for(const [id,k] of Object.entries(bindings))if(k===key&&JSON.parse(id)[0]===port.id)delete bindings[id]
 }
 function list(){
  const box=body.querySelector('#mapping')
  if(!box)return
  const y=body.scrollTop
  box.innerHTML=port?mappings().map(([key,title])=>{
   const id=Object.keys(bindings).find(id=>bindings[id]===key&&JSON.parse(id)[0]===port.id)
   const old=sdk.state.graph.video?.localInputs&&/^(opacity|mute|solo)\.\d+$/.test(key)
   return '<div class="midiLine">'+title+'<button data-learn="'+key+'" '+(old?'disabled':'')+'>'+(learn===key?'入力待ち':id?esc(JSON.parse(id)[1]):'割り当て')+'</button><button data-unmap="'+key+'" '+(id?'':'disabled')+'>解除</button></div>'
  }).join(''):''
  body.scrollTop=y
 }
 function select(id){
  unlisten?.()
  for(const owner of momentary)release(owner)
  held.clear();learn=null
  port=access.inputs.get(id)
  if(port)sdk.midi.selection.set('clips',port.id)
  else sdk.midi.selection.delete('clips')
  if(port)unlisten=sdk.midi.input(port,event=>{
   const msg=sdk.midi.decode(event)
   if(!msg)return
   const mapped=bindings[JSON.stringify([port.id,msg.code])]
   input(event)
   // Explicit clip mappings win collisions. Note-offs also reach the standard handler.
   return !!(mapped&&sdk.active()&&(msg.down||msg.cc))
  },1)
  list()
 }
 function show(){
  learn=null
  const ports=[...access.inputs.values()].filter(p=>p.state!=='disconnected')
  body.innerHTML='<select id="device"><option value="">'+(ports.length?'未接続':'MIDI 入力がありません')+'</option>'+
   ports.map(p=>'<option value="'+esc(p.id)+'" '+(p===port?'selected':'')+'>'+esc(p.name)+'</option>').join('')+
   '</select><p id="learnInfo">割り当てを選んで機器を操作します。フェーダーは CC、ボタンは Note または CC に対応します。</p><div id="mapping"></div>'
  body.querySelector('#device').onchange=e=>select(e.target.value)
  list()
 }
 body.addEventListener('click',e=>{
  if(e.target.dataset.learn){learn=e.target.dataset.learn;list()}
  if(e.target.dataset.unmap){remove(e.target.dataset.unmap);save();list()}
 })
 async function connect(){
  if(!navigator.requestMIDIAccess)throw Error('Web MIDI を利用できません')
  access??=await sdk.midi.connect()
  if(sdk.signal.aborted)return
  unwatch??=sdk.midi.watch(access,e=>{
   if(port===e.port&&e.port.state==='disconnected'){select('');notify('MIDI 入力が切断されました')}
   if(dialog.open&&body.querySelector('#device')&&e.port.connection!=='open')show()
  })
 }
 const previous=sdk.midi.selection.get('clips')
 if(previous&&!sdk.state.graph.disabled.includes('midi'))connect().then(()=>{
  if(!sdk.signal.aborted&&access.inputs.get(previous)?.state!=='disconnected')select(previous)
 }).catch(e=>notify(e.message))
 return async()=>{
  await connect()
  if(!sdk.signal.aborted)show()
 }
}
