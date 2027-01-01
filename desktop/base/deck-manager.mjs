import {usesMixNodes} from '../sdk/compatibility.mjs'
import {resolvedLinks} from './video-graph.mjs'
import {newChannel,modelFor,routingInfo} from './channel-model.mjs'
import {outputImpact} from './protection.mjs'
import {nameAt} from './graph.mjs'
import {channelsOf,routeGraph,nextDeck} from './routing.mjs'

export function deckManager(sdk,apply,notice){
 const open=document.querySelector('#deckManage')
 const dialog=document.createElement('dialog')
 dialog.id='deckManager'
 dialog.innerHTML=`
  <div class="dm-title"><strong>デッキ管理</strong><span id="dmCount"></span><button class="push" id="dmAdd">＋ デッキ追加</button></div>
  <div class="dm-settings">
   <label>合成方法 <select id="dmMode"></select></label>
  </div>
  <div class="dm-row dm-head"><span>手前 ↑</span><span>デッキ</span><span>表示名</span><span>送出先</span><span>合成順</span></div>
  <div id="dmRows"></div>
  <p class="dm-note"></p>
  <div class="dm-footer"><button id="dmLayers">合成レイヤー設定 ↗</button><span role="alert"></span><button id="dmCancel" class="push">キャンセル</button><button id="dmSave" class="primary">適用</button></div>`
 document.body.append(dialog)
 const $=s=>dialog.querySelector(s),list=$('#dmRows'),save=$('#dmSave'),mode=$('#dmMode')
 const ports=[],message=$('[role=alert]')
 let channels,targets,drag,confirmed=false,initial,info
 const signature=()=>JSON.stringify([channels,targets,mode.value])
 $('#dmLayers').onclick=()=>{
  if(initial!==signature()){message.textContent='デッキの変更を適用またはキャンセルしてから開いてください';return}
  dialog.close()
  sdk.openVideo(usesMixNodes(sdk.state.graph.video)?'program':'layers')
 }
 const reset=()=>{confirmed=false;message.textContent='';save.textContent='適用'}
 function move(from,to){
  if(from===to||from<0||to<0||to>=channels.length)return
  channels.splice(to,0,...channels.splice(from,1))
  draw()
 }
 function draw(){
  reset()
  const ids=channels.map(c=>c.deck).sort((a,b)=>a.length-b.length||a.localeCompare(b))
  $('#dmCount').textContent=ids.length+' 台'
  targets=targets.slice(0,Math.min(ports.length,ids.length))
  for(const [i,id] of targets.entries())if(!ids.includes(id))targets[i]=undefined
  for(const [i,p] of ports.entries()){
   if(!ids.includes(targets[i]))targets[i]=ids.find(d=>!targets.includes(d))
   p.replaceChildren(...ids.map(d=>new Option(d.toUpperCase(),d)))
   if(!targets[i])p.add(new Option('なし',''))
   p.disabled=!targets[i];p.value=targets[i]??''
   p.onchange=()=>{
    const other=targets.indexOf(p.value)
    if(other>=0)targets[other]=targets[i]
    targets[i]=p.value;draw()
   }
  }
  list.replaceChildren()
  const g=sdk.state.graph,routed=usesMixNodes(g.video)
  let wiring=[]
  if(routed){
   try{wiring=resolvedLinks(routeGraph(g,channels,targets.filter(Boolean)))}
   catch(error){message.textContent=error.message;wiring=resolvedLinks(g)}
  }
  const head=$('.dm-head').children
  head[0].textContent=routed?'段':'手前 ↑'
  head[3].textContent=routed?'映像配線':'送出先'
  head[4].textContent=routed?'表示順':'合成順'
  for(let i=channels.length-1;i>=0;i--){
   const channel=channels[i],d=channel.deck,row=document.createElement('div')
   row.className='dm-row'
   row.dataset.deck=d
   row.innerHTML='<span draggable="true" title="ドラッグで並べ替え">⠿　'+(i+1)+'</span><b></b><input maxlength="36" placeholder="表示名"><select></select><div><button>↑</button> <button>↓</button></div><button>削除</button>'
   row.querySelector('b').textContent=d.toUpperCase()
   row.classList.toggle('air',!!sdk.state.deck[d]?.onAir)
   const input=row.querySelector('input'),select=row.querySelector('select')
   for(const id of info.buses)select.add(new Option(info.labels?.[id]??id,id))
   input.value=channel.name;select.value=channel.bus
   input.oninput=()=>{channel.name=input.value;reset()}
   select.onchange=()=>{channel.bus=select.value;reset()}
   const buttons=[...row.querySelectorAll('button')]
   for(const [el,label] of [[input,'表示名'],[select,'送出先'],[buttons[0],'手前へ'],[buttons[1],'奥へ'],[buttons[2],'削除']])
    el.setAttribute('aria-label',d.toUpperCase()+' '+label)
   if(routed){
    const label=document.createElement('span')
    const links=wiring.filter(l=>l.from==='deck:'+d+'.out')
    label.textContent=links.length?links.length+' 接続':'未接続'
    label.title=links.map(l=>l.to).join(' / ')
    select.replaceWith(label)
   }
   buttons[0].disabled=i===channels.length-1
   buttons[1].disabled=!i
   buttons[2].disabled=ids.length===1
   buttons[0].onclick=()=>move(i,i+1)
   buttons[1].onclick=()=>move(i,i-1)
   buttons[2].onclick=()=>{channels.splice(i,1);draw()}
   row.ondragstart=e=>{drag=i;e.dataTransfer.setData('text/plain',d)}
   row.ondragend=()=>{drag=null}
   row.ondragover=e=>{if(drag!=null)e.preventDefault()}
   row.ondrop=e=>{e.preventDefault();e.stopPropagation();if(drag!=null)move(drag,i);drag=null}
   list.append(row)
  }
  $('.dm-note').textContent=routed?'合成順と音声は映像ノードの配線で決まります。追加したデッキは指定した MIX の空き入力に接続します。':info.notes?.[mode.value]??info.title
 }
 mode.onchange=draw
 $('#dmAdd').onclick=()=>{
  channels.push(newChannel(sdk.state.graph,nextDeck(sdk.state.graph,channels,nameAt)))
  draw();list.scrollTop=0
 }
 $('#dmCancel').onclick=()=>dialog.close()
 open.onclick=async()=>{
  if(sdk.editing())return notice('先に配置を保存・ロックするか、編集を取り消してください')
  try{
   await sdk.flush()
   const {graph}=sdk.state
   channels=channelsOf(graph).map(({deck,bus,name})=>({deck,bus,name}))
   info=routingInfo(graph)
   $('#dmLayers').textContent=usesMixNodes(graph.video)?'映像ノード ↗':'合成レイヤー設定 ↗'
   mode.replaceChildren(...Object.entries(info.modes??{}).map(([id,title])=>new Option(title,id)))
   mode.parentElement.hidden=!info.modes
   mode.value=info.mode??''
   for(const p of ports)p.parentElement.remove()
   ports.length=0
   const count=modelFor(graph).ports??2
   for(let i=0;i<count;i++){
    const label=document.createElement('label'),p=document.createElement('select')
    p.id=['dmLeft','dmRight'][i]??'dmPort'+i
    label.append((count===2?['左','右'][i]:i+1)+'の操作対象 ',p)
    $('.dm-settings').append(label);ports.push(p)
   }
   targets=graph.inputs.slice(0,count)
   draw();initial=signature();dialog.showModal()
  }catch(e){notice(e.message)}
 }
 save.onclick=async()=>{
  if(save.disabled)return
  save.disabled=true
  try{
   await sdk.flush()
   const {graph,mix}=sdk.state
   const rows=channels.map(c=>({...graph.channels?.find(old=>old.deck===c.deck),...c}))
   const next=routeGraph(graph,rows,targets.filter(Boolean),mode.value||undefined,info.fade?mix:undefined)
   const warnings=outputImpact(sdk.state,next)
   if(!graph.channels)warnings.unshift('この構成を共通ミキサーに切り替えます。従来の構成も使う場合は先に複製してください。')
   if(!confirmed&&warnings.length){
    message.textContent=warnings.join(' ')
    confirmed=true;save.textContent='変更を確定';return
   }
   dialog.close()
   await apply(next)
  }catch(e){if(dialog.open)message.textContent=e.message;else notice(e.message)}
  finally{save.disabled=false}
 }
}
