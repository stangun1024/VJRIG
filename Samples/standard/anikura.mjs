import {item,leaf,split} from './sdk.mjs'
import {aliasFx} from './sdk.mjs'

const panel=(kind,settings={})=>leaf(item('dock.'+kind,settings))
export function deckStrip(target,opts,enabled){
 const part=(id,settings={})=>panel(id,{target,...settings})
 const wave=opts.waveform&&enabled('wave')
 const pads=Number(opts.pads)&&enabled('pads')
 const cues=pads?part('pads',{count:Number(opts.pads)}):null
 const detail=wave?(pads?split('y',.43,part('wave'),cues):part('wave')):cues
 const transport=part('transport')
 const controls=detail?split('y',wave&&pads ? .39:.53,transport,detail):transport
 return split('y',detail ? .365:.68,part('preview'),controls)
}
export function libraryPanels(target){
 const details=split('y',target==='place' ? .55 : .47,panel('inspector'),panel('cues'))
 return split('x',.16,panel('folders'),split('x',.66,panel('browser',{linked:true,target}),details))
}
export function anikura(sdk,options){
 const {graph}=sdk.state
 const opts=options??graph.layouts?.[graph.ui]?.standardDefaults??sdk.settings('standard')
 const enabled=id=>!sdk.state.graph.disabled.includes(id)
 const fade=panel('fade')
 const fx=opts.effects&&aliasFx(graph)
 const controls=fx?split('y',.34,fade,panel('module',{module:'node:'+fx.id})):fade
 const center=split('y',fx ? .49 : .78,panel('program'),controls)
 const parts=['left','right'].map(target=>deckStrip(target,opts,enabled))
 const i={left:0,right:2,center:1}[opts.layout]??1
 parts.splice(i,0,center)
 const widths=[.315,.315]
 widths.splice(i,0,.37)
 const monitors=split('x',widths[0],parts[0],split('x',widths[1]/(1-widths[0]),parts[1],parts[2]))
 return split('y',.615,monitors,libraryPanels('select'))
}
