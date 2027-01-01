const list=document.querySelector('ul'),log=document.querySelector('pre'),info=document.querySelector('#error')
async function update(action,id){
 document.body.inert=true
 try{
  const data=await window.recovery(action,id)
  info.textContent=data.error||''
  log.textContent=data.log.join('\n')||'記録はありません'
  log.scrollTop=log.scrollHeight
  list.replaceChildren()
  if(!data.items.length&&!data.error)list.textContent='登録されたアドオンはありません'
  for(const item of data.items){
   const row=document.createElement('li'),label=document.createElement('div'),detail=document.createElement('small')
   label.textContent=item.title
   detail.textContent=item.id
   label.append(detail)
   const action=document.createElement(item.enabled?'button':'span')
   action.textContent=item.enabled?'無効にする':'無効'
   if(item.enabled)action.onclick=()=>update('disable',item.id)
   row.append(label,action)
   list.append(row)
  }
 }catch(e){info.textContent=e.message}
 finally{document.body.inert=false}
}
for(const id of ['export','folder'])document.getElementById(id).onclick=()=>update(id)
update('list')
