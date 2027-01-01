import {esc} from './shared.mjs'
export function activate(ctx){
 const {links,root:r,sdk}=ctx
 r.innerHTML='<div class="line"><strong>ライブラリ</strong><button title="素材を追加">＋ 素材</button></div><div class="folders"></div>'
 const list=r.querySelector('.folders')
 r.querySelector('button').onclick=()=>links.browse()
 function draw(){
  const current=sdk.board.read('folder')?.id??0
  const row=({id,name},custom=false)=>'<div class="line"><button data-folder="'+esc(id)+'" title="'+esc(name)+'" class="'+(current===id?'on':'')+'">'+esc(name)+'</button>'+
   (custom?'<button title="プレイリストを編集" data-edit="'+id+'">…</button>':'')+'</div>'
  const categories=links.categories()
  const tags=categories.filter(f=>f.tag)
  list.innerHTML=row({id:0,name:'すべての素材'})+categories.filter(f=>!f.tag).map(f=>row(f)).join('')+
   '<div class="line"><strong>プレイリスト</strong><button title="プレイリストを作成" data-new>＋</button></div>'+
   links.folders().map(f=>row(f,true)).join('')+
   '<div class="line"><strong>タグで絞り込み</strong><button data-tags title="絞り込みタグを編集">'+(tags.length?'編集':'＋')+'</button></div>'+tags.map(f=>row(f)).join('')
 }
 list.oncontextmenu=e=>{
  const id=e.target.closest('.line')?.querySelector('[data-edit]')?.dataset.edit
  if(id)links.menus.playlist(e,'folder-'+id)
 }
 list.onclick=e=>{
  const d=e.target.dataset
  if(d.tags!=null)return links.editTagShortcuts()
  if(d.new!=null)return links.newFolder()
  if(d.edit)return links.editFolder(+d.edit)
  if(d.folder!=null)sdk.board.folder(/^\d+$/.test(d.folder)?+d.folder:d.folder)
 }
 list.ondragover=e=>{if(+e.target.dataset.folder)e.preventDefault()}
 list.ondrop=e=>{
  const id=+e.target.dataset.folder,assetId=+e.dataTransfer.getData('application/x-vj')
  if(id&&assetId){e.preventDefault();e.stopPropagation();links.addToFolder(id,assetId)}
 }
 sdk.board.subscribe('folder',draw,ctx.signal)
 return {refresh:draw}
}
