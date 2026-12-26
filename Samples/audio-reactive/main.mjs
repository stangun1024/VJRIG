const bands={bass:[20,250],mid:[250,2000],high:[2000,16000]}
export function level(frame,band){
 if(!frame)return null
 if(band==='volume'||band==='peak')return frame[band]
 const [min,max]=bands[band],scale=frame.fftSize/frame.sampleRate
 let sum=0
 for(let i=Math.ceil(min*scale);i<Math.min(frame.spectrum.length,max*scale);i++)sum+=frame.spectrum[i]**2
 return Math.min(1,Math.sqrt(sum))
}

export function serviceFactory(sdk,settings,name,emit){
 const {signals}=sdk.components
 let run,release,transform,previous
 function configure(){
  release?.();release=previous=undefined
  transform=signals.transform({gain:(settings.amount??10)/10,smoothing:60})
 }
 function publish(value){
  if(value===previous)return
  previous=value;sdk.board.signal(name,value)
  if(value===null){release?.();release=null}
  else if(settings.target){
   if(release)release.update(value)
   else release=sdk.controls.modulate(settings.target,'replace',value,run.signal)
  }
  emit()
 }
 function stop(){
  if(!run)return
  run.abort();run=null;sdk.board.signal(name,null);configure();emit()
 }
 function toggle(){
  if(run)return stop()
  run=new AbortController()
  configure()
  const push=frame=>publish(transform(level(frame,settings.source??'volume')))
  sdk.audio.subscribe(push,run.signal);push(sdk.audio.read())
 }
 return {toggle,configure,dispose:stop,get running(){return !!run},get value(){return previous}}
}

export function activate({root,sdk,change,settings,signal}){
 const name='reactive'
 const owner=sdk.modules.acquire(name,settings),service=owner.service
 root.innerHTML='<div class="line"><strong>停止中</strong><button>開始</button></div>'+
  '<div class="line"><select aria-label="信号源"></select><label></label><input type="range"><output></output></div>'+
  '<div class="line">FX<select aria-label="変調先"></select><meter min="0" max="1" style="flex:1"></meter></div><small></small>'
 const [source,target]=root.querySelectorAll('select'),range=root.querySelector('input')
 const meter=root.querySelector('meter'),status=root.querySelector('strong'),button=root.querySelector('button')
 const label='感度'
 root.querySelector('label').textContent=label;range.setAttribute('aria-label',label)
 const choices=[['volume','音量'],['peak','ピーク'],['bass','低域'],['mid','中域'],['high','高域']]
 for(const [id,title] of choices)source.add(new Option(title,id))
 source.value=settings.source??'volume'
 if(!source.value)source.selectedIndex=0
 range.min=1;range.max=100;range.value=settings.amount??10
 target.add(new Option('信号のみ',''))
 for(const x of sdk.controls.list())if(x.kind==='normalized'&&x.path.startsWith('/vj/set/fx/'))target.add(new Option(x.title,x.path))
 target.value=settings.target??''
 root.querySelector('small').textContent='音声設定で解析入力を選択 · signal:reactive'
 function render(config){
  if(config){
   source.value=owner.settings.source??'volume'
   range.value=owner.settings.amount??10
   target.value=owner.settings.target??''
   root.querySelector('output').textContent=(range.value/10).toFixed(1)+'×'
  }
  const value=service.value
  meter.value=value??0
  status.textContent=!service.running?'停止中':value==null?'解析待ち':Math.round(100*value)+'%'
  button.textContent=service.running?'停止':'開始';button.classList.toggle('on',service.running)
 }
 source.onchange=range.oninput=target.onchange=()=>{
  const patch={source:source.value,amount:+range.value,target:target.value}
  owner.update(patch);change(patch)
 }
 button.onclick=service.toggle
 owner.bind(render,signal);render(true)
}
