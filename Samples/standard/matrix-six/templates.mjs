import {item,leaf,split} from '../sdk.mjs'
import {libraryPanels} from '../anikura.mjs'

const unit=id=>leaf(item('mx.'+id))
export const withToolbar=tree=>split('y',.06,unit('toolbar'),tree)
export const matrixTemplates={
  pageName:'MATRIX',page:{id:'matrix',title:'Matrix'},session:'layers',
  setup:{decks:6,buses:['A','A','A','B','B','B'],mode:'stack',mix:50},
  variants:[{id:'hybrid',title:'ハイブリッド（MATRIX・アニクラ）',pageName:'ハイブリッド',build:()=>matrixTemplates.presets['MATRIX・アニクラ']()}],
  upgrade:withToolbar,
  presets:{
   'MATRIX・アニクラ'(){
    const grid=split('x',.16,unit('sources'),split('x',.31,unit('mixer'),unit('clips')))
    const layer=kind=>leaf(item('dock.'+kind,{target:'layer'}))
    const side=split('y',.40,unit('output'),split('y',.31,unit('cross'),split('y',.36,layer('wave'),layer('pads'))))
    return withToolbar(split('y',.63,split('x',.73,grid,side),libraryPanels('place')))
   },
   'MATRIX・ロゴとFX'(){
    const grid=split('x',.155,unit('sources'),split('x',.30,unit('mixer'),unit('clips')))
    const lower=split('x',.58,leaf(item('dock.browser')),leaf(item('matrix.punch')))
    const side=split('y',.34,unit('output'),split('y',.19,unit('cross'),leaf(item('matrix.logo'))))
    return withToolbar(split('x',.732,split('y',.68,grid,lower),side))
   },
   'MATRIX・素材とキュー'(){
    const top=split('x',.16,unit('sources'),split('x',.32,unit('mixer'),unit('clips')))
    const lower=split('x',.5,leaf(item('dock.browser')),leaf(item('dock.browser',{cues:true})))
    const side=split('y',.29,unit('output'),split('y',.17,unit('cross'),split('y',.47,leaf(item('dock.status')),leaf(item('dock.channel')))))
    return withToolbar(split('x',.74,split('y',.65,top,lower),side))
   }
  },
  defaults(){
   // Sources, mixer and clips share a row order. The selected channel drives detail.
   const rows=split('x',.15,unit('sources'),split('x',.255,unit('mixer'),unit('clips')))
   const stage=split('y',.735,rows,unit('browser'))
   const master=split('y',.32,unit('output'),split('y',.19,unit('cross'),unit('detail')))
   return withToolbar(split('x',.73,stage,master))
  }
}
