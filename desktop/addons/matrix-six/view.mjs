import {modes,bins} from './model.mjs'
export const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const num=v=>String(v).padStart(2,'0')
export const time=v=>num(Math.floor(v/60))+':'+num(Math.floor(v%60))
export const colors=['#51d9ed','#889fff','#b798ff','#fb8bc4','#ffad75','#79dfb1']
const paths={
 play:'M6 4L19 12L6 20Z',pause:'M8 5V19M16 5V19',loop:'M3 11V9Q3 6 6 6H20L17 3M21 13V15Q21 18 18 18H4L7 21',
 clear:'M6 6L18 18M6 18L18 6',add:'M12 5V19M5 12H19',reset:'M4 11a8 8 0 1 1 2 7M4 4v7h7',
 output:'M3 4H21V17H3ZM8 21H16M12 17V21',black:'M4 4H20V20H4Z',back:'M11 5L4 12L11 19M4 12H20',
 grid:'M4 4H9V9H4ZM15 4H20V9H15ZM4 15H9V20H4ZM15 15H20V20H15Z',
 home:'M5 5V19M18 5L8 12L18 19Z',search:'M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0M15 15L21 21',
 midi:'M3 5H21V19H3ZM7 5V13M12 5V13M17 5V13',folder:'M3 6H10L12 8H21V19H3Z',
 trash:'M4 6H20M9 3H15M6 6L7 21H17L18 6M10 10V17M14 10V17',
 layers:'M12 3L22 8L12 13L2 8ZM2 12L12 17L22 12M2 16L12 21L22 16'
}
export const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>'
const button=(act,k,text,title=text)=>'<button data-act="'+act+'" title="'+title+'" aria-label="'+title+'">'+(k?icon(k):'')+text+'</button>'
const colorsFor=i=>'style="--tone:'+colors[i%colors.length]+'"'
const clip=(i,j)=>'<button class="clip" data-at="'+i+','+j+'" data-map="clip.'+i+'.'+j+'"></button>'
export function monitor(i){
 return '<button class="monitor" data-monitor="'+i+'" data-pick="'+i+'">'+
  '<canvas width="160" height="90" data-preview-size="small" aria-hidden="true"></canvas>'+
  '<b></b><em></em><span></span></button>'
}
export function mixer(i,d){
 return '<section class="mixer"><div class="line">'+
  '<button class="pick" data-pick="'+i+'" title="レイヤー設定"><b>'+num(i+1)+'</b><span>DECK '+d.toUpperCase()+'</span></button>'+
  '<button class="ms" data-map="mute.'+i+'" data-flag="mute" title="ミュート">M</button>'+
  '<button class="ms" data-map="solo.'+i+'" data-flag="solo" title="ソロ">S</button></div>'+
  '<div class="line"><select data-mode="'+i+'" aria-label="レイヤー '+(i+1)+' ブレンド">'+
  Object.entries(modes).map(([value,name])=>'<option value="'+value+'">'+name+'</option>').join('')+'</select>'+
  '<input type="range" data-opacity="'+i+'" data-map="opacity.'+i+'" aria-label="レイヤー '+(i+1)+' 不透明度"><output></output></div></section>'
}
function row(i,d,columns,fixed){
 return '<div class="strip" data-row="'+i+'" '+colorsFor(i)+'>'+
  (fixed?monitor(i)+mixer(i,d):'')+
  columns.map(j=>clip(i,j)).join('')+'</div>'
}
import {controls} from './model.mjs'
export {controls}
export function grid({inputs,options,columns},fixed=false){
 return '<div class="board"><div class="head">'+
  (fixed?'<span class="sourceTitle">'+icon('output')+'SOURCE</span><span>'+icon('grid')+'CLIP MATRIX</span>':'')+
  columns.map(j=>'<button class="column" '+(options.trigger?'':'disabled')+' data-col="'+j+'" data-map="col.'+j+'" title="列 '+(j+1)+' を再生">'+icon('play')+'<span>COL</span> '+num(j+1)+'</button>').join('')+'</div>'+
  inputs.map((d,i)=>row(i,d,columns,fixed)).reverse().join('')+'</div>'
}
export function program(){
 return '<div class="title"><span id="signal">PROGRAM</span><small>1920 × 1080</small></div>'+
  '<canvas id="program" width="400" height="225"></canvas>'
}
export function cross(){
 return '<div class="cross" role="group" aria-label="グループクロスフェーダー">'+
  button('ab',null,'A/B 合成','グループ合成を切り替え')+
  button('toA',null,'A','A側へ切替')+
  '<input id="cross" data-map="cross" aria-label="グループ A / B" type="range" min="0" max="100" title="左 A ・ 右 B ・ ダブルクリックで中央">'+
  button('toB',null,'B','B側へ切替')+'</div>'+
  '<label class="master">MASTER<input id="master" data-map="master" type="range"><output></output></label>'
}
export function detail(){
 return '<section id="detail"><div class="title"><b id="deckName"></b><span id="asset"></span></div>'+
  '<div class="line transport">'+button('home','home','','先頭へ')+button('play','play','','再生 / 一時停止')+button('loop','loop','','ループ')+
  '<input id="seek" aria-label="再生位置" type="range" step="0.01"><span id="pos"></span></div>'+
  '<div class="line rate"><label>速度<input type="range" aria-label="再生速度" id="rate" min="0" max="200"></label><output></output></div>'+
  '<div class="title">LAYER FX<div class="push"></div>'+button('mirror',null,'ミラー')+button('reset','reset','','エフェクトと速度をリセット')+'</div>'+
  controls.map(([key,label,min,max])=>'<label class="control">'+label+'<input type="range" data-fx="'+key+'" min="'+min+'" max="'+max+'"><output></output></label>').join('')+
  '</section>'
}
export function tray(){
 return '<section class="tray"><div class="toolbar"><div class="bins" role="group" aria-label="素材ブラウザ">'+
  bins.map((name,i)=>'<button data-bin="'+i+'">'+name+'</button>').join('')+'</div>'+
  '<select id="folder" aria-label="プレイリスト"></select>'+
  '<label class="search">'+icon('search')+'<input id="search" type="search" placeholder="素材名・タグ・キュー" aria-label="素材検索"></label>'+
  button('cues',null,'キュー','承認済みキューを表示')+
  '<small id="count"></small><div id="pages">'+button('prev',null,'‹','前のページ')+button('next',null,'›','次のページ')+'</div>'+
  button('import','add','素材追加')+button('fill','grid','空き枠に配置')+button('place',null,'L01 に配置','選択段の最初の空き枠に配置')+
  '</div><div id="library"></div></section>'
}
export function fixedPanels(matrix){
 return toolbar(matrix)+'<main>'+grid(matrix,true)+'<aside>'+program()+cross()+detail()+'</aside></main>'+tray()
}
export function toolbar(graph){
 return '<header><div class="brand">'+icon('layers')+'MATRIX <b>'+graph.inputs.length+'</b></div>'+
  '<span id="save">保存済み</span><div class="push"></div>'+
  '<div class="groups" role="group" aria-label="グループミュート"><small>ミュート</small>'+
  [0,1,2].map(i=>{
   const routed=graph.data.channels&&!graph.data.channels[0]?.bus
   const end=routed&&i===1?graph.inputs.length:Math.min(graph.inputs.length,3*(i+1))
   if((routed||!graph.data.channels)&&i<2&&end<=i*3)return ''
   const name=i===2?'背景全体':graph.data.channels&&!routed?'AB'[i]:(i*3+1)+(end>i*3+1?'–'+end:'')+'段'
   return '<button data-group="'+i+'" title="'+name+'の映像と本番音声をミュート">'+name+'</button>'
  }).join('')+'</div>'+
  button('live',null,'ロゴ・FX')+button('edit',null,'枠の割り当て編集')+button('unlock',null,'差替確認 ON')+
  button('midi','midi','MIDI')+
  '<button data-act="black" data-map="black">'+icon('black')+'暗転</button></header>'
}
export function layout(){
 return '<footer><span id="hint"></span><span id="summary"></span></footer>'+
  '<dialog><div class="title"><b id="dialogTitle"></b>'+button('cancel','clear','','閉じる')+'</div><div id="dialogBody"></div></dialog>'
}
export function poster(x,cue){
 const pos=cue?Math.round((cue.pos+cue.offset)*1e6):x.poster||0
 return '<img loading="lazy" draggable="false" src="frame://'+x.id+'/'+pos+'" alt="">'
}
