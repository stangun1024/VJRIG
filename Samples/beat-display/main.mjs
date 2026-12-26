// Read the shared clock without changing tempo or opening a MIDI port.
export function activate({root,sdk,signal}){
 const colors={mint:'#73d9bc',violet:'#a896ff',amber:'#f5c57d'}
 const tempo=document.createElement('strong')
 const beat=document.createElement('span')
 const progress=document.createElement('progress')
 root.style.cssText='justify-content:center;padding:12px 18px;gap:6px'
 tempo.style.cssText='flex:none;font:600 22px "Segoe UI",sans-serif'
 beat.style.color='#bac6db'
 progress.max=4
 progress.style.cssText='width:100%;height:8px'
 progress.setAttribute('aria-label','小節内の拍')
 root.append(tempo,progress,beat)
 function draw(s){
  const options=sdk.settings('example.beat-display')
  tempo.style.fontSize=options.fontSize+'px'
  tempo.textContent=s.bpm.toFixed(options.decimals)+' BPM'
  progress.hidden=!options.showGauge
  progress.style.accentColor=colors[options.gaugeColor]
  progress.value=s.beatInBar
  beat.textContent=s.bar+' 小節　'+s.beatInBar+' 拍　·　'+(s.input?s.synced?'同期':'待機':'内部')
 }
 draw(sdk.clock.read())
 sdk.clock.subscribe(draw,signal)
}
