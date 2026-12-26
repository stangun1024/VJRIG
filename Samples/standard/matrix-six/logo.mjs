import {geometry} from './live.mjs'

export function activate(ctx){
 const {matrix,root,sdk,signal,links}=ctx
 const {live}=matrix,{logo}=live
 const fields=[['x','横位置'],['y','縦位置'],['size','サイズ'],['opacity','濃度']]
 root.innerHTML='<div class="line"><strong>LOGO</strong><small class="logoState"></small></div>'+
  '<div class="line"><select aria-label="ロゴの参照元"><option value="browser">素材選択</option><option value="matrix">選択枠</option></select><strong class="candidate"></strong><button data-logo="add">＋ 登録</button></div>'+
  '<div class="logos"></div><div class="line"><button data-logo="show">ロゴ送出</button><button data-logo="hide">消す</button><button data-logo="remove">一覧から外す</button></div>'+
  fields.map(([key,label])=>'<label class="line">'+label+'<input type="range" data-logo="'+key+'" min="'+(key==='size'?1:0)+'" max="100"><output></output></label>').join('')
 const $=s=>root.querySelector(s),btn=k=>$('[data-logo="'+k+'"]')
 const source=$('select'),list=$('.logos')
 source.value=ctx.settings?.source==='matrix'?'matrix':'browser'
 const candidate=()=>sdk.board.read(source.value)?.assetId
 function updateCandidate(){
  const id=candidate(),file=links.asset(id)
  $('.candidate').textContent=$('.candidate').title=id?(file?.name??'#'+id)+(file?.photo?'':' · 静止画のみ'):'未選択'
  btn('add').disabled=live.loading||!live.valid(id)
 }
 function status(){
  const x=sdk.board.read('matrix:logo'),id=x?.assetId
  const tag=$('.logoState')
  tag.textContent=live.loading?'準備中':id?(x.onAir?'送出中 · ':'待機 · ')+(links.asset(id)?.name??'#'+id):'非表示'
  tag.classList.toggle('air',!!x?.onAir)
  btn('show').textContent=id&&id!==logo.selected?'ロゴ差替':'ロゴ送出'
  btn('show').disabled=live.loading||!live.valid(logo.selected)||id===logo.selected
  btn('hide').disabled=!id&&!live.loading
  btn('remove').disabled=live.loading||!logo.selected||logo.selected===id
  for(const b of list.querySelectorAll('button')){
   b.classList.toggle('air',+b.dataset.id===id)
   b.setAttribute('aria-pressed',+b.dataset.id===logo.selected)
   b.disabled=live.loading
  }
 }
 let last
 function draw(){
  const items=logo.ids.map(id=>[id,links.asset(id)?.name??'#'+id,live.valid(id)])
  const key=JSON.stringify(items)
  if(last!==key){
   last=key;list.replaceChildren()
   if(!items.length)list.textContent='ブラウザで静止画を選び「＋ 登録」'
   for(const [id,name,ok] of items){
    const b=document.createElement('button')
    b.dataset.id=id;b.title=name
    if(ok){
     const img=document.createElement('img')
     img.loading='lazy';img.alt='';img.src='frame://'+id+'/0';b.append(img)
    }
    b.append((ok?'':'OFFLINE · ')+name)
    b.onclick=()=>live.choose(id)
    list.append(b)
   }
  }
  for(const [k,v] of Object.entries(geometry(logo))){
   const el=btn(k)
   el.disabled=live.loading
   el.value=v;el.nextElementSibling.value=v+'%'
  }
  updateCandidate();status()
 }
 source.onchange=()=>{ctx.change?.({source:source.value});updateCandidate()}
 btn('add').onclick=()=>live.choose(candidate())
 btn('show').onclick=live.show
 btn('hide').onclick=live.hide
 btn('remove').onclick=live.remove
 for(const [key] of fields)btn(key).oninput=e=>live.adjust(key,+e.target.value)
 for(const key of ['browser','matrix'])sdk.board.subscribe(key,updateCandidate,signal)
 sdk.board.subscribe('matrix:logo',status,signal)
 live.subscribe(draw,signal);draw()
 return {refresh:draw}
}
