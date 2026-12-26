export {pulse,generator as serviceFactory} from './runtime.mjs'
export function activate({root,sdk,change,settings,signal}){
 const name='beat'
 const owner=sdk.modules.acquire(name,settings),service=owner.service
 root.innerHTML='<div class="line"><strong>停止中</strong><button>開始</button></div>'+
  '<div class="line"><select aria-label="信号源"></select><label></label><input type="range"><output></output></div>'+
  '<div class="line">FX<select aria-label="変調先"></select><meter min="0" max="1" style="flex:1"></meter></div><small></small>'
 const [source,target]=root.querySelectorAll('select'),range=root.querySelector('input')
 const meter=root.querySelector('meter'),status=root.querySelector('strong'),button=root.querySelector('button')
 const label='パルス幅'
 root.querySelector('label').textContent=label;range.setAttribute('aria-label',label)
 const choices=[[.25,'1/4 拍'],[.5,'1/2 拍'],[1,'1 拍'],[2,'2 拍'],[4,'1 小節'],[8,'2 小節']]
 for(const [id,title] of choices)source.add(new Option(title,id))
 source.value=settings.source??'1'
 if(!source.value)source.selectedIndex=0
 range.min=10;range.max=90;range.value=settings.amount??30
 target.add(new Option('信号のみ',''))
 for(const x of sdk.controls.list())if(x.kind==='normalized'&&x.path.startsWith('/vj/set/fx/'))target.add(new Option(x.title,x.path))
 target.value=settings.target??''
 root.querySelector('small').textContent='テンポ・MIDI Clock と同期 · signal:beat'
 function render(config){
  if(config){
   source.value=owner.settings.source??'1'
   range.value=owner.settings.amount??30
   target.value=owner.settings.target??''
   root.querySelector('output').textContent=range.value+'%'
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
