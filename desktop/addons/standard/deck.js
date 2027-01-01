export function create(sdk,shell){
function drawDeck(d){
 if(!shell.$('#'+shell.deckId(d)))return
 const a=shell.deck[d],x=shell.file(a.id);
 shell.$('#'+shell.deckId(d)).innerHTML='<div class="bar">'+inputPicker(d)+'<span class="title">'+shell.esc(x.name)+'</span><span class="state push"></span><button class="listen" data-act="listen" data-v="'+d+'" aria-label="デッキ '+d.toUpperCase()+' ヘッドホンCUE" aria-pressed="false">'+shell.icon('Headphones')+'CUE</button></div>'+
 '<div class="source"><div class="previewStack"><div class="monitor"><canvas width="400" height="225"></canvas><button class="icon fullscreen" data-act="full" data-v="'+d+'" title="デッキを拡大">'+shell.icon('Maximize2')+'</button></div>'+
 '<div class="tempo"><span>速度</span><input aria-label="デッキ '+d.toUpperCase()+' 再生速度" title="ダブルクリックで等速" type="range" data-rate="'+d+'" step="0.01"><button data-act="normalSpeed" data-v="'+d+'" title="等速に戻す"></button></div></div>'+
 '<div class="transport"><div class="timer"><b></b> <span>/ '+shell.time(x.len)+'</span></div>'+
 '<div class="row">'+shell.ib('SkipBack','home','先頭へ',d)+'<button data-act="play" data-v="'+d+'" class="play" title="再生 / 一時停止">'+shell.icon(a.playing?'Pause':'Play')+'</button><button title="ループ" aria-label="ループ" class="'+(a.loop?'alt':'')+'" data-act="loop" data-v="'+d+'">'+shell.icon('Repeat2')+'</button></div>'+
 '<div class="row"><select aria-label="デッキ '+d.toUpperCase()+' 速度レンジ" title="速度調整レンジ" data-range="'+d+'">'+[6,10,50,100].map(r=>'<option '+(a.range===r?'selected':'')+' value="'+r+'">±'+r+'%</option>').join('')+'</select>'+
 '<button class="needle" data-act="needle" data-v="'+d+'" aria-label="デッキ '+d.toUpperCase()+' ニードルロック" aria-pressed="'+a.lock+'" title="ニードルロック '+(a.lock?'ON':'OFF')+'（出力中の波形シークを保護）">'+shell.icon(a.lock?'Lock':'LockOpen')+(a.lock?'ON':'OFF')+'</button></div></div></div>'+
 '<div class="scrub" title="音声波形 ・ クリックまたはドラッグでシーク">'+(shell.enabled('wave')&&sdk.settings('standard').waveform?shell.waveform(x):'')+
 shell.cues(x).map(c=>'<span class="mark" style="left:'+c.pos/x.len*100+'%;--c:'+c.color+'"></span>').join('')+
 '<div class="played"></div><input aria-label="デッキ'+d.toUpperCase()+' 再生位置" type="range" min="0" max="'+x.len+'" step="0.001" data-seek="'+d+'"></div>'+
 (shell.enabled('pads')&&+sdk.settings('standard').pads?'<div class="padbar"><button data-act="deckcue" data-v="'+d+'" title="すべてのキュー">'+shell.icon('Flag')+'HOT CUE '+shell.icon('ChevronDown')+'</button>'+
 (shell.db.mods.thumb?'<button class="push padView" data-act="padView" title="全デッキを'+(shell.padMode()?'名前':'サムネイル')+'表示に変更">'+shell.icon(shell.padMode()?'Images':'List')+(shell.padMode()?'サムネイル':'名前')+'</button>':'')+'</div>'+
 '<div class="pads">'+shell.pads(d,x)+'</div>':'');
 const panel=shell.$('#'+shell.deckId(d))
 panel.querySelector('[data-act=play]').dataset.control='/vj/cmd/deck/'+d+'/toggle'
 panel.querySelector('[data-act=loop]').dataset.control='/vj/cmd/deck/'+d+'/loop'
 panel.querySelector('[data-seek]').dataset.control='/vj/set/deck/'+d+'/position'
 shell.$('#'+shell.deckId(d)).classList.toggle('unloaded',!x.id);
 if(!x.id)shell.$('#'+shell.deckId(d)).querySelectorAll('button:not([data-act=normalSpeed])').forEach(el=>el.disabled=true);
 shell.audioMixer.update();drawRate(d);
 drawTime(d);shell.updateMix();
}
function drawRate(d){
 const a=shell.deck[d],slider=shell.$('#'+shell.deckId(d)+' [data-rate]'),percent=Math.round((a.rate-1)*10000)/100;
 const label=(percent>0?'+':'')+percent.toFixed(2)+'%';
 slider.min=-a.range;slider.max=a.range;slider.value=percent;
 slider.style.setProperty('--amount',(50+50*percent/a.range)+'%');
 slider.setAttribute('aria-valuetext',label);
 shell.$('#'+shell.deckId(d)+' [data-act=normalSpeed]').textContent=label;
}
function drawTime(d){
 const a=shell.deck[d],el=shell.$('#'+shell.deckId(d)+' .scrub input');if(!el)return;
 el.value=a.pos;el.parentElement.style.setProperty('--pct',a.pos/(shell.file(a.id).len||1)*100+'%');shell.$('#'+shell.deckId(d)+' .timer b').textContent=shell.time(a.pos,true);
}
function inputPicker(d){
 if(shell.$('#'+shell.deckId(d))?.hasAttribute('data-mounted')||shell.D.length===2)return '<span class="letter">'+d.toUpperCase()+'</span>'
 const i=shell.db.graph.inputs.indexOf(d)
 return '<select class="port" data-port="'+i+'" aria-label="'+(i?'右':'左')+'の入力">'+shell.D.map(k=>'<option value="'+k+'" '+(k===d?'selected':k===shell.db.graph.inputs[1-i]?'disabled':'')+'>'+k.toUpperCase()+'</option>').join('')+'</select>'
}
function mountDecks(){
 sdk.suspendLayout()
 shell.$$('#console .deck').forEach(el=>el.remove())
 if(shell.db.graph.ui!=='standard'||shell.db.graph.channels)return
 shell.db.graph.inputs.forEach((d,i)=>{
  addDeck(shell.$('#console'),d,i?'b':'a',!i)
 })
}
function addDeck(root,d,side,first=false){
 const el=document.createElement('article')
 el.id=shell.deckId(d);el.dataset.deck=d
 el.className='deck '+side
 if(side==='mounted')el.dataset.mounted=''
 if(first)root.prepend(el);else root.append(el)
 el.ondragover=e=>{e.preventDefault();el.classList.add('over')}
 el.ondragleave=()=>el.classList.remove('over')
 el.ondrop=e=>{
  e.preventDefault();el.classList.remove('over')
  const v=e.dataTransfer.getData('application/x-vj')
  if(v&&shell.file(v)){if(shell.selected!==+v)shell.choose(v);shell.loadDeck(d)}
 }
 drawDeck(d)
 return el
}
function mount(root,{deck:d},signal){
 if(!shell.D.includes(d)||!root.isConnected||shell.$('#'+shell.deckId(d)))throw Error('デッキが存在しないか、すでに配置されています')
 const el=addDeck(root,d,'mounted')
 signal.addEventListener('abort',()=>el.remove(),{once:true})
 return el
}
function setTempo(d,percent){
 const range=+shell.$('#'+shell.deckId(d)+' [data-range]').value
 shell.send('tempo',{percent,range},d)
}
 return {drawDeck,drawRate,drawTime,mountDecks,setTempo,mount}
}
