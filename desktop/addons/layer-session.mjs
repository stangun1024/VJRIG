import {usesMixNodes,usesLocalInputs,setup,fxDefaults,mixedRows,crossPosition,modes,controls,createGrid,liveControls,moduleAt,mixSlots} from './sdk.mjs'

// One session per workspace. No document, panel or MIDI device is required.
export async function performanceSession(sdk,options){
 const {data,graph,recall}=setup(sdk,options)
 const {inputs}=graph,{rows,slots}=data
 let presenter
 const hint=()=>presenter?.hint()
 const notify=message=>presenter?presenter.notify(message):sdk.notice(message)
 const modal=(...args)=>presenter?.modal(...args)
 const confirmAction=(...args)=>presenter?.confirmAction(...args)
 const indices=inputs.map((_,i)=>i),columns=Array.from({length:options.columns},(_,i)=>i)
 const lib=sdk.library,initial=lib.init()
 const files=new Map()
 const refresh=assets=>assets.forEach(x=>files.set(x.id,x))
 refresh(initial.files)
 const routed=usesMixNodes(graph.video)
 const position=()=>routed?(sdk.routingInfo(sdk.state.graph).fade?data.cross:null):crossPosition(data,inputs.length)
 if(routed)Object.defineProperty(data,'cross',{value:sdk.state.mix,writable:true,enumerable:false})
 const sync=(move=false)=>sdk.command('matrix.set',{move,rows:mixedRows(data,inputs.length,usesLocalInputs(graph.video)),master:data.master,cross:routed?null:position()})
 const persist=()=>sdk.signal.aborted?Promise.resolve():sdk.configure(structuredClone({...sdk.state.graph,mixer:graph.mixer,decks:graph.decks,inputs:graph.channels?sdk.state.graph.inputs:inputs,matrixSix:data}))
 await sync()
 if(sdk.state.graph.mixer!==graph.mixer||!graph.channels&&String(sdk.state.graph.inputs)!==String(inputs)||
    data.defaultBlend!==sdk.state.graph.matrixSix?.defaultBlend)await persist()

 let selected=0,edit=false,guard=options.replace==='inherit'?initial.settings.protect!==false:options.replace==='ask',exiting=false
 let saveTimer,revision=0,queue=Promise.resolve()
 let saved='保存済み'
 const listeners=new Set()
 let folders=initial.folders
 function error(e){notify(e.message||String(e))}
 function run(fn){Promise.resolve().then(fn).catch(error)}
 function commit(){
  clearTimeout(saveTimer)
  const n=revision
  queue=queue.catch(()=>{}).then(persist).then(()=>{
   if(n===revision)saved='保存済み'
  }).catch(e=>{saved='保存失敗';throw e})
  return queue
 }
 function save(delay=0){
  if(exiting)return
  revision++;saved='保存中'
  clearTimeout(saveTimer)
  if(delay)saveTimer=setTimeout(()=>commit().catch(error),delay)
  else commit().catch(error)
 }
 // Avoid combining new mute/solo values with onAir flags from an older engine reply.
 let pendingMix=0
 function mix(delay=0,move=false){
  pendingMix++;update()
  sync(move).catch(error).finally(()=>{
   pendingMix--
   if(!pendingMix)update()
  })
  save(delay)
 }
 function detail(i){
  if(!indices.includes(i))return
  selected=i;update()
 }
 function update(){
  if(exiting||sdk.state.graph.ui!==graph.ui||sdk.state.graph.mixer!==graph.mixer||inputs.some(d=>!sdk.state.deck[d]))return
  if(routed)data.cross=sdk.state.mix
  else if(graph.channels&&data.ab&&!pendingMix&&data.cross!==sdk.state.mix){
   data.cross=sdk.state.mix
   save(350)
  }
  const {deck}=sdk.state
  const liveCount=inputs.filter(d=>deck[d].onAir).length
  presenter?.summary(liveCount)
  for(const fn of listeners)fn()
 }
 function flag(i,key){
  rows[i][key]=!rows[i][key];mix()
 }
 function changeLevel(i,v){
  rows[i].opacity=v;mix(200)
 }
 function dispatch(key,v){
  const [action,a,b]=key.split('.'),i=+a
  if(usesLocalInputs(graph.video)&&['opacity','solo','mute'].includes(action)){
   const id='node:'+a
   const state=sdk.state
   const slots=mixSlots(moduleAt(state.graph,id),state.moduleValues)
   const slot=slots?.find(s=>s.key===b)
   if(slot)return sdk.mixInput(id,b,action,action==='opacity'?v:!slot[action])
   return
  }
  switch(action){
   case 'col':return fire(i)
   case 'clip':detail(i);sdk.board.selectCell(i+1,+b+1,slots[i][+b]);return fire(+b,i)
   case 'black':return run(()=>sdk.command('fx',{black:!sdk.state.fx.black}))
   case 'group':data.groups[i]=!data.groups[i];mix();return
   case 'mute':case 'solo':return flag(i,action)
   case 'master':data.master=v;return mix(200)
   case 'toA':case 'toB':case 'cross':
    if(position()===null)return
    data.cross=action==='cross'?v:action==='toA'?0:100
    if(routed)return run(()=>sdk.command('mix',data.cross))
    return mix(200,true)
   case 'volume':rows[i].volume=v;return mix(200)
   case 'opacity':return changeLevel(i,v)
  }
 }
 const matrix=createGrid({sdk,inputs,indices,columns,options,data,files,save,notify,update,modal,run,confirmAction,
  guarded:()=>guard,editing:()=>edit,selected:()=>selected,select:detail,
  resetEdit(){edit=false;hint()}})
 const {arm,fire,busy}=matrix
 const live=liveControls({sdk,data,save,notify,files,disarm:()=>arm(null)})
 Object.assign(matrix,{live,listeners,position,dispatch,action:key=>run(()=>action(key)),row:i=>({...rows[i]}),
  set(i,key,value){
   if(!indices.includes(i))return
   if(usesLocalInputs(graph.video)&&['opacity','mute','solo','blend'].includes(key))return
   if(key==='opacity')return changeLevel(i,value)
   if(key==='mute'||key==='solo')return flag(i,key)
   if(key==='blend'&&Object.hasOwn(modes,value)){rows[i].blend=value;mix();return}
   if(key!=='mirror'&&!controls.some(([name])=>name===key))return
   rows[i][key]=value
   if(selected===i)detail(i)
   mix(200)
  }
 })
 Object.defineProperties(matrix,{pending:{get:()=>pendingMix},folders:{get:()=>folders}})
 matrix.status=()=>({guard,editing:edit,drawer:!!presenter?.drawerOpen(),saved})
 async function action(act){
  const d=inputs[selected]
  switch(act){
   case 'live':return presenter?.toggleDrawer()
   case 'toA':case 'toB':return dispatch(act)
   case 'ab':{
    if(routed)return sdk.openVideo('program')
    if(!graph.channels&&inputs.length<=3)return
    const toggle=()=>{data.ab=!data.ab;mix(0,true)}
    if(!inputs.some(id=>sdk.state.deck[id].id))return toggle()
    const message=data.ab?'全段を順番に重ねる合成に戻します。待機中の段も出力に加わります。':
     'グループ A を '+(100-data.cross)+'%、B を '+data.cross+'% で混ぜます。空のグループは黒・無音です。'
    return confirmAction('合成方法を変更',message,'切り替え',toggle)
   }
   case 'edit':{
    const next=!edit;arm(null);edit=next;hint();update();return
   }
   case 'unlock':
    guard=!guard;update();return
   case 'midi':return presenter?.midi()
   case 'black':return dispatch('black')
   case 'home':return sdk.command('seek',0,d)
   case 'play':case 'loop':return sdk.command(act,null,d)
   case 'mirror':rows[selected].mirror=!rows[selected].mirror;detail(selected);mix();return
   case 'reset':
    Object.assign(rows[selected],fxDefaults);detail(selected);mix()
    return sdk.command('tempo',{range:100,percent:0},d)
  }
 }
 const onAsset=x=>{
  if(files.has(x.id)){
   const old=files.get(x.id)
   files.set(x.id,x)
   if(old.offline!==x.offline||old.revision!==x.revision){matrix.invalidate();live.changed()}
  }
 }
 lib.onAvailability(onAsset);lib.onExternal(onAsset)
 sdk.signal.addEventListener('abort',()=>{exiting=true;clearTimeout(saveTimer)})
 sdk.subscribe(update)
 const place=slot=>{arm(slot,null);notify('配置する枠をクリック　・　Esc で解除')}
 return {
  attach(ui){
   presenter=ui
   if(recall)ui.recall(()=>{
    rows.splice(0,rows.length,...recall.rows);data.master=recall.master;data.groups=recall.groups??[false,false,false]
    data.ab=recall.ab??false;data.cross=recall.cross??50
    detail(selected);mix()
   },()=>{data.pendingRecall=null;save()})
   hint()
   update()
  },
  get dialogOpen(){return !!presenter?.dialogOpen()},
  escape(){live.release();arm(null);presenter?.escape()},
  resetTools(){live.release();arm(null);edit=false;hint()},
  matrix,place,
  refresh(){const state=lib.init();folders=state.folders;files.clear();refresh(state.files);matrix.invalidate();live.changed()},
  flush(){
   if(busy.size)throw Error('読み込みが終わってから切り替えてください')
   return saved==='保存済み'?queue:commit()
  }
 }
}
