import {usesMixNodes} from '../sdk/compatibility.mjs'
import {connected} from './channel-model.mjs'
import {choicesFor,categories} from './panel-behavior.mjs'
import {button,element,inspector} from './node-fields.mjs'
import {connectionIndex,wire,disconnect,rootOf,moduleAt,createModule,removeModule,validateComposition,
 insertOnWire,restoreTargets,targetName,moduleOrigin,moduleConnections,duplicateModule} from './composition.mjs'
import {effects} from './fx.mjs'
import {channelsOf} from './routing.mjs'
import {W,H,busLabel,arrangement,placeUnpositioned,insertionLayout} from './node-layout.mjs'
import {drawWires,drawCards,wireAt} from './node-canvas.mjs'
import {nodePreview} from './node-preview.mjs'

export function nodeEditor(sdk,notice){
 const root=document.querySelector('#nodes'),{draft,catalog}=sdk
 root.innerHTML=`
 <div class="vn-tools">
  <button id="vnAdd">＋ ノード追加 ▾</button>
  <button id="vnUndo" title="Ctrl + Z">↶ 元に戻す</button>
  <button id="vnRedo" title="Ctrl + Shift + Z">↷ やり直す</button>
  <button id="vnArrange">自動整列</button>
  <span class="push" id="vnState" role="status"></span>
  <button id="vnDiscard">変更を破棄</button>
  <button id="vnSave" class="primary">保存して本番に反映</button>
 </div>
 <div class="vn-work">
  <div id="vnView" tabindex="0" aria-label="映像配線キャンバス">
   <div id="vnScene"><svg id="vnWires" width="1" height="1"></svg><div id="vnCards"></div></div>
   <div class="vn-zoom"><button id="vnMinus" aria-label="縮小">−</button><span id="vnScale"></span><button id="vnPlus" aria-label="拡大">＋</button><button id="vnFit">全体表示</button></div>
   <small class="vn-hint">点線は自動 ／ 実線は手動　・　配線を右クリックで編集　・　入力を空白へドラッグで切断</small>
   <div id="vnMenu" hidden></div>
  </div>
  <aside>
   <section><h3 class="vn-live">● PROGRAM <small id="vnLive" class="push"></small></h3><canvas id="vnProgram" width="400" height="225"></canvas></section>
   <section id="vnInspect"></section>
   <section><h3>合成レイヤー <small class="push">下ほど手前</small></h3><div id="vnLayers"></div></section>
   <section id="vnImpact"></section>
  </aside>
 </div>`
 const $=id=>root.querySelector('#vn'+id),view=$('View'),scene=$('Scene'),menu=$('Menu')
 let active=false,g,index,names,positions,selected='mix',explicit=false,line,drag,zoom=1,ox=0,oy=0,addAt,issue=''
 let initialized=false,mixInputs=[]
 const preview=nodePreview(sdk,view,$,state,notice)
 const tab=document.querySelector('nav [data-v=nodes]')
 function mark(){
  tab.classList.toggle('vn-dirty',!!sdk.editing())
  document.querySelector('nav [data-v=live]').classList.toggle('vn-dirty',!!sdk.draftPages())
 }
 function state(){
  mark()
  let problem=''
  try{if(draft.processing)validateComposition(g,catalog)}catch(e){problem=e.message}
  const dirty=sdk.editing()
  $('Undo').disabled=!draft.canUndo;$('Redo').disabled=!draft.canRedo
  $('Save').disabled=!!problem||!dirty;$('Discard').disabled=!dirty
  const message=issue||problem||preview.error||(dirty?'下書き・未保存':'保存済み')
  $('State').textContent=message;$('State').title=message
  $('State').classList.toggle('warn',!!(dirty||issue||problem||preview.error))
  const impact=$('Impact')
  impact.replaceChildren(element('h3','保存対象'))
  impact.append(element('p',sdk.draftPages()||'ページ配置の変更なし'))
  if(draft.processing){
   if(usesMixNodes(g.video))impact.append(element('p','メイン映像への配線と合成比率は本番音声にも反映されます。'))
   const affected=g.layers.map(l=>names.get('layer:'+l.id))
   impact.append(element('p','全ページ共通 ・ '+(affected.join('、')||'合成レイヤーなし')+' ／ PROGRAM・外部出力'))
  }
  impact.append(element('p','映像配線 → 直接合成 → 合成レイヤー → ロゴ・文字 → PROGRAM'))
 }
 function update(fn,rebuild=true){
  try{draft.edit(fn);issue='';draw(rebuild)}catch(e){issue=e.message;state()}
 }
 function saveView(move){
  draft.edit(x=>{
   x.nodeView={...x.nodeView,zoom,ox,oy}
   if(move)x.nodeView.positions=structuredClone(positions)
  })
  state()
 }
 function transform(){
  scene.style.transform='translate('+ox+'px,'+oy+'px) scale('+zoom+')'
  $('Scale').textContent=Math.round(zoom*100)+'%'
  view.style.backgroundPosition=ox+'px '+oy+'px'
 }
 function fit(layout=positions){
  const all=Object.values(layout)
  const x=all.map(p=>p[0]),y=all.map(p=>p[1]),a=Math.min(...x),b=Math.min(...y)
  const w=Math.max(...x)-a+W,h=Math.max(...y)-b+H
  zoom=Math.max(.08,Math.min(1.35,(view.clientWidth-86)/w,(view.clientHeight-94)/h))
  ox=(view.clientWidth-w*zoom)/2-a*zoom;oy=(view.clientHeight-h*zoom-42)/2-b*zoom
  transform()
 }
 function scale(f,x=view.clientWidth/2,y=view.clientHeight/2){
  const next=Math.max(.08,Math.min(2.5,zoom*f))
  ox=x-(x-ox)*next/zoom;oy=y-(y-oy)*next/zoom;zoom=next;transform()
 }
 function local(e){const r=view.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
 function world([x,y]){return [(x-ox)/zoom,(y-oy)/zoom]}
 function wires(){drawWires($('Wires'),g,index,positions,line,drag)}
 function select(id,center=false){
  if(!active)return
  line=null
  if(id==='layers'){
   $('Layers').scrollIntoView({block:'nearest'})
   id=g.layers.length?'layer:'+g.layers[0].id:'program'
  }
  if(!positions[id])return
  selected=id;explicit=true
  for(const el of $('Cards').children)el.classList.toggle('selected',el.dataset.id===id)
  if(center){
   const [x,y]=positions[id]
   const sx=x*zoom+ox,sy=y*zoom+oy
   if(sx<0||sx+W*zoom>view.clientWidth||sy<0||sy+H*zoom>view.clientHeight){
    ox=view.clientWidth/2-(x+W/2)*zoom;oy=view.clientHeight/2-(y+H/2)*zoom;transform()
   }
  }
  sidebar();wires()
 }
 function cut(to){
  line=null;menu.hidden=true;view.focus()
  update(x=>disconnect(x,to))
 }
 function erase(id=selected){
  if(line)return cut(line)
  const node=moduleAt(g,id)
  if(!node)return
  const refs=sdk.moduleReferences(id)
  const fx=node.addon==='video.fx'
  if(refs.length&&(!fx||sdk.moduleReferences(id,true).length)){issue='使用中のパネルを外してください　'+refs.join('、');state();return}
  const {upstream,outs}=moduleConnections(g,id)
  if(outs.length||refs.length){
   const dialog=element('dialog',null,'dk-dialog')
   dialog.append(element('h3',names.get(id)+' を削除'))
   if(refs.length)dialog.append(element('p','保存時に操作パネルも外します　'+refs.join('、')))
   if(outs.length)dialog.append(element('p',outs.map(l=>names.get(rootOf(l.to))).join('、')+' の入力を変更します。'))
   if(upstream&&outs.length)dialog.append(button('入力映像をつなぎ直す',()=>{dialog.close();update(x=>removeModule(x,id,true))}))
   dialog.append(button(outs.length?'接続も外す':'削除',()=>{dialog.close();update(x=>removeModule(x,id))}),button('キャンセル',()=>dialog.close()))
   root.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal()
  }else update(x=>removeModule(x,id))
 }
 function sidebar(){
  const box=$('Inspect'),layers=$('Layers'),id=selected
  box.replaceChildren(element('h3',names.get(id)))
  inspector(box,g,catalog,id,(fn,rebuild=false)=>update(fn,rebuild),index)
  if(id==='mix'){
   for(const {deck,bus} of mixInputs){
    const to='mix.deck:'+deck
    const from=index.source(to),name=from?names.get(rootOf(from)):'未接続'
    box.append(element('div',name+' → '+deck.toUpperCase()+' 段（'+busLabel(bus,g)+'）','vn-mix-source'))
   }
   box.append(element('p',mixInputs.length?'配線を選んで Delete で切断。未接続の入力を右クリックすると自動配線に戻せます。':'MIX に接続されたデッキはありません。'))
  }
  const node=moduleAt(g,id)
  if(node){
   if(node.addon==='video.fx')box.append(button('FX を複製',()=>update(x=>{
    const spec=catalog.find(s=>s.id===node.addon)
    selected=duplicateModule(x,spec,id)
   })))
   const del=button('ノードを削除',()=>erase(id))
   del.className='danger';box.append(del)
  }
  layers.replaceChildren()
  if(!g.layers.length)layers.append(element('p','映像や文字を重ねるには「＋ ノード追加」からレイヤーを追加します。'))
  const reorder=(i,j)=>update(x=>x.layers.splice(j,0,...x.layers.splice(i,1)))
  g.layers.forEach((l,i)=>{
   const key='layer:'+l.id,r=element('div',null,'vn-layer')
   const b=button(names.get(key),()=>select(key,true))
   b.classList.toggle('on',id===key)
   r.draggable=true
   r.ondragstart=e=>e.dataTransfer.setData('application/x-vj-layer',String(i))
   r.ondragover=e=>e.preventDefault()
   r.ondrop=e=>{
    const from=e.dataTransfer.getData('application/x-vj-layer')
    if(from!==''){e.preventDefault();e.stopPropagation();reorder(+from,i)}
   }
   const up=button('↑',()=>reorder(i,i-1),'奥へ'),down=button('↓',()=>reorder(i,i+1),'手前へ')
   up.disabled=!i;down.disabled=i===g.layers.length-1
   r.append(b,up,down);layers.append(r)
  })
 }

 function draw(rebuild=true,restore=false){
  if(!active)return
  g=draft.graph();index=connectionIndex(g,catalog);names=index.names
  mixInputs=channelsOf(g).filter(c=>connected(g,c))
  positions=arrangement(g,catalog,names,index)
  const moved=placeUnpositioned(positions,g.nodeView?.positions)
  if(!names.has(selected)){
   selected=names.has('mix')?'mix':names.has('node:'+g.video?.autoMix)?'node:'+g.video.autoMix:'program'
   explicit=false
  }
  if(line&&!index.source(line))line=null
  const cards=drawCards($('Cards'),g,catalog,{
   index,positions,selected,mixInputs,processing:draft.processing,select,update
  },preview.canvases)
  if(!initialized||restore){
   if(g.nodeView?.zoom)({zoom,ox,oy}=g.nodeView)
   else fit()
   initialized=true
  }
  if(moved&&Object.values(positions).some(([x,y])=>x*zoom+ox<0||y*zoom+oy<0||
   (x+W)*zoom+ox>view.clientWidth||(y+H)*zoom+oy>view.clientHeight))fit()
  transform();wires();if(rebuild)sidebar()
  preview.sync(g,cards,index);state()
 }
 function insertEffect(to,spec,settings={},existing){
  const from=index.source(to)
  if(!from)return
  const {saved,x,y}=insertionLayout(positions,from,to,existing)
  update(next=>{
   const id=existing??createModule(next,spec,{settings})
   insertOnWire(next,id,to)
   saved[id]=[x,y]
   fit(saved)
   next.nodeView={positions:saved,zoom,ox,oy}
   selected=id;explicit=true;line=null
  })
  if(!issue)$('Inspect').scrollIntoView({block:'nearest'})
  else draw()
 }
 function placeMenu(x,y){
  menu.hidden=false
  menu.style.left=Math.max(0,Math.min(view.clientWidth-menu.offsetWidth,x))+'px'
  menu.style.top=Math.max(0,Math.min(view.clientHeight-menu.offsetHeight,y))+'px'
 }
 function wireMenu(to,x,y){
  const from=index.source(to)
  line=from?to:null;wires()
  const manual=g.video?.links.some(l=>l.to===to)
  const title=from?(manual?'手動　':'自動　')+names.get(rootOf(from))+' → ':'未接続　'
  menu.replaceChildren(element('small',title+targetName(to,names,g)))
  function action(label,run){
   const b=button(label,()=>{menu.hidden=true;view.focus();run()})
   menu.append(b)
  }
  if(from)action('接続を解除',()=>cut(to))
  if(manual||!from){
   const targets=restoreTargets(g,to)
   for(const dest of targets)action('自動配線に戻す'+(targets.length>1?' ・ '+targetName(dest,names,g):''),()=>{
    line=null;update(next=>wire(next,dest,''))
   })
  }else action('手動配線に切り替え',()=>{line=null;update(next=>wire(next,to,from))})
  if(from){
   const fx=choicesFor(catalog,g).find(s=>s.id==='video.fx')
   if(fx){
    menu.append(element('small','エフェクトを挿入'))
    for(const [effect,label] of Object.entries(effects))action(label,()=>insertEffect(to,fx,{effect}))
   }
   action('ノードを選んで挿入…',()=>addMenu(x,y))
  }
  placeMenu(x,y)
  menu.querySelector('button')?.focus()
 }
 function addMenu(x,y,center=false){
  addAt=world(center?[view.clientWidth/2,view.clientHeight/2]:[x,y])
  const search=element('input'),list=element('div')
  search.type='search';search.placeholder='ノードを検索'
  const origin=line?index.source(line):explicit?moduleOrigin(g,selected):null
  const hint=element('small',origin?'入力　'+names.get(rootOf(origin)):'入力は追加後に接続')
  menu.replaceChildren(search,hint,list)
  const available=choicesFor(catalog,g)
  function freePosition(){
   const position=[addAt[0]-W/2,addAt[1]-H/2]
   while(Object.values(positions).some(([a,b])=>Math.abs(a-position[0])<24&&Math.abs(b-position[1])<24)){
    position[0]+=32;position[1]+=32
   }
   return position
  }
  function results(){
   list.replaceChildren()
   const query=search.value.toLowerCase()
   const choices=available.filter(s=>(!line||s.kind==='video'&&s.input.includes('in'))&&s.title.toLowerCase().includes(query))
   const preset='FX ＋ 映像レイヤー'
   const fxSpec=available.find(s=>s.id==='video.fx'),layerSpec=available.find(s=>s.id==='route')
   if(!line&&fxSpec&&layerSpec&&preset.toLowerCase().includes(query)){
    const b=button(preset,()=>{
     menu.hidden=true
     update(x=>{
      const sources=origin&&origin!=='program.out'?{in:origin}:{}
      const fx=createModule(x,fxSpec,{sources,settings:{effect:'mono'},position:freePosition()})
      moduleAt(x,fx).resolution='auto'
      createModule(x,layerSpec,{sources:{in:fx+'.out'},settings:{x:1248,y:36}})
      selected=fx;explicit=true
     })
    })
    b.dataset.add='fx-layer';list.append(element('small','プリセット'),b)
   }
   for(const [kind,title] of Object.entries(categories)){
    const subset=choices.filter(s=>s.behavior===kind)
    if(!subset.length)continue
    list.append(element('small',title))
    for(const s of subset){
     const b=button(s.title,()=>{
      menu.hidden=true
      if(line)return insertEffect(line,s)
      const position=freePosition()
      const from=(s.id==='route'&&origin==='program.out')?null:origin
      const sources=from&&(s.id==='route'||s.kind==='video'&&s.input.includes('in'))?{in:from}:{}
      const settings=s.input.includes('deck')&&origin?.startsWith('deck:')?{deck:rootOf(origin).slice(5)}:{}
      const to=explicit&&selected.startsWith('layer:')?selected+'.in':null
      const targets=to&&sources.in&&s.kind==='video'?[to]:[]
      update(x=>{
       selected=createModule(x,s,{position,sources,targets,settings})
       explicit=true;line=null
      })
      $('Inspect').scrollIntoView({block:'nearest'})
     })
     b.dataset.add=s.id;list.append(b)
    }
   }
  }
  search.oninput=results;results()
  placeMenu(x,y);search.focus()
 }
 $('Add').onclick=()=>menu.hidden?addMenu(10,5,true):menu.hidden=true
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#vnMenu,#vnAdd'))menu.hidden=true})
 view.oncontextmenu=e=>{
  e.preventDefault()
  if(drag||menu.contains(e.target))return
  const to=wireAt(e)?.dataset.to??e.target.closest('.in')?.dataset.input
  if(to&&(index.source(to)||index.defaults.has(to)))wireMenu(to,...local(e))
  else{line=null;wires();addMenu(...local(e))}
 }
 $('Minus').onclick=()=>{scale(.85);saveView()}
 $('Plus').onclick=()=>{scale(1/.85);saveView()}
 $('Fit').onclick=()=>{fit();saveView()}
 $('Arrange').onclick=()=>{positions=arrangement(g,catalog,names,index);fit();saveView(true);draw()}
 $('Undo').onclick=()=>{draft.undo();line=null;issue='';draw(true,true)}
 $('Redo').onclick=()=>{draft.redo();line=null;issue='';draw(true,true)}
 $('Save').onclick=()=>sdk.finishEditing(true).catch(e=>{issue=e.message;state();notice(issue)})
 $('Discard').onclick=()=>sdk.finishEditing(false)
 view.onwheel=e=>{
  if(menu.contains(e.target)||drag)return
  e.preventDefault();scale(e.deltaY>0?.9:1/.9,...local(e));saveView()
 }
 view.onpointerdown=e=>{
  if(e.button!==0||drag||e.target.closest('#vnMenu,.vn-zoom'))return
  const input=e.target.closest('.in')?.dataset.input
  if(input){
   if(!index.source(input))return
   e.preventDefault();view.focus()
   drag={kind:'detach',to:input,start:local(e)}
   view.setPointerCapture(e.pointerId)
   line=input;wires()
   $('State').textContent='空白へドラッグして切断 ／ Esc でキャンセル'
   return
  }
  const el=e.target.closest('.vn-node'),id=el?.dataset.id
  issue='';line=wireAt(e)?.dataset.to;view.focus()
  if(line){wires();$('State').textContent='Delete で切断 ／ 右クリックで編集 ／ ノード追加で途中に挿入';return}
  if(!el){explicit=false;wires();state()}
  const kind=!el?'pan':e.target.closest('.out')?'wire':'move'
  if(el)select(id)
  const start=local(e),[x,y]=world(start)
  drag={id,kind,start,x,y,origin:el?[...positions[id]]:[ox,oy]}
  view.setPointerCapture(e.pointerId)
  if(kind==='wire')for(const p of view.querySelectorAll('.in'))p.classList.toggle('target',index.allowed(id+'.out',p.dataset.input))
 }
 let hovered
 function hover(hit){
  if(hovered===hit)return
  hovered?.classList.remove('hover')
  hovered=hit
  hovered?.classList.add('hover')
 }
 view.onpointerleave=()=>hover(null)
 view.onpointermove=e=>{
  if(!drag){hover(wireAt(e));return}
  const p=local(e),[dx,dy]=p.map((v,i)=>v-drag.start[i])
  if(drag.kind==='detach'){
   drag.end=Math.hypot(dx,dy)>=6?world(p):null
   wires();return
  }
  const [a,b]=drag.origin
  if(drag.kind==='pan'){ox=a+dx;oy=b+dy;transform();return}
  if(drag.kind==='move'){
   const el=$('Cards').querySelector('.selected'),x=a+dx/zoom,y=b+dy/zoom
   positions[drag.id]=[x,y];el.style.left=x+'px';el.style.top=y+'px'
   if(drag.id.startsWith('node:')&&index.inputs(drag.id).includes('in')){
    const over=document.elementsFromPoint(e.clientX,e.clientY).find(p=>p.matches('#vnWires [data-to]'))
    const to=over?.dataset.to,from=to&&index.source(to)
    drag.insert=from&&rootOf(to)!==drag.id&&rootOf(from)!==drag.id?to:null
   }
  }else [drag.x,drag.y]=world(p)
  wires()
 }
 function finish(e){
  if(!drag)return
  const {id,kind,origin,insert,to,end}=drag;drag=null
  for(const p of view.querySelectorAll('.target'))p.classList.remove('target')
  if(e?.type==='pointerup'){
   if(kind==='detach'){
    const hit=document.elementFromPoint(e.clientX,e.clientY)
    if(end&&hit?.matches('#vnView,#vnScene,#vnCards,#vnWires'))cut(to)
    else state()
   }else if(kind==='wire'){
    const to=document.elementFromPoint(e.clientX,e.clientY)?.closest('.in')?.dataset.input
    if(to)update(x=>{wire(x,to,id+'.out');selected=rootOf(to);explicit=true})
   }else if(insert){
    positions[id]=origin
    insertEffect(insert,null,{},id)
   }else{
    const p=kind==='pan'?[ox,oy]:positions[id]
    if(p[0]!==origin[0]||p[1]!==origin[1])saveView(kind==='move')
   }
  }else{
   if(kind==='pan')[ox,oy]=origin
   draw()
  }
  wires()
 }
 view.onpointerup=view.onpointercancel=view.onlostpointercapture=finish
 window.addEventListener('blur',()=>finish())
 root.onkeydown=e=>{
  if(e.isComposing||e.target.closest('dialog'))return
  if(e.key==='Escape'){finish();menu.hidden=true;line=null;wires();state();return}
  if(e.target.matches('input,select,textarea')||drag)return
  if(e.key==='Delete'){e.preventDefault();if(!e.repeat)erase()}
  if(e.ctrlKey&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'Redo':'Undo').click()}
 }
 return {
  show(on){
   if(on===active)return
   active=on;menu.hidden=true
   if(on){issue='';draw()}
   else{drag=null;preview.stop()}
  },
  mark,select:id=>select(id,true),
  refresh(){issue='';mark();draw(true,true)},
  targets:request=>active?preview.targets(request):{},
  target:id=>active?preview.canvases[id]:null
 }
}
