import {aliasFx} from './fx.mjs'
import {item,leaf,panels,leaves} from './layout-tree.mjs'
import {contextMenu} from './context-menu.mjs'

// A copy needs its own panel ids, including references between panels.
export function copyTree(source){
 const tree=structuredClone(source),ids=new Map()
 for(const p of panels(tree))ids.set(p.id,crypto.randomUUID())
 for(const group of leaves(tree))group.active=ids.get(group.active)
 for(const p of panels(tree)){
  p.id=ids.get(p.id)
  const source=p.settings.source
  if(p.addon==='dock.streamdeck')for(const [k,v] of Object.entries(p.settings)){
   if(!/^key\d+$/.test(k)||typeof v!=='string'||!/^\/vj\/(cmd|set)\/plugin\/automation\//.test(v))continue
   const target=ids.get(v.split('/').at(-1))
   if(target)p.settings[k]=v.slice(0,v.lastIndexOf('/')+1)+target
  }
  if(typeof source==='string'&&source.startsWith('browser:')&&ids.has(source.slice(8)))
   p.settings.source='browser:'+ids.get(source.slice(8))
 }
 return tree
}
export function uniqueName(base,items){
 const taken=new Set(items.map(p=>p.name))
 let name=base.slice(0,36)
 for(let i=2;taken.has(name);i++){
  const suffix=' '+i
  name=base.slice(0,36-suffix.length)+suffix
 }
 return name
}
function element(tag,label,cls){
 const el=document.createElement(tag)
 if(label)el.textContent=label
 if(cls)el.className=cls
 return el
}
function button(label,title,fn){
 const el=element('button',label)
 el.title=title;el.setAttribute('aria-label',title);el.onclick=fn
 return el
}
function pageSettings(sdk,spec,defaults){
 const page=spec.templates.page
 const box=element('fieldset','','pageDefaults')
 box.hidden=true
 box.append(element('legend',page.title+' の初期設定'))
 const fields=spec.settings
 const controls={}
 for(const [key,feature] of Object.entries(page.fields)){
  const field=fields[key],label=element('label')
  const control=element(field.choices?'select':'input')
  control.name=key
  control.disabled=key==='effects'?!aliasFx(sdk.state.graph):sdk.state.graph.disabled.includes(feature)
  if(field.choices){
   for(const [value,text] of Object.entries(field.choices))control.add(new Option(text,value))
   control.value=defaults[key]
   label.append(field.label,control)
  }else{
   control.type='checkbox'
   control.checked=defaults[key]
   label.append(control,field.label)
  }
  controls[key]=control
  box.append(label)
 }
 const disabled=Object.values(controls).some(c=>c.disabled)
 box.append(element('small','次回のページ追加にも引き継ぎます。'+(disabled?'無効な機能は配置されません。':'')))
 return {box,read:()=>Object.fromEntries(Object.entries(controls).map(([key,c])=>[key,c.type==='checkbox'?c.checked:c.value]))}
}
export function pageBar({sdk,adapter,links,read,show,load,save,edit,editing,presets,presetMenu,closeWindows,record}){
 const {ui,layouts={}}=sdk.state.graph,saved=layouts[ui]
 const tabs=document.querySelector('#pageTabs'),dialog=document.querySelector('#pageDialog')
 const pages=[],signal=sdk.signal
 const titles=Object.fromEntries(sdk.catalog.filter(m=>m.kind==='ui').map(m=>[m.id,m.templates?.title??m.templates?.pageName??m.title]))
 let active,pageDefaults=saved?.pageDefaults??(saved?.standardDefaults?{standard:saved.standardDefaults}:{})
 for(const p of saved?.pages??[]){
  if(!p?.name||!p.id||pages.some(x=>x.id===p.id))continue
  const current=p.id===saved.currentPage
  const entry={id:p.id,name:p.name,tree:current?read():p.tree}
  pages.push(entry)
  if(current)active=entry
 }
 if(!active){
  active={id:crypto.randomUUID(),name:saved?.pageName??titles[ui]??'演奏',tree:read()}
  pages.unshift(active)
 }
 // Keep the current page in the v2 tree slot for older releases.
 function snapshot(){
  return {currentPage:active.id,pageDefaults,pages:pages.map(p=>p===active?{id:p.id,name:p.name}:p)}
 }
 const blankPreset=['blank','ブランク',()=>leaf(item('dock.empty'))]
 const initialPresets=[...adapter.pagePresets,blankPreset]
 function choices(){
  const list=[...initialPresets]
  for(const [key,data] of Object.entries({...layouts,[ui]:{presets:presets()}})){
   if(key!==ui&&data.tree){
    const owner=titles[key]??key
    list.push(['old'+list.length,owner+' の前回の配置',()=>data.tree])
    for(const p of data.pages??[])if(p.tree)list.push(['page'+list.length,p.name+'（'+owner+'）',()=>p.tree])
   }
   for(const p of data.presets??[])list.push(['saved'+list.length,p.name+'（'+(titles[key]??key)+'）',()=>p.tree])
  }
  return list
 }
 function switchTo(next,{adding,removing,defaults,template}={}){
  const tree=load(next.tree)
  if(adding||removing)record()
  if(adding)pages.push(next)
  if(removing)pages.splice(pages.indexOf(active),1)
  active.tree=read();active=next;active.tree=tree
  sdk.session?.matrix.arm(null)
  show(tree)
  if(defaults)pageDefaults={...pageDefaults,[template]:defaults}
  draw();save()
 }
 function draw(){
  tabs.replaceChildren()
  for(const p of pages){
   const b=button(p.name,p.name,async()=>{
    if(active===p||signal.aborted)return
    try{switchTo(p)}catch(e){links.notice(e.message)}
   })
   b.dataset.pageId=p.id
   b.oncontextmenu=e=>contextMenu(e,p.name,pageActions(p),()=>!signal.aborted&&pages.includes(p))
   b.setAttribute('aria-pressed',p===active)
   tabs.append(b)
  }
  tabs.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest',inline:'nearest'})
 }
 function open(mode,target=active){
  const title={add:'ページを追加',copy:'ページを複製',rename:'ページ名を変更',remove:'ページを削除'}[mode]
  dialog.replaceChildren(element('h3',title))
  const cancel=button('キャンセル','キャンセル',()=>dialog.close())
  const input=element('input'),select=element('select'),error=element('p','','pageError')
  input.maxLength=36;input.id='pageName';input.setAttribute('aria-label','ページ名')
  input.value=mode==='rename'?target.name:uniqueName(mode==='copy'?target.name+' コピー':'新しいページ',pages)
  const list=mode==='add'?choices():[]
  const forms=new Map()
  if(mode==='add'){
   select.id='pageTemplate';select.setAttribute('aria-label','ページの初期配置')
   const savedGroup=element('optgroup')
   savedGroup.label='保存した配置'
   for(const [id,name] of list){
    const group=select.options.length<initialPresets.length?select:savedGroup
    group.append(new Option(name,id))
   }
   if(savedGroup.childElementCount)select.append(savedGroup)
   for(const [id,,,spec] of adapter.pagePresets)if(spec?.templates?.page?.fields)
    forms.set(id,pageSettings(sdk,spec,pageDefaults[id]??sdk.settings(spec.id)))
   select.onchange=()=>{
    for(const [id,form] of forms)form.box.hidden=select.value!==id
    if(!input.dataset.typed)input.value=uniqueName(select.selectedOptions[0].text,pages)
   }
   select.onchange()
   input.oninput=()=>input.dataset.typed='yes'
   dialog.append(element('label','初期配置'),select,...[...forms.values()].map(f=>f.box))
  }
  if(mode==='remove'){
   dialog.append(element('p','「'+target.name+'」のパネル配置を削除し、このページの別窓も閉じます。デッキの再生と登録済みの素材は維持されます。'))
  }else dialog.append(element('label','ページ名'),input,element('p','現在のデッキと合成設定を共有します。ページを切り替えても演奏は続きます。'))
  function submit(shortcut=false){
   const preset=shortcut?blankPreset:list[select.selectedIndex]
   const name=shortcut&&!input.dataset.typed?uniqueName('新しいページ',pages):input.value.trim()
   try{
    if(mode==='remove'){
     const old=pages.indexOf(target)
     if(target===active)switchTo(pages[old+1]??pages[old-1],{removing:true})
     else{record();pages.splice(old,1);closeWindows(target.id);draw();save()}
    }else{
     if(!name||pages.some(p=>p.name===name&&(mode!=='rename'||p!==target)))throw Error('重複しないページ名を入力してください')
     if(mode==='rename'){record();target.name=name;draw();save()}
     else{
      const defaults=forms.get(preset?.[0])?.read()
      const source=mode==='copy'?(target===active?read():target.tree):preset[2](defaults)
      const tree=copyTree(load(source))
      switchTo({id:crypto.randomUUID(),name,tree},{adding:true,defaults,template:select.value})
     }
    }
    dialog.close()
    if(preset===blankPreset)edit()
   }catch(e){error.textContent=e.message}
  }
  const ok=button({add:'追加して開く',copy:'複製して開く',rename:'変更',remove:'削除'}[mode],title,()=>submit())
  ok.className=mode==='remove'?'danger':'primary'
  ok.id='pageSubmit'
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();ok.click()}}
  const actions=element('div','','actions')
  if(mode==='add'){
   const empty=button('空で作成','空のページを作成',()=>submit(true))
   empty.id='pageBlank';actions.append(empty)
  }
  actions.append(cancel,ok);dialog.append(error,actions)
  if(!dialog.open)dialog.showModal()
  if(mode==='remove')cancel.focus()
  else if(mode==='add')select.focus()
  else input.select()
 }
 function pageActions(target){
  const index=pages.indexOf(target)
  return [['名前を変更','rename'],['複製','copy'],['左へ移動',-1],['右へ移動',1],['削除','remove']].map(([label,op])=>{
   const disabled=op==='remove'?pages.length===1:typeof op==='number'&&!pages[index+op]
   return {label,op,group:op===-1||op==='remove',danger:op==='remove',run:disabled?null:()=>{
    if(typeof op==='string')return open(op,target)
    record();pages.splice(index,1);pages.splice(index+op,0,target)
    draw();save();dialog.close()
   }}
  })
 }
 function menu(){
  const id=active.id
  dialog.replaceChildren(element('h3',active.name))
  if(editing()){
   const preset=button('プリセット','プリセットと共有',()=>{dialog.close();presetMenu()})
   preset.className='primary'
   const presetsRow=element('div','','pageActions')
   presetsRow.append(preset)
   dialog.append(presetsRow)
  }
  const row=element('div','','pageActions')
  for(const {label,op,run} of pageActions(active)){
   const b=button(label,label,async()=>{
    if(!editing())return run()
    dialog.close()
    if(!await links.resolveDraft()||signal.aborted)return
    // Discard can restore a different active page and replace the page objects.
    const target=pages.find(p=>p.id===id)
    if(target)pageActions(target).find(a=>a.op===op)?.run?.()
   })
   b.dataset.pageAction=op
   b.disabled=!run
   row.append(b)
  }
  dialog.append(row,button('閉じる','閉じる',()=>dialog.close()))
  dialog.showModal()
 }
 document.getElementById('pageOptions').addEventListener('click',menu,{signal})
 document.getElementById('pageAdd').addEventListener('click',async()=>{
  if(editing()&&!await links.resolveDraft()||signal.aborted)return
  open('add')
 },{signal})
 dialog.addEventListener('close',()=>{if(!dialog.open)dialog.replaceChildren()},{signal})
 signal.addEventListener('abort',()=>{dialog.close();tabs.replaceChildren()},{once:true})
 draw()
 function rollback(data){
  if(!data?.pages)return
  pages.splice(0,pages.length,...data.pages)
  active=pages.find(p=>p.id===data.currentPage)
  active.tree=read();pageDefaults=data.pageDefaults??{};draw()
 }
 return {snapshot,rollback,get name(){return active.name},get current(){return active.id},has:id=>pages.some(p=>p.id===id)}
}
