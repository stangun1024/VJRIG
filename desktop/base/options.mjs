// Shared by renderer forms, the controller SDK and engine add-ons.
const presets={
 boolean:{type:'boolean',default:false},text:{type:'text',default:''},id:{type:'deck'},
 number:{type:'number',default:0},integer:{type:'integer',default:0},
 '%':{type:'number',min:0,max:100,default:100},px:{type:'number',default:0},
 deg:{type:'number',min:0,max:360,default:0},ms:{type:'number',min:0,default:1000}
}
export function fields(spec){
 return Object.entries(spec.settings).map(([key,raw])=>{
  const config=typeof raw==='string'?(presets[raw]??presets.text):raw
  const f={label:key,...config,key}
  if(spec.kind==='ui'&&key==='deckCount'&&f.type!=='integer'||!['number','integer','select','text','deck','boolean'].includes(f.type)||
    f.type==='select'&&(!f.choices||!Object.keys(f.choices).length))throw Error('設定定義を確認してください　'+spec.id+' / '+key)
  return f
 })
}
export function settingsFor(spec,graph,saved=graph.options?.[spec.id]??{}){
 return Object.fromEntries(fields(spec).map(f=>{
  let value=f.default??({deck:graph.decks[0],boolean:false,select:Object.keys(f.choices??{})[0],text:''}[f.type]??0)
  if(spec.kind==='ui'&&f.key==='deckCount'&&(['standard','overview'].includes(spec.workspace)||f.default==null))value=graph.decks.length
  if(spec.workspace==='standard'&&['left','right'].includes(f.key))value=graph.inputs[f.key==='left'?0:1]??value
  if(graph.channels&&spec.kind==='ui'){
   if(f.key==='deckCount'||f.key==='layerCount')return [f.key,graph.decks.length]
   if(spec.workspace==='standard'&&['left','right'].includes(f.key))return [f.key,graph.inputs[f.key==='left'?0:1]]
  }
  return [f.key,saved[f.key]??value]
 }))
}
export function parseOptions(spec,raw,decks){
 const entries=[]
 for(const f of fields(spec)){
  let v=raw[f.key]
  const invalid=()=>{throw Error(f.label+' の値を確認してください')}
  if(f.type==='boolean'){
   if(typeof v!=='boolean')invalid()
  }else if(f.type==='number'||f.type==='integer'){
   if(v==null||String(v).trim()==='')invalid()
   v=Number(v)
   if(!Number.isFinite(v)||f.type==='integer'&&!Number.isSafeInteger(v)||v<f.min||v>f.max)invalid()
  }else{
   if(typeof v!=='string'||f.type==='deck'&&!decks.includes(v)||
    f.type==='select'&&!Object.hasOwn(f.choices,v)||f.required&&!v.trim())invalid()
  }
  entries.push([f.key,v])
 }
 return Object.fromEntries(entries)
}
