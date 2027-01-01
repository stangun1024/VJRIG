import {assign,keyOf,resolveSlot,matches} from './channel-state.mjs'

// One set of slots and in-flight loads per workspace, independent of mounted panels.
export function createGrid({sdk,inputs,indices,columns,options,data,files,selected,save,notify,update,modal,run,confirmAction,guarded,editing,resetEdit,select}){
 const lib=sdk.library,{slots}=data
 let version=0,mediaVersion=0,armed=null
 const invalidate=()=>{mediaVersion++;cellsChanged()}
 const cellsChanged=()=>{version++;update()}
 const playing=indices.map(i=>slots[i].findIndex(s=>matches(s,sdk.state.deck[inputs[i]])))
 const busy=new Map()
 function arm(id,source){
  armed=id
  resetEdit()
  if(id&&source)sdk.board.select(source,typeof id==='number'?id:id.assetId,id.cueId??null)
  update()
 }
 function setSlot(i,j,id){
  if(id&&resolveSlot(files,id).error){arm(null);notify('この素材またはキューは利用できません');return}
  if(keyOf(slots[i][j])!==keyOf(id)&&playing[i]===j)playing[i]=-1
  slots[i][j]=id
  sdk.board.selectCell(i+1,j+1,id)
  arm(null);cellsChanged();save()
 }
 function swapSlots([i,j],[row,col]){
  const source=slots[i][j],target=slots[row][col]
  if(!source||keyOf(source)===keyOf(target))return
  if(busy.get(i)===j||busy.get(row)===col)return notify('読み込み中の枠は完了後に移動できます')
  slots[i][j]=target
  slots[row][col]=source
  // Playback stays on its deck. Only a move within that row carries the indicator.
  if(i===row){
   if(playing[i]===j)playing[i]=col
   else if(playing[i]===col)playing[i]=j
  }else{
   if(playing[i]===j)playing[i]=-1
   if(playing[row]===col)playing[row]=-1
  }
  sdk.board.selectCell(row+1,col+1,source)
  if(armed)arm(null)
  cellsChanged();save()
 }
 async function ingest(dropped,at){
  const result=await (dropped?lib.drop(dropped):lib.choose(false,0))
  if(!result)return
  if(sdk.signal.aborted)return
  sdk.assetsChanged(result.files)
  for(const x of result.files)files.set(x.id,x)
  arm(null)
  if(at&&result.imported.length){
   if(playing[at[0]]===at[1])playing[at[0]]=-1
   const n=assign(slots,result.imported,at,indices,columns)
   sdk.board.selectCell(at[0]+1,at[1]+1,slots[at[0]][at[1]])
   save();notify(n+' 件を配置しました。残りは素材一覧で確認できます')
  }else notify(result.count+' 件を読み込み　失敗 '+result.failed+' 件')
  invalidate()
 }
 function fill(list){
  const existing=new Set(slots.flat().map(keyOf))
  const n=assign(slots,list.filter(s=>!resolveSlot(files,s).error&&!existing.has(keyOf(s))),null,indices,columns)
  arm(null);cellsChanged();if(n)save()
  notify(n?n+' 件を空き枠に配置しました':'未配置の素材・キューまたは空き枠がありません')
 }
 async function trigger(i,j,slot,confirmed){
  const d=inputs[i],a=sdk.state.deck[d]
  const {file,cue}=resolveSlot(files,slot)
  busy.set(i,j);update()
  try{
   if(a.id===file.id){
    if(cue)await sdk.command('play',cue,d)
    else await sdk.command('seek',0,d)
   }else if(!await sdk.command('load',{assetId:file.id,cueId:cue?.id,confirmed},d)){
    throw Error('ロードを中止しました')
   }
   if(!sdk.state.deck[d].playing)await sdk.command('play',null,d)
   playing[i]=keyOf(slots[i][j])===keyOf(slot)?j:-1
  }finally{busy.delete(i);update()}
 }
 function fire(j,index){
  if(!columns.includes(j)||index==null&&!options.trigger)return
  if(sdk.signal.aborted||editing()||armed)return notify('配置操作を終了してから再生してください')
  const shots=(index==null?indices:[index]).filter(i=>slots[i][j]).map(i=>[i,j,slots[i][j]])
  if(!shots.length)return notify('素材が配置されていません')
  const blocked=()=>shots.some(([i,,slot])=>busy.has(i)||keyOf(slots[i][j])!==keyOf(slot)||resolveSlot(files,slot).error)
  const reject=()=>notify('利用できない素材・キュー、または変更中の枠があります。再生は変更していません')
  const launch=async(confirmed=false)=>{
   if(sdk.signal.aborted||blocked())return reject()
   // Check the whole column before its first deck can put the rest on air.
   if(!confirmed&&guarded()&&shots.some(([i])=>sdk.needsLoadConfirmation(inputs[i])))return reject()
   const approved=confirmed||!guarded()||shots.length>1
   const result=await Promise.allSettled(shots.map(args=>trigger(...args,approved)))
   const errors=result.flatMap((r,k)=>r.status==='rejected'?['L'+(shots[k][0]+1)+' '+r.reason.message]:[])
   if(errors.length)notify(errors.join('　'))
  }
  const air=shots.filter(([i])=>sdk.needsLoadConfirmation(inputs[i]))
  if(air.length&&guarded()){
   if(blocked())return reject()
   confirmAction('出力中のクリップを変更',air.map(([i])=>'L'+(i+1)).join(' / ')+' を含む '+shots.length+' 枠を指定位置から再生します。','再生',()=>launch(true))
  }else run(launch)
 }
 function pick(i,j){
  select(i)
  sdk.board.selectCell(i+1,j+1,slots[i][j])
  if(editing()){setSlot(i,j,null);return}
  if(armed){setSlot(i,j,armed);return}
  if(slots[i][j])return fire(j,i)
  if(!files.size)return run(()=>ingest(null,[i,j]))
  notify('素材一覧からドラッグするか、素材を選んでからこの枠をクリック')
 }
 return {
  selected,placeNext(){
   const i=selected(),j=columns.find(k=>!slots[i][k])
   if(j==null)return notify('選択段には空き枠がありません。差し替える枠を選択してください')
   if(armed)setSlot(i,j,armed)
  },
  data,files,inputs,indices,columns,options,select,save,modal,run,
  invalidate,playing,busy,arm,setSlot,swapSlots,pick,fire,ingest,fill,
  get version(){return version},get mediaVersion(){return mediaVersion},get armed(){return armed}
 }
}
