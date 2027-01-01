import {contextMenu} from '../../base/context-menu.mjs'

const action=(label,run,group=false,danger=false)=>({label,run,group,danger})
const cmd=(label,op,value,group,danger)=>action(label,()=>command(op,value),group,danger)
const favoriteLabel=on=>on?'お気に入りから外す':'お気に入りに追加'

export function contextActions(links){
 function asset(e,id,region=null,{manage=false,place,source,highlight}={}){
  const x=file(id)
  if(!x?.id)return
  if(manage&&!libraryManager.contains(id))libraryManager.pick(id,{})
  const ids=manage?libraryManager.dragIds(id):[id]
  const c=x.cues.find(row=>row.id===region),revision=x.revision
  if(region!=null&&!c)return
  const many=ids.length>1,title=many?ids.length+' 件の素材':c?c.name+' · '+x.name:x.name
  const valid=()=>file(id)?.revision===revision&&(!manage||libraryManager.contains(id)&&
   String(ids)===String(libraryManager.dragIds(id)))
  const rows=[]
  if(!many){
   const select=d=>{
    const result=d?links.load(id,region,d):links.select(id,region)
    if(source)vj.board.select(source,id,region)
    highlight?.()
    return result
   }
   if(!x.archived&&!x.offline&&(!c||c.approved)){
    for(const d of D){
     const name=db.graph.channels?.find(row=>row.deck===d)?.name
     const label=d.toUpperCase()+(name?' · '+name:'')+' にロード'
     rows.push(action(label,()=>select(d)))
    }
    if(place)rows.push(action('クリップ枠に配置',place))
   }
   if(!manage)rows.push(action(c?'キューを選択':'素材を選択',()=>select(),true))
   if(c)rows.push(action('キューを編集…',()=>links.edit(id,'cue',c.id),true))
   else if(!x.archived)rows.push(action('キューを追加…',()=>links.edit(id,'cue'),true))
   if(!x.archived){
    rows.push(action('素材情報・タグを編集…',()=>links.edit(id,'edit')))
    if(x.offline)rows.push(action('完全コピーを再リンク…',()=>links.edit(id,'relink')))
    if(!manage)rows.push(action('プレイリストの登録先…',()=>links.edit(id,'membership')),
     cmd(favoriteLabel(x.fav),'fav',id))
   }
   if(c&&!x.archived)rows.push(action('共通キューを削除…',()=>{
    if(selected!==id)choose(id)
    command('removeCue',c.id)
   },true,true))
  }
  if(manage){
   if(x.archived)rows.push(cmd('復元','restoreAssets'))
   else{
    rows.push(cmd(favoriteLabel(ids.every(n=>file(n).fav)),'batchFavorite',null,true),
     many&&cmd('タグを追加…','batchTag'),cmd('プレイリストに追加…','addToTab'),
     collections.has(folder)&&cmd('このリストから外す','removeFromTab'),
     cmd('ライブラリから削除…','deleteAssets',null,true,true))
   }
  }
  contextMenu(e,title,rows,valid)
 }
 function playlist(e,key){
  const item=collections.get(key)
  if(item)contextMenu(e,item.name,[
   cmd('名前を変更…','editFolder',key),cmd('新規プレイリスト…','newFolder'),
   cmd('プレイリストを削除…','deleteFolder',key,true,true)
  ],()=>collections.get(key)===item)
 }
 function deckMenu(e,d,slot){
  if(d==='program')return contextMenu(e,'PROGRAM',[cmd('出力モニターを開く','output'),cmd('外部出力の設定…','routing')])
  const a=deck[d]
  if(!a)return
  const x=file(a.id),title='デッキ '+d.toUpperCase(),current=()=>deck[d]?.id===a.id&&deck[d].serial===a.serial
  if(slot&&x?.id){
   const c=x.cues.find(row=>row.slot===slot)
   const rows=c?[
    action('キューを編集…',()=>links.edit(x.id,'cue',c.id)),
    c.approved&&action('ここから再生',()=>play(d,c)),
    action('共通キューを削除',()=>clearPad(d,slot),true,true)
   ]:[action('現在位置を登録',()=>hotCue(d,slot))]
   const revision=x.revision
   return contextMenu(e,title+' · '+slot+(c?'　'+c.name:''),rows,()=>current()&&file(a.id)?.revision===revision)
  }
  const rows=[]
  if(x?.id){
   const listen=vj.state.audio.enabled.includes(d)
   rows.push(action(a.playing?'一時停止':'再生',()=>send(a.playing?'pause':'start',null,d)),cmd('先頭へ戻す','home',d),
    action(a.loop?'ループを解除':'ループを有効にする',()=>{if(deck[d].loop===a.loop)command('loop',d)}),
    action(a.lock?'ニードルロックを解除':'ニードルロックを有効にする',()=>{if(deck[d].lock===a.lock)command('needle',d)}),
    action('等速に戻す',()=>send('tempo',{percent:0,range:deck[d].range},d)),
    action(listen?'ヘッドホン CUE を解除':'ヘッドホン CUE をオン',()=>{if(vj.state.audio.enabled.includes(d)===listen)links.listen(d)},true),
    cmd('デッキを拡大','full',d),
    action('素材情報・タグを編集…',()=>links.edit(x.id,'edit'),true))
  }
  const picked=vj.board.read('browser'),next=file(picked?.assetId)
  if(next?.id&&!next.archived&&!next.offline){
   const region=next.cues.find(c=>c.id===picked.cueId)
   if(!picked.cueId||region?.approved)rows.push(action('選択をロード　'+(region?.name??next.name),
    ()=>links.load(next.id,picked.cueId,d),true))
  }
  if(!rows.length)rows.push(cmd('素材を追加…','add'))
  contextMenu(e,title+(x?.id?'　'+x.name:''),rows,current)
 }
 document.addEventListener('contextmenu',e=>{
  if(e.defaultPrevented||!vj.inputReady()||$('dialog[open]'))return
  const t=e.target,card=t.closest('#results .asset'),row=t.closest('#cues .cue')
  const list=t.closest('#folders [data-folder],#tabList [data-folder]'),panel=t.closest('.deck[data-deck]')
  if(card)return asset(e,+card.dataset.v,null,{manage:page==='library'})
  if(row)return asset(e,selected,+row.dataset.v)
  if(t.closest('#inspector #info'))return asset(e,selected,cue)
  if(list)return playlist(e,list.dataset.folder)
  if(panel)return deckMenu(e,panel.dataset.deck,+t.closest('.pad')?.dataset.slot)
  if(t.closest('#programView'))return deckMenu(e,'program')
  if(t.closest('#workspace'))return contextMenu(e,db.title,[
   cmd('名前を変更…','renameWorkspace'),cmd('複製…','copyWorkspace'),
   cmd('新規ワークスペース…','newWorkspace',null,true),cmd('ワークスペースを切り替え…','workspace')
  ])
  const addon=t.closest('#modules .addonRow')
  if(addon){
   const items=[...addon.querySelectorAll('.addonActions button[data-act]:enabled')].map(b=>{
    const label=b.matches('[role=switch]')?(b.getAttribute('aria-checked')==='true'?'無効にする':'有効にする'):b.textContent.trim()
    return action(label,()=>b.click())
   })
   return contextMenu(e,addon.querySelector('strong').textContent,items)
  }
  if(t.closest('#results'))contextMenu(e,'素材ライブラリ',[
   cmd('素材を追加…','add'),cmd('新規プレイリスト…','newFolder'),
   cmd(db.view==='grid'?'リスト表示':'グリッド表示','view',db.view==='grid'?'list':'grid',true)
  ])
 })
 return {asset,deck:deckMenu,playlist}
}
