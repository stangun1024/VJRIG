import {geometry} from './live.mjs'

export function liveControls({sdk,data,save,notify,files,disarm}){
 const logo=data.logo,holds=new Map(),listeners=new Set()
 let loading=false,renew
 const changed=()=>{for(const fn of listeners)fn()}
 const valid=id=>{
  const x=files.get(id)
  return x?.photo&&!x.archived&&!x.offline
 }
 const send=(op,value)=>sdk.command('matrix.'+op,value).catch(e=>notify(e.message))
 function update(){
  clearInterval(renew)
  const keys=[...new Set(holds.values())]
  send('hold',keys)
  if(keys.length)renew=setInterval(()=>{
   if(!sdk.active()||sdk.signal.aborted)release()
   else send('hold',keys)
  },300)
 }
 function release(){
  if(!holds.size)return
  holds.clear();update()
 }
 function press(owner,key){
  if(key){
   if(!sdk.active()||sdk.signal.aborted)return
   holds.set(owner,key)
  }else if(!holds.delete(owner))return
  update()
 }
 sdk.signal.addEventListener('abort',release)
 sdk.subscribe(()=>{if(holds.size&&(!sdk.active()))release()})
 function choose(id){
  if(loading)return
  if(!logo.ids.includes(id)){
   if(!valid(id))return notify('ブラウザまたは枠でオンラインの静止画を選択してください')
   logo.ids.push(id)
  }
  logo.selected=id;disarm();save();changed()
 }
 function remove(){
  if(loading||!logo.selected)return
  if(sdk.board.read('matrix:logo')?.assetId===logo.selected)return notify('ロゴを消してから一覧から外してください')
  logo.ids=logo.ids.filter(id=>id!==logo.selected)
  logo.selected=logo.ids[0]??null;save();changed()
 }
 async function show(){
  if(loading)return
  if(!valid(logo.selected))return notify('送出できる静止画を選択してください')
  loading=true;changed()
  try{await send('logo',{op:'show',id:logo.selected,settings:geometry(logo)})}
  finally{loading=false;changed()}
 }
 function hide(){return send('logo',{op:'hide'})}
 function adjust(key,value){
  if(loading||!Object.hasOwn(geometry(),key))return
  logo[key]=value
  send('logo',{op:'adjust',settings:geometry(logo)})
  save(250);changed()
 }
 return {logo,press,release,choose,remove,show,hide,adjust,valid,changed,
  get loading(){return loading},
  subscribe(fn,signal){listeners.add(fn);signal.addEventListener('abort',()=>listeners.delete(fn),{once:true})}
 }
}
