// The workspace editor supplies deck choices dynamically. The node editor
// also offers an unconnected input. Both use the same field constraints.
function write(input,value){
 if(input.type==='checkbox')input.checked=!!value
 else input.value=value??''
}
function read(input){
 if(input.type==='checkbox')return input.checked
 if(input.type==='number')return input.valueAsNumber
 return input.value
}
function create(field,value,deckChoices=[]){
 const {type,key,label}=field
 const options=type==='deck'?deckChoices:type==='select'?Object.entries(field.choices):null
 const input=document.createElement(options?'select':'input')
 input.name=key
 input.setAttribute('aria-label',label)
 if(options){
  for(const [id,title] of options)input.add(new Option(title,id))
 }else{
  input.type=type==='boolean'?'checkbox':type==='integer'?'number':type
  if(input.type==='number'){
   input.step=field.step??(type==='integer'?1:'any')
   if(field.min!=null)input.min=field.min
   if(field.max!=null)input.max=field.max
  }
 }
 input.required=input.type==='number'||!!field.required
 write(input,value)
 return input
}
export const settingControl=Object.freeze({create,read,write})
