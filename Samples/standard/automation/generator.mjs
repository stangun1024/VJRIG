export {level,pulse} from './runtime.mjs'
export function activate({addon,root,sdk,change,settings,signal}){
 const audio=addon==='dock.reactive',name=audio?'reactive':'beat'
 const owner=sdk.modules.acquire(name,settings),service=owner.service
 root.innerHTML='<div class="line"><strong>停止中</strong><button>開始</button></div>'+
  '<div class="line"><select aria-label="信号源"></select><label></label><input type="range"><output></output></div>'+
  '<div class="line">FX<select aria-label="変調先"></select><meter min="0" max="1" style="flex:1"></meter></div><small></small>'
 const [source,target]=root.querySelectorAll('select'),range=root.querySelector('input')
 const meter=root.querySelector('meter'),status=root.querySelector('strong'),button=root.querySelector('button')
 const label=audio?'感度':'パルス幅'
 root.querySelector('label').textContent=label;range.setAttribute('aria-label',label)
 const choices=audio?[['volume','音量'],['peak','ピーク'],['bass','低域'],['mid','中域'],['high','高域']]:
  [[.25,'1/4 拍'],[.5,'1/2 拍'],[1,'1 拍'],[2,'2 拍'],[4,'1 小節'],[8,'2 小節']]
 for(const [id,title] of choices)source.add(new Option(title,id))
 source.value=settings.source??(audio?'volume':'1')
 if(!source.value)source.selectedIndex=0
 range.min=audio?1:10;range.max=audio?100:90;range.value=settings.amount??(audio?10:30)
 target.add(new Option('信号のみ',''))
 for(const x of sdk.controls.list())if(x.kind==='normalized'&&x.path.startsWith('/vj/set/fx/'))target.add(new Option(x.title,x.path))
 target.value=settings.target??''
 root.querySelector('small').textContent=audio?'音声設定で解析入力を選択 · signal:reactive':'テンポ・MIDI Clock と同期 · signal:beat'
 function render(config){
  if(config){
   source.value=owner.settings.source??(audio?'volume':'1')
   range.value=owner.settings.amount??(audio?10:30)
   target.value=owner.settings.target??''
   root.querySelector('output').textContent=audio?(range.value/10).toFixed(1)+'×':range.value+'%'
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

export {generator as serviceFactory} from './runtime.mjs'
