const common={api:1,optional:false,multiple:false}
export default [
 ...[['toolbar','MATRIX 操作バー'],['sources','入力モニター'],['mixer','レイヤーミキサー','layers'],['clips','クリップマトリクス'],
  ['output','PROGRAM · MATRIX'],['cross','メインフェーダー・MASTER'],['detail','選択段・FX'],['browser','4バンク素材トレイ','tray']
 ].map(([id,title,file=id])=>({
  ...common,id:'mx.'+id,title,kind:'dock',behavior:({browser:'local',sources:'reference',output:'reference',detail:'reference'})[id]??'shared',managed:true,clips:id==='clips',entry:'./matrix-six/'+file+'.mjs',
  ...(['clips','browser','sources','output'].includes(id)
   ?{views:['standard','matrix.six'],requires:[],providers:['grid']}
   :{views:['matrix.six'],requires:['matrix.composite']}),
  multiple:true,input:['state','library'],output:['commands'],commands:[],settings:{}
 })),
 ...[['logo','ロゴ送出'],['punch','ホールドFX・一時表示']].map(([name,title])=>({
  ...common,id:'matrix.'+name,title,kind:'dock',managed:true,entry:'./matrix-six/'+name+'.mjs',
  views:['matrix.six'],multiple:true,input:['state','library'],output:['commands'],
  requires:['matrix.composite'],commands:[],settings:{}
 })),
 {...common,id:'matrix.six',title:'MATRIX 6',workspace:'clips',providers:['templates','sessionPresenter'],kind:'ui',
  entry:'./matrix-six/ui.mjs',
  input:['state','library','midi'],output:['commands'],requires:['matrix.composite'],
  commands:['load','play','seek','loop','tempo','fx','project','matrix.set','matrix.logo','matrix.hold'],
  description:'映像ノードで各段を合成。独立したロゴ送出、ホールドFX、各段の一時表示に対応',
  settings:{
   layerCount:{type:'integer',label:'レイヤー数',min:1,max:6,default:6},
   columns:{type:'integer',label:'カラム数',min:1,max:12,default:6},
   blend:{type:'select',label:'初期ブレンド',choices:{'source-over':'Normal',screen:'Screen',lighter:'Add',multiply:'Multiply',lighten:'Lighten',difference:'Difference',overlay:'Overlay'},default:'source-over'},
   backgroundKeys:{type:'boolean',label:'クリップ非表示時も数字キーで列を再生',default:false},
   backgroundMidi:{type:'boolean',label:'クリップ非表示時も MIDI で列・枠を再生',default:false},
   trigger:{type:'boolean',label:'列の一括再生を有効にする',default:true},
   replace:{type:'select',label:'出力中のクリップ差し替え',choices:{inherit:'再生設定に従う',ask:'毎回確認',direct:'すぐに再生'},default:'inherit'}
  }},
 {...common,id:'matrix.composite',title:'MATRIX 6 · Layers',kind:'mixer',entry:'./matrix-six/mixer.mjs',
  input:Array(6).fill('deck'),output:['video','gain'],requires:[],commands:['matrix.set','matrix.logo','matrix.hold'],
  minInputs:1,settings:{}}
]
