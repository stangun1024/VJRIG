import {layout,esc} from './view.mjs'
import {midiControls} from './midi.mjs'
import {activate as logoPanel} from './logo.mjs'
import {activate as punchPanel} from './punch.mjs'

export function present(sdk,session,embedded){
 const {matrix}=session
 const {inputs,indices,columns,files,options,live,arm,data,save,run,dispatch}=matrix
 const lib=sdk.library
 let noticeTimer
 const container=document.createElement('div')
 container.style.setProperty('--rows',indices.length)
 container.style.setProperty('--cols',columns.length)
 if(embedded){
  document.body.append(container)
  container.style.cssText='position:fixed;inset:0;display:block;min-width:0;min-height:0;height:0;z-index:60'
  sdk.signal.addEventListener('abort',()=>container.remove())
 }else sdk.root.append(container)
 const root=container.attachShadow({mode:'open'})
 root.innerHTML='<link rel="stylesheet" href="'+new URL('./matrix.css',import.meta.url).href+'">'+layout()
 const $=s=>root.querySelector(s)
 const dialog=$('dialog'),body=$('#dialogBody')
 if(embedded){
  $('footer').style.display='none'
  dialog.className='dk-dialog'
  $('button[data-act=cancel]').dataset.close=''
 }
 function hint(){
  $('#hint').classList.remove('alert')
  $('#hint').textContent=matrix.status().editing?'枠の割り当て編集中　枠をクリックして割り当てを解除　・　元の素材と再生は維持されます':
   matrix.armed?'配置する枠をクリック、または選択段の空き枠に配置　・　Esc で解除':'素材をドラッグで配置　・　枠をドラッグで入れ替え　・　クリックで再生　・　'+(options.trigger?'数字キーで列を再生　・　':'')+'右クリックで編集'
 }
 function notify(message){
  if(embedded)return sdk.notice(message)
  clearTimeout(noticeTimer);$('#hint').textContent=message
  $('#hint').classList.add('alert');noticeTimer=setTimeout(hint,4500)
 }
 function modal(title,html,handler){
  live.release()
  $('#dialogTitle').textContent=title;body.innerHTML=html
  body.onclick=e=>{
   const el=e.target.closest('[data-option]')
   if(!el)return
   dialog.close();run(()=>handler(el.dataset.option))
  }
  if(!dialog.open)dialog.showModal()
 }
 function confirmAction(title,detail,label,fn){
  modal(title,'<p>'+esc(detail)+'</p><button data-option="cancel">キャンセル</button><button class="on" data-option="ok">'+esc(label)+'</button>',v=>{if(v==='ok')return fn()})
 }
 const drawer=document.createElement('div')
 if(embedded)drawer.style.cssText='position:fixed;top:64px;max-height:calc(100vh - 90px)'
 drawer.className='liveDrawer';drawer.hidden=true
 drawer.innerHTML='<div class="title">ロゴ・FX<button class="push" data-close-drawer aria-label="ロゴ・FXを閉じる">×</button></div>'
 drawer.querySelector('[data-close-drawer]').onclick=()=>toggleDrawer()
 root.append(drawer)
 function toggleDrawer(){
  drawer.hidden=!drawer.hidden
  if(drawer.hidden){live.release();return}
  if(drawer.childElementCount>1)return
  for(const activate of [punchPanel,logoPanel]){
   const el=document.createElement('div')
   el.className='dk-widget'
   const shadow=el.attachShadow({mode:'open'}),section=document.createElement('section')
   const css=document.createElement('link')
   css.rel='stylesheet';css.href=new URL('../docks/panel.css',import.meta.url).href
   shadow.append(css,section);drawer.append(el)
   activate({root:section,matrix,sdk,links:{asset:id=>files.get(id)},signal:sdk.signal})
  }
 }
 document.querySelector('#layoutEdit').addEventListener('click',()=>{
  if(!drawer.hidden)toggleDrawer()
  live.release()
 },{signal:sdk.signal})
 const midi=midiControls({bindings:data.bindings,save,act:dispatch,notify,dialog,body,indices,columns,sdk,live})
 dialog.querySelector('[data-act="cancel"]').onclick=()=>dialog.close()
 root.addEventListener('dragover',e=>e.preventDefault())
 root.addEventListener('drop',e=>{
  if(e.defaultPrevented)return
  e.preventDefault()
  if(e.dataTransfer.files.length)run(()=>matrix.ingest([...e.dataTransfer.files]))
 })

 lib.onNotice(notify)
 sdk.signal.addEventListener('abort',()=>clearTimeout(noticeTimer))
 session.attach({
  hint,notify,modal,confirmAction,toggleDrawer,drawerOpen:()=>!drawer.hidden,dialogOpen:()=>dialog.open,
  summary(n){$('#summary').textContent=n+' / '+inputs.length+' ON AIR'},
  escape(){if(!drawer.hidden)toggleDrawer();root.activeElement?.blur()},
  async midi(){
   modal('MIDI マッピング','<p>入力機器を検索中…</p>')
   try{await midi()}catch(e){body.textContent=e.message}
  },
  recall(apply,done){
   modal('MATRIX 6 の設定を呼び出す',
    '<p>前回の合成・ミュート・不透明度・ソロ・FX を呼び出すと、待機中の素材が出力される場合があります。</p>'+
    '<button data-option="current">現在のミックスを使う</button><button class="on" data-option="recall">前回の設定に戻す</button>',
    key=>{if(key==='recall')apply()})
   dialog.addEventListener('close',done,{once:true})
  }
 })
 return root
}
