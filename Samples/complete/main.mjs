// 名前付き activate はパネルを置くたびに呼ばれます。
export function activate({root,sdk,signal}){
 const status=document.createElement('strong')
 const buttons=document.createElement('div')
 root.style.cssText='display:flex;flex-direction:column;justify-content:center;gap:8px;padding:12px'
 buttons.style.cssText='display:flex;gap:8px'
 root.append(status,buttons)
 function draw(value){
  const b=Math.round(value*100)
  status.textContent='A '+(100-b)+'%   /   B '+b+'%'
 }
 function makeButton(label,command){
  const button=document.createElement('button')
  button.textContent=label
  button.style.cssText='background:#79e5ce;color:#101920;font-weight:bold;flex:1;min-height:34px'
  button.dataset.control='/vj/cmd/mixer/'+command
  button.onclick=()=>sdk.controls.dispatch(button.dataset.control).catch(error=>{
   status.textContent=error.message
  })
  buttons.append(button)
 }
 makeButton('CUT', 'cut')
 makeButton('AUTO', 'auto')
 draw(sdk.controls.read('/vj/set/mixer/crossfade'))
 sdk.controls.subscribe('/vj/state/mixer/crossfade',draw,signal)
}
