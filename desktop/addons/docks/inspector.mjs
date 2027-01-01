import {material} from './material.mjs'
import {esc,clock} from './shared.mjs'
export function activate(ctx){
 const {root:r,links,sdk}=ctx
 r.innerHTML='<div class="line"><select aria-label="詳細の参照先"></select><strong>素材詳細</strong></div><div class="details"></div>'
 const body=r.querySelector('.details')
 return material(ctx,(x,cueId)=>{
  body.replaceChildren()
  body.oncontextmenu=x?e=>links.menus.asset(e,x.id,cueId):null
  if(!x){body.textContent='素材を選択してください';return}
  const cue=x.cues.find(c=>c.id===cueId)
  body.innerHTML='<div class="line"><strong title="'+esc(x.name)+'">'+esc(x.name)+'</strong><small>#'+x.id+' · '+clock(x.len)+'</small></div>'+
   '<small>'+esc([x.width+'×'+x.height,...x.tags].join(' · '))+'</small>'+
   '<div class="line"><button data-action="fav">'+(x.fav?'★':'☆')+'</button><button data-action="edit">編集</button><button data-action="membership">プレイリスト</button><button data-action="ext">拡張</button>'+
   (x.offline?'<button data-action="relink">再照合</button>':'')+'</div>'+
   '<div class="line loads">'+(x.archived||x.offline?'<small>ロード不可</small>':sdk.state.graph.decks.map(d=>'<button data-load="'+d+'" '+(cueId&&!cue?.approved?'disabled':'')+'>'+d.toUpperCase()+' にロード</button>').join(''))+'</div>'
  body.onclick=e=>{
   const {action,load}=e.target.dataset
   if(load)links.load(x.id,cueId,load)
   else if(action)links.edit(x.id,action)
  }
 })
}
