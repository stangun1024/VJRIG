import {groupMuted,labels,source,moduleAt} from './model.mjs'
import {colors,mixer,icon} from './view.mjs'
import {panel,slider} from './panel.mjs'

export function activate(ctx){
 if(ctx.sdk.state.graph.video?.localInputs)return mixPanel(ctx)
 const {matrix}=ctx
 const {inputs,indices,data}=matrix,{rows}=data
 const {all,watch}=panel(ctx,()=>'<div class="rack layers"><span>'+icon('layers')+' LAYERS</span>'+
  [...indices].reverse().map(i=>mixer(i,inputs[i])).join('')+'</div>')
 const mixers=all('.mixer').reverse()
 for(const i of indices){
  const el=mixers[i]
  el.dataset.index=i
  const channel=data.channels?.[i]
  if(channel){
   const name=channel.name||'DECK '+inputs[i].toUpperCase()
   el.querySelector('.pick span').textContent=name
   el.querySelector('.pick').title=inputs[i].toUpperCase()+' · '+name+(channel.bus?' · '+channel.bus:'')
  }
  el.style.setProperty('--tone',colors[i%colors.length])
  el.querySelector('.pick').onclick=()=>matrix.select(i)
  for(const b of el.querySelectorAll('[data-flag]'))b.onclick=()=>matrix.dispatch(b.dataset.flag+'.'+i)
  el.querySelector('input').oninput=e=>matrix.set(i,'opacity',+e.target.value)
  el.querySelector('select').oninput=e=>matrix.set(i,'blend',e.target.value)
 }
 function paintRow(i){
  const row=rows[i],strip=mixers[i]
  strip.querySelector('select').value=row.blend
  for(const b of strip.querySelectorAll('[data-flag]')){
   const on=row[b.dataset.flag]
   b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)
  }
  slider(strip.querySelector('input'),row.opacity)
  strip.querySelector('output').textContent=row.opacity+'%'
 }
 watch(()=>{
  for(const i of indices){
   const el=mixers[i],row=rows[i]
   const signature=[row.opacity,row.blend,row.mute,row.solo].join()
   if(el.dataset.mix!==signature){paintRow(i);el.dataset.mix=signature}
   el.classList.toggle('selected',matrix.selected()===i)
   el.classList.toggle('groupMuted',groupMuted(data,i))
  }
 })
}

// The Matrix rack follows a chosen mixer. Module panels are pinned to one node.
export function mixPanel(ctx,pinned){
 const {root,sdk,matrix}=ctx
 root.getRootNode().querySelector('link').href=new URL('./panels.css',import.meta.url).href
 root.className='mix-panel'
 root.innerHTML='<div class="mix-head">'+icon('layers')+'<strong>LAYERS</strong><select aria-label="操作するミキサー"></select><button>配線 ↗</button></div>'
 const target=root.querySelector('select'),route=root.querySelector('button')
 const rack=document.createElement('div')
 rack.className='input-rack layers'
 let id,previous,order,rows=[],cross,connections
 const thumbnails=new Map()
 if(pinned){
  const preview=document.createElement('canvas')
  preview.className='module-preview'
  root.append(preview);ctx.preview(preview,()=>'video:'+pinned+'.out')
 }
 root.append(rack)
 route.onclick=()=>sdk.openVideo(id||'program')
 target.onchange=()=>{ctx.change({mix:target.value});previous=null;update()}
 function build(g,n,list){
  const ab=n.addon==='video.blend',names=labels(g,sdk.catalog)
  const indices=list.map((_,i)=>i)
  if(!ab)indices.reverse()
  rack.style.setProperty('--rows',list.length)
  rack.innerHTML=indices.map(i=>mixer(i,'')).join('')
  rows=[...rack.children].map((el,j)=>{
   const i=indices[j],s=list[i],port=source(g,id+'.'+s.key)?.split('.')[0]
   const deck=port?.startsWith('deck:')?matrix?.inputs.indexOf(port.slice(5))??-1:-1
   const name=names.get(port)??'未接続'
   const pick=el.querySelector('.pick'),blend=el.querySelector('select'),input=el.querySelector('input')
   const change=(field,value)=>sdk.mixInput(id,s.key,field,value)
   el.dataset.index=i;el.dataset.slot=s.key
   if(pinned&&port){
    let thumb=thumbnails.get(s.key)
    if(!thumb){
     thumb=document.createElement('canvas')
     thumb.className='input-preview'
     thumb.dataset.previewSize='small'
     thumbnails.set(s.key,thumb)
     ctx.preview(thumb,()=>thumb.dataset.source)
    }
    thumb.dataset.source=port.startsWith('deck:')?port.slice(5):'video:'+port+'.out'
    thumb.title=name+' ・ 合成前'
    el.prepend(thumb)
   }
   el.style.setProperty('--tone',colors[(deck<0?i:deck)%colors.length])
   pick.querySelector('span').textContent=name
   pick.title=name+(deck<0?' ・ 配線を開く':' ・ デッキを選択')
   pick.onclick=()=>deck<0?sdk.openVideo(id):matrix.select(deck)
   if(ab){
    pick.querySelector('b').textContent='AB'[i]
    blend.remove()
   }else{
    for(const delta of [1,-1]){
     const b=document.createElement('button')
     b.className='move';b.textContent=delta>0?'↑':'↓'
     b.title=name+(delta>0?' を手前へ':' を奥へ')
     b.setAttribute('aria-label',b.title)
     b.disabled=!list[i+delta]
     b.onclick=()=>change('move',delta)
     el.querySelector('.ms').before(b)
    }
    blend.oninput=()=>change('blend',blend.value)
    blend.setAttribute('aria-label',name+' ブレンド')
   }
   const flags=el.querySelectorAll('[data-flag]')
   for(const b of flags){
    b.setAttribute('aria-label',name+' '+b.title)
    b.onclick=()=>change(b.dataset.flag,b.getAttribute('aria-pressed')!=='true')
   }
   input.setAttribute('aria-label',name+' 不透明度')
   input.oninput=()=>change('opacity',+input.value)
   const out=el.querySelector('output')
   let last,lastSolo
   return (list,solo)=>{
    const row=list[i]
    el.classList.toggle('selected',deck>=0&&matrix.selected()===deck)
    if(last===row&&lastSolo===solo)return
    last=row;lastSolo=solo
    el.classList.toggle('silenced',!!row.mute||solo&&!row.solo)
    for(const b of flags){
     const on=!!row[b.dataset.flag]
     b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)
    }
    blend.value=row.blend
    if(!input.matches(':active'))slider(input,Math.round(row.opacity))
    else input.style.setProperty('--fill',input.value+'%')
    out.textContent=Math.round(row.opacity)+'%'
   }
  })
  cross=null
  if(ab){
   rack.insertAdjacentHTML('beforeend','<div class="line mix-cross"><b>A</b><input type="range" aria-label="A/B MIX ・ B"><b>B</b><output></output><button>CUT</button><button>AUTO</button></div>')
   cross=rack.querySelector('.mix-cross input')
   const dispatch=(type,key,v)=>sdk.controls.dispatch('/vj/'+type+'/mixer/'+n.id+'/'+key,v).catch(e=>sdk.notice(e.message))
   cross.oninput=()=>dispatch('set','crossfade',+cross.value/100)
   for(const b of rack.querySelectorAll('.mix-cross button'))b.onclick=()=>dispatch('cmd',b.textContent.toLowerCase())
  }
 }
 function update(){
  const {graph:g,moduleValues:v}=sdk.state
  if(previous!==g){
   const nodes=g.video?.nodes.filter(n=>['video.mix','video.blend'].includes(n.addon))??[]
   id=pinned||ctx.settings.mix||(nodes.length?'node:'+nodes[0].id:'')
   target.replaceChildren(...nodes.map(n=>new Option(n.name,'node:'+n.id)))
   if(!nodes.some(n=>'node:'+n.id===id))target.add(new Option('接続先なし',id))
   target.value=id;target.disabled=!!pinned||nodes.length<2&&!ctx.settings.mix
   target.title=target.selectedOptions[0].text
  }
  const n=moduleAt(g,id)
  if(!n||!['video.mix','video.blend'].includes(n.addon)){
   if(previous!==g)rack.textContent='配線 ↗ から MIX を追加してください'
   previous=g;order=null;return
  }
  const list=v?.['inputs:'+id]??n.settings.slots
  const signature=list.map(s=>s.key).join()
  if(previous!==g||order!==signature){
   const names=labels(g,sdk.catalog)
   const next=JSON.stringify([id,n.addon,g.decks,...list.map(s=>{
    const port=source(g,id+'.'+s.key)?.split('.')[0]
    return [port,names.get(port)]
   })])
   if(connections!==next||order!==signature)build(g,n,list)
   connections=next
   previous=g;order=signature
  }
  const solo=list.some(s=>s.solo)
  for(const paint of rows)paint(list,solo)
  if(cross){
   const amount=Math.round(v?.[id]??n.settings.amount)
   slider(cross,amount);cross.parentNode.querySelector('output').textContent=amount+'%'
  }
 }
 ctx.subscribe(update)
 update()
}
