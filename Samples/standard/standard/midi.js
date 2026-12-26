export function create(sdk,shell){
let unwatchMidi,unlistenMidi
let midiAccess=null, midiPort=null, learning=null;
const heldCC=new Set();
shell.db.midiBindings??={};
function midiBindingKey(pad){
 return JSON.stringify([midiPort.id,pad]);
}
function midiInput(event){
 if(!midiPort||event.target!==midiPort)return
 const msg=sdk.midi.decode(event)
 if(!msg)return
 const {standard:code,value,cc,down}=msg
 const ready=shell.performanceInputReady()
 if(!down)heldCC.delete(code)
 if(ready&&cc&&shell.db.midiBindings[midiBindingKey('fade')]===code){
  shell.setMix(value*100/127);return
 }
 if(ready&&cc&&shell.db.midiBindings[midiBindingKey('phones')]===code){
  shell.audioMixer.volume(value*100/127);
  clearTimeout(shell.phonesSave);
  shell.phonesSave=setTimeout(shell.save,350);return
 }
 if(cc){
  if(value<64){heldCC.delete(code);return}
  if(heldCC.has(code))return;
  heldCC.add(code);
 }else if(!down)return;
 if(shell.$('#modal').open){
  if(['fade','phones'].includes(learning)&&!cc)return;if(!learning||!shell.$('#midiRows'))return;
  const conflict=Object.entries(shell.db.midiBindings).find(([key,v])=>v===code&&JSON.parse(key)[0]===midiPort.id&&key!==midiBindingKey(learning));
  if(conflict){
   shell.$('#midiHint').textContent=code+' は '+JSON.parse(conflict[0])[1].toUpperCase()+' に割り当て済みです。別の入力を押してください。';
   return;
  }
  shell.db.midiBindings[midiBindingKey(learning)]=code;
  shell.save();learnMidi(null);
  return;
 }
 if(!ready)return;
 for(const control of ['cut','auto','black',...shell.D.flatMap(d=>['play'+d.toUpperCase(),'cue'+d.toUpperCase()])]){
  if(shell.db.midiBindings[midiBindingKey(control)]===code){
   if(control.startsWith('cue'))shell.audioMixer.toggle(control.slice(3).toLowerCase());
   else if(control.startsWith('play'))shell.command('play',control.slice(4).toLowerCase());
   else shell.command(control);
   return
  }
 }
 if(!window.hotCue)return
 for(const side of shell.D)for(let i=1;i<=8;i++){
  if(shell.db.midiBindings[midiBindingKey('pad'+side+i)]===code){
   const c=shell.file(shell.deck[side].id).cues.find(c=>c.slot===i);
   if(c)shell.play(side,c);else shell.hotCue(side,i);return
  }
  if(shell.db.midiBindings[midiBindingKey(side+i)]===code){shell.clearPad(side,i);return}
 }
}
function midiStatus(){
 shell.$('#midi span').textContent=midiPort?'接続中':sdk.mapping.access?'MAP 有効':'未接続';
 shell.$('#midi').classList.toggle('connected',!!(midiPort||sdk.mapping.access));
}
function stopInput(){
 unlistenMidi?.()
 midiPort=null;learning=null;heldCC.clear();midiStatus();
}
function disconnectMidi(){
 stopInput();
 unwatchMidi?.()
 midiAccess=null;
}
function openMidi(message=''){
 learning=null;
 const inputs=midiAccess?[...midiAccess.inputs.values()].filter(input=>input.state!=='disconnected'):[];
 shell.modal('MIDI マッピング','<p>削除専用ボタン、または機器の Shift 併用時だけ送られる信号を割り当ててください。通常のパッドと同じ信号を使うと、押すだけで削除されます。</p>'+
 (message?'<p class="error">'+shell.esc(message)+'</p>':'')+
 (midiAccess?'<label class="field">MIDI 入力<select id="midiPort"><option value="">'+(inputs.length?'デバイスを選択':'入力デバイスが見つかりません')+'</option>'+
 inputs.map(input=>'<option value="'+shell.esc(input.id)+'" '+(midiPort===input?'selected':'')+'>'+shell.esc(input.name||input.id)+'</option>').join('')+'</select></label>'+
 '<div id="midiRows"></div><div class="actions"><button data-act="midiDisconnect">切断</button><button class="primary" data-act="close">閉じる</button></div>':
 '<div class="actions"><button data-act="close">閉じる</button><button class="primary" data-act="midiConnect">MIDI 入力を接続</button></div>'));
 if(midiPort)learnMidi(null);
 const editor=document.createElement('button')
 editor.textContent='MIDI MAP　入出力・特殊操作'
 editor.id='advancedMidi'
 editor.onclick=()=>{shell.close();sdk.openMapping()}
 shell.$('#modal .content').prepend(editor)
}
async function connectMidi(){
 if(!navigator.requestMIDIAccess)return openMidi('この環境では Web MIDI を利用できません。');
 const button=shell.$('[data-act=midiConnect]');
 button.disabled=true;
 try{
  const access=await sdk.midi.connect();
  if(!button.isConnected||!shell.$('#modal').open)return;
  midiAccess=access;
  unwatchMidi=sdk.midi.watch(access,({port})=>{
   if(port.type!=='input')return;
   if(midiPort===port&&port.state==='disconnected'){stopInput();shell.notice('MIDI 入力が切断されました')}
   if(shell.$('#modal').open&&shell.$('#midiPort')&&port.connection!=='open')openMidi();
  })
  openMidi();
 }catch{
  if(button.isConnected&&shell.$('#modal').open)openMidi('MIDI 入力を開けませんでした。ブラウザの権限を確認してください。');
 }
}
function learnMidi(pad){
 learning=learning===pad?null:pad;
 const groups=[['fade','cut','auto','black',...shell.D.flatMap(d=>['play'+d.toUpperCase(),'cue'+d.toUpperCase()]),'phones'],...(window.hotCue?shell.D:[]).map(d=>Array.from({length:8},(_,i)=>'pad'+d+(i+1))),...(window.hotCue?shell.D:[]).map(d=>Array.from({length:8},(_,i)=>d+(i+1)))];
 shell.$('#midiRows').innerHTML='<p id="midiHint">'+(learning?learning.toUpperCase()+' の信号待ち':'FADEとPHONES（試聴音量）は CC、他は Note または CC を送信してください。')+'</p>'+
 groups.map((group,j)=>(j===1?'<p>Hot Cue 追加・再生</p>':j===shell.D.length+1?'<p>Hot Cue 削除専用</p>':'')+'<div class="midiDeck '+(j%2?'a':'b')+'">'+group.map(id=>{
  const code=shell.db.midiBindings[midiBindingKey(id)];
   return '<div><button data-act="midiLearn" data-v="'+id+'" class="'+(learning===id?'on':'')+'"><b>'+id.replace('pad','').toUpperCase()+'</b> '+(learning===id?'入力待ち':shell.esc(code||'未割り当て'))+'</button>'+(code?shell.ib('X','midiClear','割り当て解除',id):'')+'</div>';
 }).join('')+'</div>').join('');
}
function clearMidi(pad){
 delete shell.db.midiBindings[midiBindingKey(pad)];
 shell.save();learnMidi(null);
}
shell.$('#modal').addEventListener('close',()=>{learning=null});
document.addEventListener('change',event=>{
 if(event.target.id!=='midiPort')return;
 stopInput();
 midiPort=midiAccess.inputs.get(event.target.value)??null;
 if(midiPort)unlistenMidi=sdk.midi.input(midiPort,midiInput)
 midiStatus();openMidi();
});
 return {get midiPort(){return midiPort},set midiPort(port){midiPort=port},midiBindingKey,stopInput,midiInput,midiStatus,disconnectMidi,openMidi,connectMidi,learnMidi,clearMidi}
}
