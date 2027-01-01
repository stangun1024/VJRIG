import {connect} from './shared.mjs'
export function activate(ctx){
 const {sdk,root,signal,settings,links}=ctx
 root.innerHTML='<div class="line"><select aria-label="検索元"></select><input type="search" aria-label="候補検索" placeholder="曲名・素材名・タグ・キュー"></div>'+
  '<div class="line"><small></small><button>再検索</button></div><div class="results list"></div>'
 const player=root.querySelector('select'),query=root.querySelector('input'),label=root.querySelector('small')
 const results=root.querySelector('.results')
 const target=connect(ctx,[['select','選択だけ']],'select')
 function show(rows){
  results.replaceChildren()
  label.textContent=rows.length?'候補 '+rows.length+' 件（最大24件）':player.value&&!query.value?'楽曲情報を待っています':'候補なし'
  for(const a of rows){
   const b=document.createElement('button')
   const asset=links.asset(a.assetId)
   const name=document.createElement('span'),hint=document.createElement('small')
   name.textContent=a.title
   hint.textContent=[a.reason,...a.tags].filter(Boolean).join(' · ')
   if(asset){
    const img=document.createElement('img')
    img.loading='lazy';img.alt='';img.width=64;img.height=36
    img.onerror=()=>img.remove()
    img.src='frame://'+a.assetId+'/'+(asset.poster||0)
    b.append(img)
   }
   name.style.cssText='display:grid;text-align:left;min-width:0'
   hint.style.cssText='overflow:hidden;text-overflow:ellipsis'
   name.append(hint);b.append(name)
   b.oncontextmenu=e=>links.menus.asset(e,a.assetId)
   b.onclick=()=>{
    const current=sdk.data.get(a.assetId),d=target()
    if(!current||current.offline||current.revision!==a.revision){
     search();return links.notice('素材が更新されました。候補を選び直してください')
    }
    if(d==='select')links.select(a.assetId)
    else if(d)links.load(a.assetId,null,d)
   }
   results.append(b)
  }
 }
 const q={type:'data',contract:'asset-query-v1'},list={type:'data',contract:'asset-list-v1'}
 const graph=sdk.components.connect({version:1,nodes:[
  {id:'source',outputs:{query:q}},{id:'library',inputs:{query:q},outputs:{rows:list}},{id:'panel',inputs:{rows:list}}],
  links:[{from:'source.query',to:'library.query'},{from:'library.rows',to:'panel.rows'}]},
  {library:(_,term)=>({rows:player.value&&!term?[]:sdk.data.search({query:term,online:true})}),panel:(_,rows)=>show(rows)},signal)
 const search=()=>graph.send('source.query',query.value.trim())
 let unwatch,timer
 function update(){
  unwatch?.()
  query.disabled=!!player.value
  if(player.value){
   let last
   unwatch=sdk.board.subscribe('player:'+player.value,data=>{
    const term=data?.loaded===false?'':data?.title??''
    if(last!==term){query.value=last=term;search()}
   },signal)
  }else{query.value=settings.query??'';search()}
 }
 sdk.board.subscribe('players',ids=>{
  const id=settings.player??''
  player.replaceChildren(new Option('手動検索',''))
  for(const n of ids??[])player.add(new Option('PLAYER '+n,n))
  if(id&&!Array.from(player.options).some(o=>o.value===id))player.add(new Option('PLAYER '+id+' 未接続',id))
  player.value=id;update()
 },signal)
 player.onchange=()=>{ctx.change({player:player.value});update()}
 query.oninput=()=>{
  ctx.change({query:query.value});clearTimeout(timer);timer=setTimeout(search,120)
 }
 root.querySelector('button').onclick=search
 return {refresh:search,dispose(){clearTimeout(timer);unwatch?.()}}
}
