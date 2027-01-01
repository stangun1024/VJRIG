import {midiActivity} from './diagnostics.mjs'
import {faders} from './mix-nodes.mjs'
import {fxNodes} from './fx.mjs'
import {createControls} from './controls.mjs'
import {createMapping} from './midi-map.mjs'
import {createTempo} from './tempo.mjs'
import {createCrossfade} from './bindings.mjs'
import {validateMappings} from './graph.mjs'
import {midiHub} from './input.mjs'
import {sameData} from './state-changes.mjs'

export function controllerInput({read,command,listeners,links,duration,resetWorkspace}){
 const crossfade=createCrossfade(command,duration)
 const controls=createControls(read,command,crossfade,e=>links()?.notice(e.message))
 listeners.add(controls.sync)
 const midi=midiHub()
 const mapping=createMapping({controls:controls.api,midi,ready:()=>links()?.inputReady()&&!read().graph.disabled.includes('midi'),
  onConnection:()=>links()?.refreshMidi(),
  notice:msg=>links()?.notice(msg)})
 const activity=midiActivity(mapping)
 const tempo=createTempo(mapping,undefined,msg=>links()?.notice(msg))
 const initialBpm=()=>{const n=read().graph.tempo?.bpm;return Number.isFinite(n)&&n>=20&&n<=300?n:120}
 tempo.reset(initialBpm())
 controls.api.register({path:'/vj/cmd/plugin/tempo/tap',kind:'trigger',title:'TAP TEMPO',run:()=>{tempo.api.tap()}})
 let mappingKey,paths=new Set(),hasMarks=false,lastMark=0
 function syncMapping(workspace){
  if(workspace){resetWorkspace();activity.clear();tempo.reset(initialBpm())}
  if(read().graph.disabled.includes('midi'))tempo.api.ports()
  if(workspace||read().graph.disabled.includes('midi'))mapping.disconnect()
  const {graph}=read()
  const key=[graph.mappings,graph.decks,fxNodes(graph).map(n=>n.id),faders(graph).map(n=>n.id)]
  if(!workspace&&sameData(key,mappingKey))return
  mappingKey=key
  paths.clear();lastMark=-Infinity
  try{
   validateMappings(read().graph)
   const rows=read().graph.mappings??[]
   mapping.configure(rows)
   for(const m of rows)if(m.path&&!m.disabled)paths.add(m.path)
  }catch(e){mapping.configure([]);links()?.notice(e.message)}
 }
 syncMapping(false)
 listeners.add(mapping.feedback)
 listeners.add(()=>{
  const now=performance.now()
  if(now-lastMark<250)return
  lastMark=now
  const active=controls.active()
  if(!paths.size&&!active.size&&!hasMarks)return
  hasMarks=!!(paths.size||active.size)
  for(const root of [document,...Array.from(document.querySelectorAll('.dk-widget'),w=>w.shadowRoot)]){
   if(!root)continue
   for(const el of root.querySelectorAll('[data-control]')){
    const path=el.getAttribute('data-control')
    el.toggleAttribute('data-mapped',paths.has(path))
    el.toggleAttribute('data-modulated',active.has(path))
   }
  }
 })
 window.addEventListener('blur',mapping.reset)
 window.addEventListener('pagehide',mapping.disconnect)
 window.addEventListener('pagehide',tempo.dispose)
 return {controls,crossfade,midi,mapping,activity,tempo,syncMapping}
}
