/** VJ System SDK preview 0.1. All times are integer microseconds. */
export interface CueInput {
  name:string
  startUs:number
  endUs?:number|null
  color?:string
  loop?:boolean
}
export interface Cue extends CueInput {
  cueId:number
  assetId:number
  approved:boolean
  origin:'manual'|'analysis'
}
export interface Asset {
  assetId:number
  fileId:number
  title:string
  tags:string[]
  cues:Cue[]
  durationUs:number
  revision:number
  offline:boolean
}
export interface PlayerStatus {
  player:number
  trackId:string|null
  title:string|null
  artist:string|null
  positionUs:number|null
  effectiveBpm:number|null
  beatTimeUs:number|null
  beatInBar:number|null
  loaded:boolean|null
  playing:boolean|null
  onAir:boolean|null
}
export type Target='asset'|'file'|'tag'|'cue'
export type Reference=Target|`@${string}`
export type Data=Record<string,unknown>
export interface Extensions {
  save(target:Target,id:number,key:string,data:unknown,version?:number,attachment?:Uint8Array):void
  get(target:Target,id:number,key:string):{version:number,data:unknown,attachment:Uint8Array|null}|undefined
  defineType(type:string,spec:{version:number,fields:Record<string,'string'|'number'|'boolean'>,public:string[],targets:Reference[],index?:string[]}):void
  create(type:string,data:Data,id?:string):string
  link(type:string,id:string,relation:string,target:Reference,ref:number|string):void
  query(options:{plugin?:string,type:string,target?:Reference,ref?:number|string,relation?:string,key?:string,value?:unknown}):{id:string,data:Data}[]
  remove(type:string,id:string):void
}
export interface SDK {
  assets:{
    search(params?:{query?:string,includeCandidates?:boolean}):Asset[]
    get(assetId:number):Asset
    resolve(assetId:number):Promise<boolean>
  }
  cues:{save(assetId:number,revision:number,cue:CueInput & {cueId?:number,approved?:boolean}):Asset}
  tags:{assign(assetId:number,revision:number,tags:string[]):Asset}
  analysis:{publish(assetId:number,revision:number,items:CueInput[]):Asset}
  media:{getFrame(assetId:number,positionUs:number):Promise<Uint8Array>}
  extensions:Extensions
  onChange(handler:(event:{assetId:number})=>void):()=>void
}
export interface Events {
  'player.status':PlayerStatus
  'library.changed':{assetId:number}
  'deck.status':{deck:string,assetId:number|null,positionUs:number,playing:boolean,onAir:boolean}[]
}
export interface Methods {
  'assets.search':[{query?:string,includeCandidates?:boolean},Asset[]]
  'assets.get':[{assetId:number},Asset]
  'assets.resolve':[{assetId:number},boolean]
  'analysis.publish':[{assetId:number,revision:number,items:CueInput[]},Asset]
  'player.status':[PlayerStatus,true]
}
export interface Module {
  id:string
  api:'0.1'
  activate(sdk:SDK):void|(()=>void)
}
export * from './renderer'
