import {clock,command,tick} from './shared.mjs'

export function activate(ctx){
 const {root,sdk,links}=ctx
 root.innerHTML=`
  <div class="line"><strong>全デッキ一覧</strong><button aria-expanded="false" aria-controls="overviewOptions">表示設定</button><button>＋ 素材を追加</button></div>
  <div id="overviewOptions" class="line" hidden>
   <label>列数 <select name="columns"></select></label>
   <label>プレビュー <select name="size"></select></label>
   <label><input type="checkbox" name="controls">ロード・再生ボタンを表示</label>
  </div><div id="all"></div>`
 const [toggle,add]=root.querySelectorAll('button')
 add.onclick=links.browse
 const options=root.querySelector('#overviewOptions')
 toggle.onclick=()=>{
  options.hidden=!options.hidden
  toggle.setAttribute('aria-expanded',String(!options.hidden))
 }
 const grid=root.querySelector('#all')
 const [columns,size,controls]=options.querySelectorAll('select,input')
 const fields=sdk.catalog.find(m=>m.id==='compact').settings
 for(let i=fields.columns.min;i<=fields.columns.max;i++)columns.add(new Option(i+' 列',i))
 for(const [value,label] of Object.entries(fields.size.choices))size.add(new Option(label,value))
 // Existing layouts inherit the workspace values until this panel is customized.
 const defaults=sdk.settings('compact')
 columns.value=ctx.settings.columns??defaults.columns
 size.value=ctx.settings.size??defaults.size
 controls.checked=ctx.settings.controls??defaults.controls
 if(columns.selectedIndex<0)columns.value=defaults.columns
 if(size.selectedIndex<0)size.value=defaults.size
 const cards=sdk.state.graph.decks.map(d=>{
  const card=document.createElement('article')
  card.innerHTML='<div class="line"><b></b><strong></strong><small></small></div><canvas width="400" height="225"></canvas><div class="line"><select></select><button>ロード</button><button>再生</button></div>'
  card.dataset.id=d
  card.oncontextmenu=e=>links.menus.deck(e,d)
  grid.append(card)
  const [load,play]=card.querySelectorAll('button'),select=card.querySelector('select')
  select.setAttribute('aria-label','デッキ '+d.toUpperCase()+' の素材')
  card.querySelector('b').textContent=(d.toUpperCase()+' '+(sdk.state.graph.channels?.find(c=>c.deck===d)?.name??'')).trim()
  load.onclick=()=>links.load(+select.value,null,d)
  play.onclick=()=>command(ctx,'play',null,d)
  ctx.preview(card.querySelector('canvas'),()=>d)
  return {card,d,load,play,select,title:card.querySelector('strong'),time:card.querySelector('small')}
 })
 function display(){
  grid.style.setProperty('--n',Math.min(Number(columns.value),cards.length))
  grid.dataset.size=size.value
  for(const {load} of cards)load.parentNode.hidden=!controls.checked
 }
 options.onchange=()=>{
  display()
  ctx.change({columns:Number(columns.value),size:size.value,controls:controls.checked})
 }
 display()
 function refresh(){
  const assets=links.assets().filter(x=>!x.archived)
  for(const {load,select} of cards){
   const keep=select.value
   select.replaceChildren(...assets.map(x=>new Option((x.offline?'未接続　':'')+x.name,x.id)))
   if(assets.some(x=>x.id===+keep))select.value=keep
   load.disabled=!assets.length
  }
 }
 refresh()
 tick(ctx,({deck})=>{
  for(const {card,d,play,title,time} of cards){
   const a=deck[d]
   if(!a)continue
   title.textContent=links.asset(a.id)?.name||'未ロード'
   time.textContent=(a.onAir?'ON AIR　':'')+clock(a.pos)
   card.classList.toggle('live',a.onAir)
   play.disabled=!a.id
   play.textContent=a.playing?'一時停止':'再生'
  }
 })
 return {refresh}
}
