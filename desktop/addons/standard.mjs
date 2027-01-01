import {aliasFx} from './sdk.mjs'
import {captureNodes,item,leaf,split} from './sdk.mjs'
import {anikura} from './anikura.mjs'
export const templates={
 defaults:anikura,title:'2DECK VDJ',pageName:'通常演奏',startup:true,
 page:{id:'standard',title:'VDJ',fields:{layout:null,pads:'pads',waveform:'wave',effects:'effects'}},
 variants:[{id:'blank',title:'ブランク',pageName:'ページ 1',last:true,build:()=>leaf(item('dock.empty'))}]
}
export function activate(sdk){
 if(sdk.state.graph.channels)return sdk.workspace()
 sdk.layout(standardLayout(sdk))
}
export function standardLayout(sdk){
 const {console:surface,program,fade,library,effects,deck,speed}=sdk.consolePanels
 speed.value=(sdk.crossfade.duration/1000).toFixed(1)+'s'
 const unit=id=>leaf(item(id))
 return {
  host:surface,
  name:'従来の一体型',
  detachUnused:true,

  restored:links=>links.refreshNative(),
  presets:{
   [templates.title]:options=>anikura(sdk,options),
   ...(sdk.catalog.some(m=>m.id==='mx.clips')?{'アニクラ・クリップ':()=>{
    const tree=anikura(sdk)
    tree.second=split('x',.56,unit('mx.clips'),leaf(item('dock.browser',{target:'place'})))
    return tree
   }}:{}),
   'アニクラ・分離デッキ'(){
    const deck=target=>{
     const part=kind=>leaf(item('dock.'+kind,{target}))
     return split('y',.328,part('preview'),split('y',.38,part('transport'),split('y',.43,part('wave'),part('pads'))))
    }
    const center=split('y',.56,unit('std.program'),split('y',.38,unit('std.fade'),unit('dock.status')))
    const top=split('x',.343,deck('left'),split('x',.48,center,deck('right')))
    return split('y',.60,top,split('x',.72,unit('std.library'),aliasFx(sdk.state.graph)?leaf(item('dock.module',{module:'node:'+sdk.state.graph.fxAlias})):unit('dock.empty')))
   }
  },
  titles:{'std.left':'左デッキ','std.right':'右デッキ','std.program':'PROGRAM','std.fade':'クロスフェーダー','std.library':'素材管理','std.fx':'マスターFX'},
  defaults(){
   const middle=split('y',.81,unit('std.program'),unit('std.fade'))
   const parts=[unit('std.left'),unit('std.right')]
   const pos={left:0,center:1,right:2}[sdk.settings('standard').layout]??1
   parts.splice(pos,0,middle)
   const top=split('x',pos===0?.30:.35,parts[0],split('x',pos===1?.46:pos===2?.54:.5,parts[1],parts[2]))
   const fx=sdk.settings('standard').effects&&aliasFx(sdk.state.graph)
   return split('y',.48,top,fx?split('y',.145,unit('std.fx'),unit('std.library')):unit('std.library'))
  },
  fixedBounds(){
   const rect=el=>(el??program).getBoundingClientRect()
   const bounds=rect(program)
   return {
    'std.left':rect(deck('a')),'std.right':rect(deck('b')),
    'std.program':{left:bounds.left,top:bounds.top,right:bounds.right,bottom:rect(fade).top},
    'std.fade':rect(fade),'std.fx':rect(effects),'std.library':rect(library)
   }
  },
  capture(){return captureNodes({
   'std.left':deck('a'),'std.right':deck('b'),
   'std.fade':fade,'std.program':program,'std.fx':effects,'std.library':library
  })}
 }
}
