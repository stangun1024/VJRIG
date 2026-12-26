export function create(sdk,shell){
shell.ICONS.Headphones='<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><rect x="3" y="12" width="5" height="9" rx="2"/><rect x="16" y="12" width="5" height="9" rx="2"/>'
class MonitorPanel{
 constructor(){
  shell.$('#analysisStop').onclick=()=>shell.send('analysis','')
  this.sync(sdk.state.audio)
  this.level(shell.db.phonesVolume??25)
 }
 sync(data){
  const changed=this.hasInput!==data.hasInput||JSON.stringify(this.devices)!==JSON.stringify(data.devices)||JSON.stringify(this.inputs)!==JSON.stringify(data.inputs)
  const source=shell.$('#analysisSource')
  if(source&&source.value===this.analysis&&this.analysis!==data.analysis)source.value=data.analysis
  this.devices=data.devices
  this.inputs=data.inputs
  this.hasInput=data.hasInput
  this.analysis=data.analysis
  const stop=shell.$('#analysisStop')
  stop.hidden=!data.analysis
  stop.textContent=data.analysis.startsWith('input:')?'外部入力 ■':'解析中 ■'
  this.channels=Object.fromEntries(data.channels.map(d=>[d,true]))
  this.enabled=new Set(data.enabled)
  if(changed&&shell.$('#modal').open&&shell.$('#phonesDevice'))this.fillDevices()
  this.update()
 }
 get outputs(){
  return this.devices.filter(d=>d.deviceId&&!['default','communications'].includes(d.deviceId))
 }
 device(id){
  return this.devices.find(d=>d.deviceId===(id||'default'))
 }
 conflict(phones,program,audio){
  if(!audio||!phones)return false
  const p=this.device(phones),m=this.device(program)
  return phones===program||!!(p?.groupId&&p.groupId===m?.groupId)
 }
 level(value){
  shell.db.phonesVolume=Math.max(0,Math.min(100,Math.round(value)))
  shell.$('#phonesVolume').value=shell.db.phonesVolume
  shell.$('#phonesLevel').textContent=shell.db.phonesVolume+'%'
 }
 volume(value){this.level(value);shell.send('volume',shell.db.phonesVolume)}
 toggle(d){
  if(!this.channels[d])return shell.notice('音声付きの動画をロードしてください')
  if(!shell.db.phonesDevice||!this.device(shell.db.phonesDevice)||this.conflict(shell.db.phonesDevice,shell.db.programDevice,shell.db.audio))return this.settings(d)
  shell.send('listen',null,d)
 }
 update(){

  for(const d of shell.D){
   const btn=shell.$('#'+shell.deckId(d)+' .listen')
   if(!btn)continue
   btn.disabled=!this.channels[d]
   btn.title=btn.disabled?'音声付きの動画をロードしてください':'デッキ '+d.toUpperCase()+' をヘッドホンで試聴'
   btn.setAttribute('aria-pressed',String(this.enabled.has(d)))
  }
  const device=this.device(shell.db.phonesDevice)
  const label=!shell.db.phonesDevice?'出力先を選択':!device?'未接続':this.conflict(shell.db.phonesDevice,shell.db.programDevice,shell.db.audio)?'出力先が重複':device.label||'ヘッドホン'
  shell.$('#phonesName').textContent=label
  shell.$('#phonesName').title=label
  shell.$('#phones').classList.toggle('listening',this.enabled.size>0)
  shell.$('#phones b').textContent='CUE'+(this.enabled.size?' '+[...this.enabled].sort().join('+').toUpperCase():'')
 }
 settings(side,playback=false){
  const transport=playback?shell.check('本番出力中のロードは確認する','protect',shell.db.protect)+shell.check('待機側へのロード時に自動再生する','preview',shell.db.preview):''
  shell.modal(playback?'再生設定':'音声設定',transport+'<h4>ヘッドホン CUE</h4>'+
   '<label class="field">モニター出力先<select id="phonesDevice"></select></label>'+
   '<p>クロスフェーダーと暗転に関係なく、CUEを押したデッキの音を聴けます。音量は画面下のスライダーで調整できます。</p>'+
   '<h4>本番音声</h4>'+shell.check('動画の音声をフェーダーに連動して再生','programEnabled',shell.db.audio)+
   '<label class="field">本番出力先<select id="programDevice"></select></label>'+
   '<h4>音声解析</h4><label class="field">解析入力<select id="analysisSource"></select></label>'+
   '<p>ミックスは本番音声がオフでも解析できます。外部入力は解析専用で、スピーカーには流れません。構成の切り替えで停止します。</p>'+
   '<p id="soundHint" role="status"></p>'+shell.actions(side?'保存して '+side.toUpperCase()+' を試聴':'保存','saveAudio',side||''))
  this.fillDevices()
  for(const id of ['phonesDevice','programDevice','programEnabled','analysisSource'])shell.$('#'+id).onchange=()=>this.validate()
  if('hasInput' in sdk.state.audio)shell.send('refreshAudioDevices')
 }
 fillDevices(){
  const source=shell.$('#analysisSource'),selected=source.options.length?source.value:this.analysis
  source.replaceChildren(new Option('オフ',''),new Option('ミックス全体（フェーダー連動）','master'))
  for(const d of sdk.state.graph.decks)source.add(new Option('デッキ '+d.toUpperCase()+'（フェーダー前）','deck:'+d))
  source.add(new Option('外部入力 · 既定のマイク／ライン入力'+(this.hasInput===false?'（未検出）':''),'input:default'))
  for(const [i,d] of this.inputs.entries())source.add(new Option('外部入力 · '+(d.label||'機器 '+(i+1)),'input:'+d.deviceId))
  source.value=selected
  if(source.selectedIndex<0)source.value=''
  for(const name of ['phonesDevice','programDevice']){
   const el=shell.$('#'+name),value=el.options.length?el.value:shell.db[name]||''
   const first=name==='phonesDevice'?'選択してください':'システムの既定'
   el.replaceChildren(new Option(first,''))
   for(const [i,d] of this.outputs.entries())el.add(new Option(d.label||'出力機器 '+(i+1),d.deviceId))
   if(value&&!this.device(value))el.add(new Option('未接続の機器',value))
   el.value=value
  }
  this.validate()
 }
 validate(){
  const p=shell.$('#phonesDevice').value,m=shell.$('#programDevice').value,on=shell.$('#programEnabled').checked
  const button=shell.$('[data-act=saveAudio]')
  shell.$('#programDevice').disabled=!on
  let error=''
  if(p&&!this.device(p)||on&&m&&!this.device(m))error='未接続の機器があります。出力先を選び直してください。'
  else if(this.conflict(p,m,on))error='本番音声とヘッドホンには別々の出力先を選んでください。'
  else if(button.dataset.v&&!p)error='試聴するヘッドホンを選んでください。'
  button.disabled=!!error
  const source=shell.$('#analysisSource').value
  const windows=this.inputs.some(d=>d.deviceId.startsWith('dshow:'))
  let hint=''
  if(windows&&(!source||source==='input:default'))hint='既定の入力を使えない場合は、解析入力で機器名に「DirectShow」が付いた項目を選んでください。'
  else if(this.hasInput===false&&source==='input:default')hint='録音機器を検出できません。Windows の「サウンド → 入力」とマイクのアクセス許可を確認してください。'
  shell.$('#soundHint').textContent=error||hint||(!this.outputs.length?'利用できる出力機器がありません。':'')
 }
 apply(side){
  if(shell.$('#protect')){
   shell.db.protect=shell.$('#protect').checked
   shell.db.preview=shell.$('#preview').checked
  }
  shell.db.phonesDevice=shell.$('#phonesDevice').value
  shell.db.programDevice=shell.$('#programDevice').value
  shell.db.audio=shell.$('#programEnabled').checked
  if(!shell.save())return
  const {audio,programDevice,phonesDevice,protect,preview}=shell.db
  shell.send('audio',{audio,programDevice,phonesDevice,protect,preview},side)
  if(shell.$('#analysisSource').value!==this.analysis)shell.send('analysis',shell.$('#analysisSource').value)
  shell.close()
 }
}
 return {MonitorPanel}
}
