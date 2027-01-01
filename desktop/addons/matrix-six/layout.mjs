import {matrixTemplates,withToolbar} from './templates.mjs'

export function matrixLayout(root,capture,place,matrix,layoutCSS){
 const $=s=>root.querySelector(s)
 const sheet=document.createElement('link')
 sheet.rel='stylesheet';sheet.href=layoutCSS
 root.append(sheet)
 return {
  host:root,place,matrix,clipsVisible:()=>!!$('.board')?.clientWidth,name:'MATRIX 6',titles:{},capture,
  ...matrixTemplates,
  upgrade:withToolbar,
  fixedBounds(){
   const rect=s=>$(s).getBoundingClientRect()
   const board=rect('.board'),side=rect('aside')
   const source=rect('.sourceTitle'),mixer=rect('.head>span:nth-child(2)')
   const gap=parseFloat(getComputedStyle($('.head')).columnGap)
   const cross=rect('.cross'),detail=rect('#detail')
   const column=el=>({left:el.left,right:el.right,top:board.top,bottom:board.bottom})
   const row=(top,bottom)=>({left:side.left,right:side.right,top,bottom})
   return {
    'mx.toolbar':rect('header'),'mx.sources':column(source),'mx.mixer':column(mixer),
    'mx.clips':column({left:mixer.right+gap,right:board.right}),
    'mx.output':row(side.top,cross.top),'mx.cross':row(cross.top,detail.top),
    'mx.detail':row(detail.top,side.bottom),'mx.browser':rect('.tray')
   }
  }
 }
}
