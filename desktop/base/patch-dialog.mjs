export function historyButtons(ui,sdk,reopen){
 const {edits}=sdk
 const bar=ui.dialog.querySelector('.dialogTitle')
 for(const [key,label,name] of [['undo','元に戻す',edits.previous],['redo','やり直す',edits.next]]){
  const b=ui.button(label,async()=>{
   await sdk.flush()
   await edits[key]()
   if(ui.dialog.open)reopen()
  },bar)
  b.disabled=!name
  if(name){b.title=name;b.setAttribute('aria-description',name)}
 }
}
// All externally supplied device names, plugin titles and values go through DOM APIs.
export function patchDialog(title,id){
 const dialog=document.createElement('dialog')
 dialog.className='patchDialog';dialog.id=id
 dialog.innerHTML='<div class="dialogTitle"><strong></strong><button class="push" type="button">閉じる</button></div><form class="content"><div class="patchFields"></div><p role="status"></p><div class="actions"></div><div class="patchList"></div></form>'
 const find=selector=>dialog.querySelector(selector)
 find('strong').textContent=title
 find('button').onclick=()=>dialog.close()
 const form=find('form'),fields=find('.patchFields'),status=find('[role=status]'),list=find('.patchList')
 function field(label,tag,key,wide=false){
  const wrap=document.createElement('label'),el=document.createElement(tag)
  wrap.className='field'+(wide?' wide':'')
  el.name=key
  wrap.append(label,el);fields.append(wrap)
  return el
 }
 function select(label,key,items,value,wide){
  const el=field(label,'select',key,wide)
  for(const [v,title] of items)el.add(new Option(title,v))
  if(value!=null)el.value=value
  return el
 }
 function number(label,key,value,min,max,step=1){
  const el=field(label,'input',key)
  Object.assign(el,{type:'number',min,max,step,value,required:true})
  return el
 }
 function button(text,fn,parent=find('.actions')){
  const b=document.createElement('button')
  b.type='button';b.textContent=text
  b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){status.textContent=e.message}finally{b.disabled=false}}
  parent.append(b)
  return b
 }
 function row(text){
  const div=document.createElement('div'),label=document.createElement('span')
  div.className='line';label.textContent=text;div.append(label);list.append(div)
  return div
 }
 function submit(text,fn){
  const b=document.createElement('button')
  b.type='submit';b.className='primary';b.textContent=text;find('.actions').append(b)
  form.onsubmit=async e=>{
   e.preventDefault();if(b.disabled)return
   b.disabled=true
   try{await fn()}catch(err){status.textContent=err.message}finally{b.disabled=false}
  }
 }
 dialog.addEventListener('close',()=>dialog.remove(),{once:true})
 document.body.append(dialog)
 dialog.showModal()
 return {dialog,fields,select,number,button,submit,row,list,status,form}
}
