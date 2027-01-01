const label=tag=>tag.replace('-preview.',' Preview ')
export function performing(state){
 return state.projecting||state.active.length>0||Object.values(state.deck).some(d=>d.playing||d.onAir)
}

function releaseActions(root,tag,downloaded,status=root.querySelector('[role=status]')){
 const actions=document.createElement('div')
 actions.className='actions'
 for(const [op,title] of [['notes','更新内容を見る'],['download','ダウンロード']]){
  const button=document.createElement('button')
  button.textContent=title
  if(op==='download')button.className='primary'
  button.onclick=async()=>{
   button.disabled=true
   try{
    await host.updates(op,tag)
    if(op==='download')downloaded()
   }catch{status.textContent='ブラウザーを開けませんでした。もう一度お試しください。'}
   finally{button.disabled=false}
  }
  actions.append(button)
 }
 root.append(actions)
 return actions
}

function announcement(item,hidden){
 const card=document.createElement('div')
 card.className='announcement'
 card.innerHTML='<small>VJRIG からのお知らせ</small><strong></strong><div class="newsBody"></div><div class="newsLinks"></div><div role="status"></div>'
 card.querySelector('strong').textContent=item.title
 card.querySelector('.newsBody').textContent=item.body
 const links=card.querySelector('.newsLinks')
 function action(text,op){
  const button=document.createElement('button')
  button.textContent=text
  button.onclick=async()=>{
   button.disabled=true
   try{
    await host.updates(op,item.id)
    if(op==='hide'){card.remove();hidden?.()}
   }catch{card.querySelector('[role=status]').textContent=op==='hide'?'設定を保存できませんでした。':'リンクを開けませんでした。'}
   finally{button.disabled=false}
  }
  links.append(button)
  return button
 }
 if(item.host){
  const button=action(item.button+' ↗','announcement')
  button.title=item.host
  const hostName=document.createElement('small')
  hostName.textContent=item.host
  links.append(hostName)
 }
 action('今後表示しない','hide').className='hideNews'
 return card
}

let dismiss=()=>{}
export async function startUpdates(sdk){
 let cancelled=false
 dismiss=()=>{cancelled=true}
 try{
  const info=await host.updates('startup')
  if(cancelled||!info?.enabled||performing(sdk.state))return
  const item=info.announcements[0]
  if(!info.latest&&!item)return
  const box=document.createElement('aside')
  box.id='updateNotice'
  box.setAttribute('aria-live','polite')
  if(info.latest){
   box.innerHTML='<strong>VJRIG の更新があります</strong><div role="status"></div>'
   box.querySelector('[role=status]').textContent=label(info.current)+' → '+label(info.latest)
  }
  const stop=sdk.subscribe(state=>{if(performing(state))dismiss()})
  dismiss=()=>{stop();box.remove()}
  const later=document.createElement('button')
  later.textContent='後で'
  later.onclick=dismiss
  if(item)box.append(announcement(item,()=>{if(!info.latest)dismiss()}))
  if(info.latest)releaseActions(box,info.latest,dismiss).prepend(later)
  else{
   later.className='newsLater'
   box.append(later)
  }
  document.body.append(box)
 }catch{} // Offline and rate-limited launches stay quiet.
}

// Keep the unsaved playback form intact while visiting the app-wide settings.
export function updateSettings(dialog){
 const title=dialog.querySelector('.dialogTitle'),playback=dialog.querySelector('.content')
 const toggle=document.createElement('button')
 toggle.textContent='アプリの更新'
 title.querySelector('.push').after(toggle)
 const panel=document.createElement('div')
 panel.className='content updateSettings'
 panel.hidden=true
 panel.innerHTML=`
  <div class="updateVersion"><strong></strong><button disabled>更新を確認</button></div>
  <label class="check"><input type="checkbox" disabled>起動時に更新とお知らせを確認して通知する</label>
  <p>1日1回、GitHub で確認します。「更新を確認」でお知らせも取得できます。設定は全ワークスペースにすぐ反映されます。</p>
  <div role="status"></div><div class="releaseButtons"></div><div class="newsList"></div>`
 dialog.append(panel)
 const auto=panel.querySelector('input'),check=panel.querySelector('button'),message=panel.querySelector('[role=status]')
 function show(info,manual){
  panel.querySelector('strong').textContent=label(info.current)
  auto.checked=info.enabled
  auto.disabled=check.disabled=false
  const buttons=panel.querySelector('.releaseButtons')
  buttons.replaceChildren()
  const news=panel.querySelector('.newsList')
  news.replaceChildren(...info.announcements.map(item=>announcement(item)))
  message.textContent=info.releaseError?'更新を確認できませんでした。':info.latest?label(info.latest)+' をダウンロードできます。':manual?'最新のバージョンです。':''
  if(info.newsError)message.textContent+='お知らせを取得できませんでした。'
  if(info.latest)releaseActions(buttons,info.latest,()=>{message.textContent='ブラウザーでダウンロードを確認してください。ZIP は新しいフォルダーに展開してください。'},message)
 }
 let initialized=false
 toggle.onclick=async()=>{
  panel.hidden=!panel.hidden
  playback.hidden=!panel.hidden
  title.firstChild.textContent=panel.hidden?'再生設定':'アプリの更新'
  toggle.textContent=panel.hidden?'アプリの更新':'再生設定'
  if(panel.hidden)return
  dismiss()
  if(!initialized){
   initialized=true
   try{show(await host.updates('status'),false)}
   catch{initialized=false;message.textContent='設定を読み込めませんでした。'}
  }
 }
 auto.onchange=async()=>{
  auto.disabled=true
  try{await host.updates('enable',auto.checked)}
  catch{auto.checked=!auto.checked;message.textContent='通知設定を保存できませんでした。'}
  finally{auto.disabled=false}
 }
 check.onclick=async()=>{
  check.disabled=auto.disabled=true
  panel.querySelector('.actions')?.remove()
  panel.querySelector('.newsList').replaceChildren()
  message.textContent='更新を確認中…'
  try{show(await host.updates('check'),true)}
  catch{message.textContent='更新を確認できませんでした。接続を確認し、時間をおいてお試しください。'}
  finally{check.disabled=auto.disabled=false}
 }
}
