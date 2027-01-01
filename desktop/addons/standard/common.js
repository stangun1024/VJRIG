'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const icon=n=>'<svg aria-hidden="true" class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+ICONS[n]+'</svg>';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ib=(name,act,label,v='')=>'<button title="'+label+'" aria-label="'+label+'" class="icon" data-act="'+act+'" data-v="'+v+'">'+icon(name)+'</button>';
const pad=n=>String(n).padStart(2,'0');
const time=(t,decimal=false)=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60))+(decimal?'.'+Math.floor(t*10%10):'');
const imageUrl=(x,us=x.poster)=>'frame://'+x.id+'/'+us;
const still=(src,cls='')=>'<img draggable="false" loading="lazy" class="still '+cls+'" src="'+src+'" alt="">';
const tagColors=['#64dff8','#bda2ff','#ff86b3','#ffd488','#6edfb8'];

const modDefs=[
 ['thumb','Images','Cue サムネイル','Level 1','登録位置から画像を自動取得します。キューの編集画面で取得位置を調整できます。'],
 ['scene','ScanFace','キャラクター検索','Level 2','キャラクターと登場区間を関連付け、名前から該当する映像を検索します。'],
 ['detect','Sparkles','キュー解析','Level 1','未承認のキュー候補を検索・表示します。承認すると共通キューになります。']
];
const initial=host.init();

const defaults=()=>({mods:{thumb:true,scene:true,detect:true},title:'2DECK VDJ',history:[],tagShortcuts:[],preview:true,protect:true,view:'grid',layers:{caption:'',opacity:90,visible:false},padImages:true});
let db={...defaults(),...initial.settings,files:initial.files};
const blank={id:0,name:'未ロード',len:0,offline:true,cues:[],tags:[],wave:[],scenes:[]};
const snapshot=new Map();
const editable=({id,name,fav,tags,archived,poster,cues,scenes})=>({id,name,fav,tags,archived,poster,cues,scenes});
function remember(x){snapshot.set(x.id,{asset:x,saved:JSON.stringify(editable(x))})}
db.files.forEach(remember);
// Pad numbers belong to the asset. Moving a cue must never reorder the pads.
function assignSlots(x){
 const occupied=new Set();
 for(const c of x.cues){
  if(c.approved&&c.slot===null)continue; // An overflow cue stays in the list even after a pad is cleared.
  if(!c.approved||!Number.isInteger(c.slot)||c.slot<1||c.slot>8||occupied.has(c.slot))delete c.slot;
  else occupied.add(c.slot);
 }
 const pending=x.cues.filter(c=>c.approved&&c.slot===undefined).sort((a,b)=>a.pos-b.pos);
 for(let i=1;i<=8&&pending.length;i++)if(!occupied.has(i))pending.shift().slot=i;
 for(const c of pending)c.slot=null;
}
let uid=Math.max(initial.nextCue,1+db.files.reduce((m,f)=>f.cues.reduce((n,c)=>Math.max(n,c.id),m),0));
// [] saves settings alone. Old panels calling save() can still edit any asset.
function save(ids){return persistSettings(ids)}
function commitSettings(patch){
 if(['graph','files','nextCue','__proto__'].some(key=>Object.hasOwn(patch,key)))throw Error('保存できない設定項目です')
 if(!persistSettings([],patch))return false
 Object.assign(db,patch)
 return true
}
function persistSettings(ids,patch){
 const {files,graph,...settings}=db,changes=[];
 const candidates=Array.isArray(ids)?Array.from(new Set(ids),file):files
 for(const x of candidates){
  if(!x){notice('保存する素材がありません');return false}
  const edit=editable(x);
  if(snapshot.get(x.id)?.saved!==JSON.stringify(edit))changes.push({...edit,revision:x.revision});
 }
 const res=host.save({...settings,...patch,nextCue:uid},changes);
 if(res.error){for(const x of changes)Object.assign(file(x.id),JSON.parse(snapshot.get(x.id).saved));notice('保存できません　'+res.error);return false}
 for(const id of res.ids){const x=file(id);x.revision++;remember(x)}
 if(res.ids.length)queueMicrotask(()=>{if(page==='live')vj.refresh()})
 return true
}
const file=id=>+id===0?blank:snapshot.get(+id)?.asset;
let selected=db.files.find(x=>!x.archived)?.id??0, cue=null,folder='all',page='live',tab='cue',filter='',mix=vj.state.mix,full=null;
let timer;
function notice(t){$('#notice').textContent=t;$('#notice').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('#notice').classList.remove('show'),2400)}
let deck=vj.state.deck,D=vj.state.graph.decks,fx=vj.state.fx
db.graph=vj.state.graph
const enabled=id=>!db.graph.disabled.includes(id)
const deckId=d=>d.length===1?d:'deck-'+d
const sideColor=d=>['a','b'][db.graph.inputs.indexOf(d)]??'extra'
const active=d=>deck[d].onAir
const f=()=>file(selected)
const send=(...args)=>vj.command(...args).catch(e=>notice(e.message))
const cues=x=>x.cues.filter(c=>c.approved||db.mods.detect).sort((a,b)=>a.pos-b.pos);
const chosen=()=>cues(f()).find(c=>c.id===cue);
const thumbnail=(x,c)=>imageUrl(x,Math.round((c.pos+c.offset)*1e6));
function padMode(){
 return db.mods.thumb&&db.padImages;
}
const deletedCues=[];
let undoTimer;
function refreshCues(x){
 for(const side of D)if(deck[side].id===x.id)drawDeck(side);
 if(selected===x.id)inspector(false);
 results();
}
function showUndo(){
 clearTimeout(undoTimer);
 const now=Date.now()
 while(deletedCues.length&&deletedCues[0].expires<=now)deletedCues.shift()
 const last=deletedCues.at(-1);
 $('#undoCue').hidden=!last;
 if(!last)return;
 $('#undoCue span').textContent=last.side.toUpperCase()+'　HOT CUE '+last.c.slot+'「'+last.c.name+'」を削除';
 undoTimer=setTimeout(showUndo,deletedCues[0].expires-now)
}
function removeCue(x,c,side){
 const index=x.cues.indexOf(c)
 if(index<0)return
 x.cues.splice(index,1)
 if(!save([x.id]))return
 if(cue===c.id)cue=null;
 if(side){
  deletedCues.push({assetId:x.id,c,side,expires:Date.now()+8000})
  showUndo();
 }
 refreshCues(x);
}
function restoreCue(){
 showUndo()
 const last=deletedCues.at(-1)
 if(!last)return;
 const x=file(last.assetId)
 if(!x||x.cues.some(item=>item.id===last.c.id)){
  deletedCues.pop();showUndo();return
 }
 const occupied=x.cues.some(item=>item.slot===last.c.slot)
 const c=occupied?{...last.c,slot:null}:last.c
 x.cues.push(c)
 if(!save([x.id]))return
 deletedCues.pop()
 if(occupied)notice('パッド使用中のため、素材のキュー一覧に復元しました')
 if(selected===x.id)cue=c.id;
 refreshCues(x);showUndo();
}
function padDisplaySetting(){
 return '<label class="padSetting">HOT CUE 表示<select id="padDisplay" '+(!db.mods.thumb?'disabled':'')+'><option value="images" '+(db.padImages?'selected':'')+'>サムネイル</option><option value="names" '+(!db.padImages?'selected':'')+'>名前</option></select></label>';
}
function setPadMode(images){
 if(!commitSettings({padImages:images}))return
 D.forEach(drawDeck);
 if(page==='modules')modules()
}
function change(v){
 if(v!=='live')vj.suspendLayout()
 if(page!==v&&page==='library'){libraryManager.reset();libraryTags.clear()}
 page=v;document.body.dataset.page=v
 const standard=db.graph.ui==='standard'&&!db.graph.channels,live=v==='live'
 $('#console').hidden=!standard||!live
 if($('#effects'))$('#effects').hidden=!standard||!live||!vj.controls.kind('/vj/set/fx/on')||!vj.settings('standard').effects
 if($('#library'))$('#library').hidden=v!=='library'&&!(live&&standard)
 $('#performance').hidden=!live||standard
 $('#modules').hidden=v!=='modules'
 $('#nodes').hidden=v!=='nodes'
 vj.showNodes(v==='nodes')
 $('#midi').hidden=!enabled('midi')
 $('#console').dataset.layout=vj.settings('standard').layout
 $('#console').style.setProperty('--slots',Math.min(4,+vj.settings('standard').pads))
 if(live)vj.refresh()
 const managed=vj.hasPages()
 $('#pageBar').hidden=!live||!managed
 $('#legacyActions').hidden=!live||managed
 const tools=managed?$('#pageBar'):$('#legacyActions')
 if($('#deckManage').parentElement!==tools)tools.append($('#layoutEdit'),$('#deckManage'))
 $('#deckManage').hidden=!live
 $('#layoutEdit').hidden=!live||!vj.hasLayout()
 $$('nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===v))
 if(v==='modules')modules();else if(v!=='nodes')drawLibrary()
}
function modal(title,body){
 const el=$('#modal');el.className='window';el.innerHTML='<div class="dialogTitle">'+title+'<div class="push"></div>'+ib('X','close','閉じる')+'</div><div class="content">'+body+'</div>';if(!el.open)el.showModal()
}
function actions(t,act,v=''){return '<div class="actions"><button data-act="close">キャンセル</button><button data-act="'+act+'" class="primary" data-v="'+v+'">'+t+'</button></div>'}
function field(label,id,value,type='text'){return '<label class="field">'+label+'<input id="'+id+'" type="'+type+'" '+(type==='number'?'step="0.000001"':'maxlength="90"')+' value="'+esc(value)+'"></label>'}
function check(label,id,v){return '<label class="check"><input type="checkbox" id="'+id+'" '+(v?'checked':'')+'>'+label+'</label>'}
function close(){full=null;$('#modal').close()}
host.onNotice(notice)
