import {usesMixNodes} from '../sdk/compatibility.mjs'
import {assistantPanels,canAddPanel,deckKey,deckSettings} from './panel-behavior.mjs'
import {normalizeSearch,searchQuery} from './search.mjs'
import {routingInfo} from './channel-model.mjs'
import {item,insert,move,panels,locate,normalize} from './layout-tree.mjs'
import {labels,inputs,wire,source,validateComposition} from './composition.mjs'
import {resolvedLinks,autoRoutes} from './video-graph.mjs'
import {validate} from './graph.mjs'

export function libraryView(files,{query='',offset=0}){
 const {matches:matchesQuery}=searchQuery(query)
 const matches=files.filter(x=>{
  if(x.archived)return false
  const text=normalizeSearch([x.name,...x.tags,...x.cues.filter(c=>c.approved).map(c=>c.name)].join(' '))
  return matchesQuery([text])
 })
 return {total:matches.length,offset,assets:matches.slice(offset,offset+50).map(({id,name,tags,fav,revision,offline})=>({id,name,tags,fav,revision,offline}))}
}
export function editAssets(view,edits,parse){
 const lines=[],seen=new Set()
 const changes=edits.map(({id,name,fav,addTags=[],removeTags=[]})=>{
  const old=view.assets.find(x=>x.id===id)
  if(!old||seen.has(id))throw Error('検索結果の素材IDを重複なく指定してください')
  seen.add(id)
  const remove=parse(removeTags.join(',')),add=parse(addTags.join(','))
  const tags=[...new Set([...old.tags.filter(t=>!remove.includes(t)),...add])]
  const next={id,revision:old.revision,name:name?.trim()??old.name,fav:fav??old.fav,tags}
  const diff=[]
  if(old.name!==next.name)diff.push('表示名 → '+next.name)
  if(old.fav!==next.fav)diff.push('お気に入り '+(fav?'ON':'OFF'))
  for(const t of tags)if(!old.tags.includes(t))diff.push('＋ '+t)
  for(const t of old.tags)if(!tags.includes(t))diff.push('− '+t)
  if(!diff.length)throw Error(old.name+' は変更がありません')
  lines.push('#'+id+' '+old.name+'　'+diff.join(' / '))
  return next
 })
 return {changes,lines}
}

export function layoutView(snapshot,specs,decks){
 if(!snapshot?.tree)throw Error('ページのある演奏画面を開いてください')
 function describe(node,path){
  if(node.tabs)return {active:node.active,tabs:node.tabs.map(p=>({
   id:p.id,addon:p.addon,title:p.title||specs.get(p.addon)?.title||p.addon,target:p.settings.target??p.settings.deck
  }))}
  return {split:path,dir:node.dir,ratio:node.ratio,first:describe(node.first,path+'1'),second:describe(node.second,path+'2')}
 }
 const existing=panels(snapshot.tree)
 const addable=assistantPanels.filter(id=>canAddPanel(id,specs,existing))
  .map(id=>({id,title:specs.get(id).title,requiresDeck:!!deckKey(id)}))
 return {decks,page:snapshot.currentPage,pages:snapshot.pages?.map(({id,name})=>({id,name})),tree:describe(snapshot.tree,'root'),addable}
}
export function arrange(snapshot,specs,edits,decks){
 if(!snapshot?.tree)throw Error('ページのある演奏画面を開いてください')
 let tree=structuredClone(snapshot.tree)
 const lines=[]
 const title=p=>(p.title||specs.get(p.addon)?.title||p.addon)+(p.settings.target?' · '+p.settings.target:'')+' ('+p.id.slice(0,6)+')'
 const sides={left:'左',right:'右',top:'上',bottom:'下',tab:'タブ'}
 for(const edit of edits){
  const {id,addon,target,side,split,ratio,deck}=edit
  if(split&&ratio!=null&&Object.keys(edit).length===2){
   if(!/^root[12]*$/.test(split))throw Error('分割位置を確認してください')
   let node=tree
   for(const n of split.slice(4))node=node?.[n==='1'?'first':'second']
   if(!node?.dir)throw Error('分割がありません')
   lines.push(split+'（'+title(panels(node)[0])+' など）'+(node.dir==='x'?'左':'上')+'側 '+Math.round(node.ratio*100)+'% → '+Math.round(ratio*100)+'%')
   node.ratio=ratio
   continue
  }
  if(!side||!target||!!id===!!addon||Object.keys(edit).length!==(deck?4:3)||deck&&id||id===target||!locate(tree,target))throw Error('移動・追加先を確認してください')
  const at=panels(tree).find(p=>p.id===target)
  if(id){
   const p=panels(tree).find(p=>p.id===id)
   if(!p)throw Error('移動するパネルがありません')
   lines.push(title(p)+' → '+title(at)+' の'+sides[side]+'に移動')
   tree=move(tree,id,target,side)
  }else{
   if(!assistantPanels.includes(addon)||!canAddPanel(addon,specs,panels(tree)))throw Error('追加可能なパネルを指定してください')
   if(deckKey(addon)?!decks.includes(deck):!!deck)throw Error('追加するパネルのデッキを確認してください')
   const settings=deck?deckSettings(addon,deck):{}
   lines.push(specs.get(addon).title+(deck?' · '+deck.toUpperCase():'')+' → '+title(at)+' の'+sides[side]+'に追加')
   tree=insert(tree,item(addon,settings),target,side)
  }
 }
 return {tree:normalize(tree,specs),lines}
}

export function routingView(g,catalog){
 return {buses:routingInfo(g).buses,channels:g.channels,ports:Array.from(labels(g,catalog),([id,title])=>({
  title,output:id+'.out',inputs:inputs(g,catalog,id).map(key=>id+'.'+key)
 })),links:resolvedLinks(g)}
}
export function route(g,catalog,edits){
 const next=structuredClone(g),lines=[]
 for(const e of edits){
  if(Object.keys(e).length!==2)throw Error('デッキとバス、または入出力端子を指定してください')
  if(e.deck&&e.bus){
   if(usesMixNodes(next.video))throw Error('映像ノードの端子を指定してください')
   const row=next.channels?.find(c=>c.deck===e.deck)
   if(!row)throw Error('デッキがありません')
   lines.push('デッキ '+e.deck.toUpperCase()+'　'+row.bus+' → '+e.bus)
   row.bus=e.bus
  }else{
   const {from,to}=e,{ports}=routingView(next,catalog)
   if(!ports.some(p=>p.inputs.includes(to))||from!=='auto'&&!ports.some(p=>p.output===from))throw Error('映像端子を確認してください')
   if(from==='auto'&&!autoRoutes(next).has(to))throw Error('この入力には自動配線がありません')
   const before=source(next,to)
   wire(next,to,from==='auto'?null:from)
   lines.push(to+'　'+(before??'未接続')+' → '+(source(next,to)??'未接続')+(from==='auto'?'（自動）':''))
  }
 }
 validateComposition(next,catalog)
 validate(next,catalog)
 return {lines,next}
}
