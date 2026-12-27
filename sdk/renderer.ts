/** Trusted Electron renderer add-ons. Times in the live transport are seconds. */
export type Settings = Record<string,string|boolean|number>
export type PortType='video'|'audio'|'signal'|'event'|'data'|'clock'
export interface PortFormat {
 width?:number,height?:number,fps?:number,colorSpace?:string,alpha?:string
 sampleRate?:number,channels?:number,unit?:string,min?:number,max?:number,frequency?:number
 schema?:string,origin?:string,timebase?:string,precisionMs?:number,version?:number
}
export interface ComponentPort {type:PortType,contract:string,format?:PortFormat}
export interface ComponentLifecycle {
 readonly phase:'preparing'|'active'|'disposed'
 own(release:()=>void):void
 activate(start?:()=>void|(()=>void)):void
 dispose():void
}
export interface Component {
 id:string
 inputs?:Record<string,ComponentPort & {optional?:boolean}>
 outputs?:Record<string,ComponentPort>
}
export interface ComponentGraph {
 version:1
 nodes:readonly Component[]
 links:readonly {from:string,to:string}[]
}
export interface ComponentPlan {
 readonly order:readonly string[]
 sourceOf(input:string):string|null
}
export interface Components {
 lifecycle(signal?:AbortSignal,warn?:(error:unknown)=>void):ComponentLifecycle
 readonly types:readonly PortType[]
 compile(graph:ComponentGraph):ComponentPlan
 connect(graph:ComponentGraph,handlers:Record<string,(port:string,value:unknown)=>Record<string,unknown>|void>,signal?:AbortSignal):{
  readonly plan:ComponentPlan
  send(output:string,value:unknown):void
  dispose():void
 }
 readonly signals:{
  transform(options?:SignalOptions):(value:number|null,nowMs?:number)=>number|boolean|null
  combine(mode:'replace'|'multiply'|'add'|'min'|'max',base:number,value:number,min?:number,max?:number):number
 }
}
export interface SignalOptions {
 inputMin?:number,inputMax?:number,min?:number,max?:number,invert?:boolean,curve?:number,gain?:number
 deadZone?:number,smoothing?:number,step?:number,threshold?:number|null
}
export interface Control {
 path:string,title:string,kind:'trigger'|'normalized'|'boolean'
}
export interface Controls {
 kind(path:string):Control['kind']|undefined
 toggle(path:string):Promise<void>
 inspect(path:string):{base:number|boolean,value:number|boolean,holds:number,modulations:number}|null
 hold(path:string,signal?:AbortSignal):(()=>void)|null
 modulate(path:string,mode:'replace'|'multiply'|'add'|'min'|'max',amount:number,signal?:AbortSignal):(()=>void)&{update(value:number):void}
 register(spec:Control & {run(value?:boolean|number):void|Promise<void>,read?():number|boolean|null},signal?:AbortSignal):()=>void
 dispatch(path:string,value?:boolean|number):Promise<void>
 temporary(path:string,value:boolean|number,signal:AbortSignal):Promise<void>
 list():Control[]
 read(path:string):number|boolean|null
 subscribe<P extends string>(path:P,handler:(value:ControlNotification<P>)=>void,signal?:AbortSignal):()=>void
}
export type ControlNotification<P extends string> =
 string extends P ? number|boolean|FxSettings['effect'] :
 P extends '/vj/state/fx/effect'|`/vj/state/fx/${string}/effect` ? FxSettings['effect'] : number|boolean
export interface MidiMapping {
 disabled?:boolean
 path:string
 input?:string
 code?:string
 mode?:'shift'|'hold'|'press'|'release'|'toggle'|'double'|'long'|'value'|'relative'
 shift?:boolean,step?:number,transform?:SignalOptions
 output?:{id:string,type:'Note'|'CC',channel:number,number:number,on:number,off:number,mode:'fixed'|'gate'|'follow',threshold:number}
}
export interface TempoState {
 ageMs:number|null,pulses:number,jitterMs:number
 bpm:number,beat:number,bar:number,beatInBar:number,input:string,output:string,synced:boolean
}
export interface Tempo {
 read():TempoState
 set(bpm:number):void
 tap():number
 ports(from?:string,to?:string):void
 subscribe(fn:(snapshot:TempoState)=>void,signal?:AbortSignal):()=>void
 after(beats:number,fn:(snapshot:TempoState)=>void,signal?:AbortSignal):()=>void
}
export interface AssetInfo {
 readonly reason:string
 readonly assetId:number,readonly title:string,readonly revision:number,readonly offline:boolean
 readonly durationUs:number,readonly tags:readonly string[]
 readonly cues:ReadonlyArray<Readonly<{cueId:number,name:string,startUs:number,endUs:number|null}>>
}
/** FX commands and notifications use native units. Normalized controls use 0..1. */
export type FxSettings = {
 on:boolean
 effect:'none'|'mono'|'sepia'
 light:number // 0..200
 sat:number   // 0..200
 hue:number   // 0..360
 blur:number  // 0..16
 mirror:boolean
 invert:boolean
}
export type VideoNodeRef = `node:${string}`
export type LayerRef = `layer:${string}`
export type ModuleValueChange =
 | {id:LayerRef,key:'opacity',value:number}
 | {id:VideoNodeRef,key:'amount',value:number}
 | {id:VideoNodeRef,key:'reset'}
 | {[K in keyof FxSettings]:{id:VideoNodeRef,key:K,value:FxSettings[K]}}[keyof FxSettings]
export interface MixSlot {
 key:string
 deck?:string
 mute?:boolean
 solo?:boolean
 opacity:number
 blend:string
}
export interface VideoGraph {
 mixNodes?:boolean
 localInputs?:boolean
 autoMix?:string
 primary?:string
 disconnected?:string[]
 version:1
 nodes:{id:string,addon:string,name?:string,settings?:Settings|{slots:MixSlot[],amount?:number},resolution?:'full'|'half'|'auto'}[]
 links:{from:string,to:string}[]
}
export interface VideoFactory {
 create(settings:Settings,id:string,scope:Pick<ComponentLifecycle,'own'>):(frame:{
  frameId:number,nowMs:number,target:CanvasRenderingContext2D
  readonly liveValue?:number|Readonly<FxSettings>
  inputs:Record<string,{drawTo(ctx:CanvasRenderingContext2D,x?:number,y?:number,width?:number,height?:number):void}>
 })=>void|false
}
export type SettingField = {label?:string,help?:string,group?:string} & (
 | {type:'integer'|'number',default?:number,min?:number,max?:number,step?:number}
 | {type:'text'|'deck',default?:string,required?:boolean}
 | {type:'boolean',default?:boolean}
 | {type:'select',choices:Record<string,string>,default?:string}
)
export interface AddonSpec {
 id:string
 api:1
 title:string
 behavior?:'create'|'connect'|'shared'|'reference'|'local'
 kind:'ui'|'panel'|'dock'|'layer'|'mixer'|'effect'|'overlay'|'output'|'video'
 views?:string[]
 replaces?:true
 packageId?:string
 packageVersion?:string
 managed?:boolean
 liveInput?:boolean
 preview?:boolean
 mixThrough?:boolean
 layerInput?:'deck'|'video'
 channelMixer?:boolean
 workspace?:'overview'|'standard'|'clips'
 providers?:('templates'|'channelModel'|'grid'|'sessionPresenter'|'serviceFactory')[]
 service?:string
 clips?:boolean
 entry:string
 input:string[]
 output:string[]
 requires:string[]
 commands:string[]
 settings:Record<string,string|SettingField>
 description?:string
 minInputs?:number
 optional:boolean
 multiple:boolean
}
export type PackageEntry = Pick<AddonSpec,'id'|'title'|'entry'|'kind'> &
 Partial<Omit<AddonSpec,'id'|'title'|'entry'|'kind'|'api'|'packageId'|'packageVersion'>>
export type AddonPackage = {
 api:1,id:string,title:string,version:string,dependencies?:Record<string,string>
} & (PackageEntry | {addons:PackageEntry[]})
export interface PackageCatalog {
 version:1
 packages:{id:string,title:string,version:string,url:string,sha256:string}[]
}
export interface DockPanel {id:string,addon:string,settings:Settings,title?:string,preview?:boolean}
export type LayoutNode = {tabs:DockPanel[],active:string} |
 {dir:'x'|'y',ratio:number,first:LayoutNode,second:LayoutNode}
export interface LayoutAdapter {
 host:HTMLElement|ShadowRoot
 name:string
 titles:Record<string,string>
 upgrade?(tree:LayoutNode):LayoutNode
 detachUnused?:boolean
 restored?(links:DockContext['links']):void
 initial?():LayoutNode
 fixedBounds?():Record<string,Pick<DOMRect,'left'|'right'|'top'|'bottom'>>
 defaults():LayoutNode
 presets?:Record<string,()=>LayoutNode>
 capture():{nodes:Record<string,HTMLElement>,release():void}
 place?:DockContext['place']
 matrix?:DockContext['matrix']
}
export type ChannelState=Record<string,unknown>
export interface DeckChannel {
 deck:string
 name:string
 bus?:string
 slots?:(ClipSlot|null)[]
 state?:ChannelState
}
export interface RoutingInfo {
 title:string
 buses:string[]
 fade:boolean
 labels?:Record<string,string>
 mode?:string
 modes?:Record<string,string>
 notes?:Record<string,string>
 detail?:string
}
export interface ChannelModel {
 buses:string[]
 defaultBus:string
 disconnected?:string
 describe(graph:WorkspaceGraph):RoutingInfo
 validate(graph:WorkspaceGraph):void
 route(context:{graph:WorkspaceGraph,channels:DeckChannel[],previous:number[],decks:string[],inputs:string[],mode?:string|boolean,mix?:number}):Partial<WorkspaceGraph>
 saveGrid?(graph:WorkspaceGraph,grid:Record<string,unknown>):WorkspaceGraph
 commands?:string[]
 binding?(graph:WorkspaceGraph,id:string):unknown
 legacyGrid?:boolean
 sessionKey?:string
 session?(sdk:PerformanceSDK,options?:Settings):Promise<PerformanceSession>
 options?(graph:WorkspaceGraph):Settings
}
export interface WorkspaceGraph {
 mappings?:MidiMapping[]
 tempo?:{bpm:number}
 video?:VideoGraph
 /** Bare ID of the original FX. Keep it even if the node has been removed. */
 fxAlias?:string
 nodeView?:{positions?:Record<string,[number,number]>,zoom?:number,ox?:number,oy?:number}
 channels?:DeckChannel[]
 mixState?:ChannelState
 matrixSix?:MatrixData
 version:1
 ui:string
 mixer:string
 decks:string[]
 inputs:string[]
 disabled:string[]
 options?:Record<string,Settings>
 layouts?:Record<string,{version?:2,tree:LayoutNode|null,presets:{name:string,tree:LayoutNode}[],
  instances?:Record<string,Settings>,
  pageDefaults?:Record<string,Settings>,pageName?:string,currentPage?:string,pages?:{id:string,name:string,tree?:LayoutNode}[]}>
 layers:{id:string,addon:string,layerInput?:'deck'|'video',name?:string,settings:Record<string,unknown>}[]
}
export interface Cue {id:number,name:string,pos:number,offset:number,approved:boolean,slot?:number,end?:number|null,loop?:boolean}
export interface Asset {id:number,name:string,len:number,photo:boolean,cues:Cue[],tags:string[],offline:boolean,archived:boolean,revision:number,wave?:number[]}
export type ClipSlot = number|{assetId:number,cueId:number}
export interface LiveDeck {
 id:number
 duration:number
 region:Cue|null
 pos:number
 playing:boolean
 loop:boolean
 onAir:boolean
 routed:boolean
 rate:number
 range:number
 lock:boolean
}
export type AnalysisSource='master'|`deck:${string}`|`input:${string}`
export interface AudioFrame {
 source:AnalysisSource
 sampleRate:number
 fftSize:number
 /** First sample in the AudioContext clock, timestamp in seconds. */
 sampleIndex:number
 timestamp:number
 volume:number
 peak:number
 rms:number
 spectrum:Float32Array
 waveform:Float32Array
}
export type AnalysisValue=number|boolean|null
export interface AudioAnalysis {
 readonly volume:number|null
 read():AudioFrame|null
 subscribe(fn:(frame:AudioFrame|null)=>void,signal?:AbortSignal):()=>void
 publish(key:string,value:AnalysisValue):void
 result(key:string):AnalysisValue
 subscribeResult(key:string,fn:(value:AnalysisValue)=>void,signal?:AbortSignal):()=>void
}
export interface EngineDiagnostics {
 /** Monotonic time and durations in milliseconds. renderMs is cumulative. */
 now:number,frames:number,maxGap:number,missed:number,renderMs:number,surfaces:number
 nodes:readonly {id:string,name:string,frames:number,ms:number,maxMs:number,width:number,height:number,error:string}[]
 missing:readonly string[]
 /** Engine lifetime counters. bytes counts transmitted RGBA payloads only. */
 transfer:{graphs:number,polls:number,sent:number,reused:number,bytes:number}
}
/** Treat nested snapshots as read-only. Clone graph before editing it. */
export interface LiveState {
 readonly graph:WorkspaceGraph
 deck:Record<string,LiveDeck>
 readonly fx:Readonly<FxSettings & {black:boolean}>
 readonly moduleValues:{
  readonly [id:`inputs:${VideoNodeRef}`]:ReadonlyArray<Readonly<MixSlot>>|undefined
  readonly [id:VideoNodeRef]:Readonly<FxSettings>|number|undefined
  readonly [id:LayerRef]:number|undefined
 }
 readonly audio:{devices:{deviceId:string,groupId:string,label:string}[],channels:string[],enabled:string[],
  inputs:{deviceId:string,label:string}[],analysis:AnalysisSource|''}
 mix:number
 projecting:boolean
 active:string[]
 io:Partial<Record<string,{ready?:boolean,level?:number,id?:string,label?:string,fps?:number,sent?:number,dropped?:number}|null>>
 warning:string
}
export interface BoardValues {
 [key:`signal:${string}`]:{value:number}
 [key:`audio:${string}`]:{value:number|boolean}
 channels:readonly Readonly<DeckChannel>[]
 folder:{id:string|number}
 'matrix:logo':{assetId:number|null,x:number,y:number,size:number,opacity:number,onAir:boolean}
 'matrix:fx':Partial<Record<'invert'|'mirror'|'blur'|'kick'|`flash.${number}`,true>>
 players:readonly number[]
 [key:`player:${number}`]:import('./index').PlayerStatus
 browser:{source:string,assetId:number,cueId:number|null}
 [key:`browser:${string}`]:BoardValues['browser']
 matrix:{row:number,column:number,assetId:number|null,cueId:number|null}
 inputs:{left:string,right:string|null}
 [key:`deck:${string}`]:{deck:string,assetId:number|null,name:string,cueId:number|null,cueName:string,playing:boolean,onAir:boolean,rate:number}
}
export interface StateBoard {
 signal(name:string,value:number|null):void
 folder(id:string|number):void
 read<K extends keyof BoardValues>(key:K):Readonly<BoardValues[K]>|null
 subscribe<K extends keyof BoardValues>(key:K,fn:(value:Readonly<BoardValues[K]>|null)=>void,signal?:AbortSignal):()=>void
 select(source:string,assetId:number|null,cueId?:number|null):void
 selectCell(row:number,column:number,slot:ClipSlot|null):void
}
export interface DockContext {
 readonly addon:string
 readonly behavior:NonNullable<AddonSpec['behavior']>
 readonly root:HTMLElement
 readonly sdk:PerformanceSDK
 readonly id:string
 readonly signal:AbortSignal
 readonly settings:Readonly<Settings>
 readonly browsers:readonly {id:string,title:string}[]
 change(patch:Settings):void
 resolve(target:string):string|undefined
 subscribe:ControllerSDK['subscribe']
 preview(canvas:HTMLCanvasElement,target:()=>string|undefined):void
 place?(slot:ClipSlot):void
 matrix?:ClipGrid & {
  live?:{
   readonly logo:{ids:number[],selected:number|null,x:number,y:number,size:number,opacity:number}
   readonly loading:boolean
   valid(id:number):boolean|undefined
   choose(id:number):void
   remove():void
   show():Promise<void>
   hide():Promise<unknown>
   adjust(key:'x'|'y'|'size'|'opacity',value:number):void
   press(owner:object|string,key:keyof BoardValues['matrix:fx']|null):void
   release():void
   subscribe(fn:()=>void,signal:AbortSignal):void
  }
  inputs:string[]
  selected():number
  select(i:number):void
  row?(i:number):Settings
  set?(i:number,key:string,value:boolean|number|string):void
 }
 links:{
  menus:ContextMenus
  manageDecks():void
  editTagShortcuts():void
  refreshNative():void
  protected():boolean
  openScreen(mode:string):void
  browse():void
  newFolder():Promise<void>
  editFolder(id:number):Promise<void>
  addToFolder(id:number,assetId:number):Promise<void>
  edit(id:number,action:'cue'|'membership'|'ext'|'edit'|'fav'|'relink',cueId?:number):void
  categories():{id:string,name:string}[]
  matches(asset:Asset,category:string):boolean
  asset(id:number):Asset|undefined
  assets():Asset[]
  folders():{id:number,name:string,assets:number[]}[]
  select(id:number,region?:number|null):void
  load(id:number,region:number|null|undefined,deck:string):void|Promise<void>
  route(index:0|1,deck:string):void
  listen(deck:string):void
  pad(deck:string,n:number,erase:boolean):void
  wave(asset:Asset):string
  notice(message:string):void
 }
}
export type DockHooks = {keepRunning?():boolean,refresh?():void,dispose?():void}
export type ActivateDock = (ctx:DockContext)=>void|DockHooks|Promise<void|DockHooks>
export interface PerformanceSDK extends ControllerSDK {
 readonly layoutCSS:string
 readonly consolePanels:ConsolePanels
 mountPanel(id:string,parent:HTMLElement,settings?:Settings):HTMLElement
 readonly modules:WorkspaceServices
 readonly session?:PerformanceSession
 readonly menus:ContextMenus
 notice(message:string):void
 performanceInputReady():boolean
 assetsChanged(files:Asset[]):void
 saveGrid(grid:Record<string,unknown>):Promise<void>
 workspace():void
 layout(adapter:LayoutAdapter):void
 readonly root:HTMLElement
 readonly signal:AbortSignal
 active():boolean
}
export interface ViewHooks {
 refresh?():void
 flush?():void|Promise<void>
}
export interface ControllerSDK {
 routingInfo(graph:WorkspaceGraph):RoutingInfo
 inputReady():boolean
 backgroundMidi():boolean
 refresh():void
 openMapping():void
 suspendLayout():void
 restoreLayout():void
 readonly midi:MidiDevices
 readonly edits:{
  commit(label:string,next:Partial<WorkspaceGraph>,keys:(keyof WorkspaceGraph)[]):Promise<void>|undefined
  readonly previous:string|undefined
  readonly next:string|undefined
  undo():Promise<void>|undefined
  redo():Promise<void>|undefined
 }
 readonly controls:Controls
 readonly clock:Tempo
 readonly data:{
  get(id:number):AssetInfo|null
  search(options?:{query?:string,online?:boolean,limit?:number}):readonly AssetInfo[]
 }
 readonly mapping:{
  readonly access:MIDIAccess|null|undefined
  connect():Promise<MIDIAccess>
  disconnect():void
  send(id:string,bytes:Uint8Array|number[],time?:number):void
  subscribe(handler:(id:string,bytes:Uint8Array,time:number)=>void):()=>void
  monitor(handler:(direction:'IN'|'OUT',id:string,bytes:Uint8Array|number[])=>void):()=>void
 }
 readonly components:Components
 readonly audio:AudioAnalysis
 readonly templates:readonly {id:string,title:string}[]
 newGraph(key:string):WorkspaceGraph
 readonly crossfade:{
  readonly duration:number
  setDuration(ms:500|1000|2000|4000):void
  move(percent:number):Promise<void>
  cut():Promise<void>
  auto():Promise<void>
 }
 readonly board:StateBoard
 needsLoadConfirmation(deck:string):boolean
 clipsVisible():boolean
 settings(id:string):Settings
 readonly state:LiveState
 readonly catalog:readonly AddonSpec[]
 readonly library:RendererLibrary
 subscribe(fn:(next:LiveState,previous:LiveState)=>void):()=>void
 previews(fn:()=>Record<string,HTMLCanvasElement|null>):void
 openVideo(id:string):void
 editing():boolean
 /** Wait for pending saves. Does not commit an open draft. */
 flush():Promise<void>
 resize(graph:WorkspaceGraph,count:number):WorkspaceGraph
 configure(graph:WorkspaceGraph):Promise<void>
 switchUI(ui:string,options?:Settings):Promise<boolean>
 mixInput(node:VideoNodeRef,key:string,field:'opacity'|'move',value:number):Promise<void>
 mixInput(node:VideoNodeRef,key:string,field:'mute'|'solo',value:boolean):Promise<void>
 mixInput(node:VideoNodeRef,key:string,field:'blend',value:string):Promise<void>
 command(op:'play',value:Cue,deck:string):Promise<void>
 command(op:'load',value:{assetId:number,cueId?:number,confirmed?:boolean},deck:string):Promise<boolean|undefined>
 command(op:'play'|'start'|'pause'|'listen'|'loop'|'lock',value:null,deck:string):Promise<void>
 command(op:'tempo',value:{percent:number,range:6|10|50|100},deck:string):Promise<void>
 command(op:'seek',seconds:number,deck:string):Promise<void>
 command(op:'mix'|'volume'|'transition',value:number):Promise<void>
 command(op:'mix'|'transition',value:number,node:VideoNodeRef):Promise<void>
 command(op:'fx',value:Partial<LiveState['fx']>):Promise<void>
 command(op:'fx',value:Partial<FxSettings>,node:VideoNodeRef):Promise<void>
 command(op:'moduleValue',value:ModuleValueChange):Promise<void>
 command(op:'diagnostics'):Promise<EngineDiagnostics>
 command(op:'project'|'pickWindow',value:string):Promise<void>
 command(op:'endProject'|'endPip'):Promise<void>
 command(op:'spout'|'ndiout'|'recorder',value?:{action:'stop'}):Promise<void>
 command(op:'spout',value:{fps:15|24|30}):Promise<void>
 command(op:'camera'|'spoutin'|'ndiin',value:{action:'list'}):Promise<[string,string][]>
 command(op:'camera'|'spoutin'|'ndiin',value:{action:'stop'}|{action:'start',id:string,level?:number}|{action:'opacity',level:number}):Promise<void>
}
export type VideoSource = (deck:string)=>HTMLVideoElement|HTMLImageElement|HTMLCanvasElement|null|undefined
export interface EngineSDK {
 readonly id:string
 readonly key?:string
 program():HTMLCanvasElement
 pixels():Uint8ClampedArray
 videoIO(key:string,op:'list'):Promise<[string,string][]>
 videoIO(key:string,op:'read',token:string):Promise<{width:number,height:number,data:Uint8Array}|null>
 videoIO(key:string,op:'start'|'stop'|'send',value?:string|{id:string,token:string}|Uint8ClampedArray):Promise<unknown>
 recording(op:'start'):Promise<string|null>
 recording(op:'stop'|'finished'|'write',value?:Uint8Array):Promise<unknown>
 onFinishRecording(fn:()=>void):()=>void
 readonly components:Components
 readonly audio:AudioAnalysis
 loadStill(id:number):Promise<HTMLImageElement>
 settings(id:string):Settings
 source(deck:string):HTMLVideoElement|HTMLImageElement|undefined
 paint(ctx:CanvasRenderingContext2D,deck:string,alpha?:number,source?:VideoSource):void
 transport:{loaded(deck:string):boolean,start(deck:string):void}
 notice(message:string):Promise<void>
 sendPixels(data:Uint8ClampedArray|null):Promise<boolean>
 capture(id:string):Promise<void>
}
export interface Layer {
 draw(ctx:CanvasRenderingContext2D,settings:Record<string,unknown>,frameId?:number,image?:CanvasImageSource):void
 onAir?(deck:string,settings:Record<string,unknown>):boolean
}
export interface BoundLayer {
 draw(ctx:CanvasRenderingContext2D,settings:Record<string,unknown>,frameId:number,image?:CanvasImageSource):void
 onAir?:Layer['onAir']
}
export interface LayerFactory {
 bindLayers(layers:ReadonlyArray<WorkspaceGraph['layers'][number]>,source?:()=>CanvasImageSource|null):ReadonlyMap<string,BoundLayer>
}
export interface Mixer {
 configure?(graph:WorkspaceGraph,reset:boolean):void
 onAir?(deck:string,inputs:string[]):boolean
 dispose?():void
 readonly value:number
 gain(deck:string,inputs:string[]):number
 mix(percent:number):void
 transition(durationMs:number,inputs:string[]):void
 advance(nowMs:number):void
 draw(ctx:CanvasRenderingContext2D,inputs:string[],source?:VideoSource):void
}

/** API 1 renderer services. Providers are named exports, never executable metadata. */
export interface ConsolePanels {
 console:HTMLElement
 fade:HTMLElement
 program:HTMLElement
 library:HTMLElement
 effects:HTMLElement
 speed:HTMLSelectElement
 deck(side:string):HTMLElement|null
}
export interface ContextMenus {
 asset(event:MouseEvent,id:number,region?:number|null,options?:{
  manage?:boolean,place?:()=>void,source?:string,highlight?:()=>void
 }):void
 playlist(event:MouseEvent,key:string):void
 deck(event:MouseEvent,deck:string,slot?:number):void
}
export interface MidiDevices {
 selection:Map<string,string>
 connect():Promise<MIDIAccess>
 input(port:MIDIInput,fn:(event:MIDIMessageEvent)=>void):()=>void
 watch(access:MIDIAccess,fn:(event:MIDIConnectionEvent)=>void):()=>void
 decode(event:MIDIMessageEvent):{standard:string,code:string,value:number,cc:boolean,down:boolean}|undefined
}
export type FolderInfo={id:number,name:string,assets:number[]}
export type ImportResult={files:Asset[],imported:number[],first?:number}|null
export interface RendererLibrary {
 init():{files:Asset[],folders:FolderInfo[],settings:Record<string,unknown>}
 onNotice(fn:(message:string)=>void):()=>void
 onExternal(fn:(file:Asset,next:number)=>void):()=>void
 onAvailability(fn:(file:Asset)=>void):()=>void
 folder(action:string,id:number,value:unknown):Promise<FolderInfo[]>
 choose(directory:boolean,relink:number):Promise<ImportResult>
 drop(files:File[]):Promise<ImportResult>
 scan():Promise<ImportResult>
 onChange(fn:(ids:number[])=>void):()=>void
 device(key:'streamdeck',token:string,op:'list'):Promise<[string,string][]>
 device(key:'streamdeck',token:string,op:'start',path:string):Promise<number[]>
 device(key:'streamdeck',token:string,op:'color',value:{index:number,on:boolean}):Promise<void>
 device(key:'osc',token:string,op:'start',config:{peer:string,input:number,output:number}):Promise<void>
 device(key:'osc',token:string,op:'send',value:{path:string,value:number|boolean}):Promise<void>
 device(key:'osc'|'streamdeck',token:string,op:'stop'):Promise<void>
 onDevice(fn:(token:string,event:string,data:string|number|{path:string,value?:number})=>void):()=>void
}
export interface ClipGrid {
 indices:number[]
 columns:number[]
 files:Map<number,Asset>
 folders:FolderInfo[]
 busy:Map<number,number>
 playing:number[]
 ingest(files:File[]|null,at?:[number,number]):Promise<void>
 fill(list:ClipSlot[]):void
 placeNext():void
 options:Settings
 data:{rows:Settings[],slots:(ClipSlot|null)[][],master:number,groups:boolean[],cross?:number,ab?:boolean}
 readonly armed:ClipSlot|null
 readonly version:number
 readonly mediaVersion:number
 arm(slot:ClipSlot|null):void
 fire(column:number,row?:number):void
 pick(row:number,column:number):void
 invalidate():void
 setSlot(row:number,column:number,slot:ClipSlot|null):void
 swapSlots(from:[number,number],to:[number,number]):void
 run(fn:()=>unknown):void
 save(delay?:number):void
}
export interface GridProvider {
 stale?():boolean
 matrix:NonNullable<DockContext['matrix']>
 refresh():void
 flush():Promise<void>
 place(slot:ClipSlot):void
 dispose():void
}
export interface PerformanceSession extends Omit<GridProvider,'dispose'> {
 readonly dialogOpen:boolean
 resetTools():void
 escape():void
 attach(presenter:{dialogOpen():boolean,drawerOpen():boolean,escape():void,summary(n:number):void,
  toggleDrawer():void,midi():Promise<void>,hint():void,notify(message:string):void,
  modal(title:string,html:string,handler?:(option:string)=>void):void,
  confirmAction(title:string,detail:string,label:string,fn:()=>void):void,recall(apply:()=>void,cancel:()=>void):void}):void
}
export interface WorkspaceService {
 configure():void
 dispose():void
}
export interface WorkspaceServices {
 acquire<T extends WorkspaceService=WorkspaceService>(key:string,initial:Readonly<Settings>):{
  settings:Settings,service:T,bind(listener:(changed:boolean)=>void,signal:AbortSignal):void,update(patch:Settings):void
 }
 drop(key:string):void
 snapshot():Record<string,Settings>
}
export interface AddonProviders {
 channelModel?:ChannelModel
 templates?:{
  title?:string
  pageName?:string
  startup?:boolean
  session?:string
  page?:{id:string,title:string,fields?:Record<string,string|null>}
  setup?:{mixer?:string,decks?:number,buses?:string[],mode?:string,mix?:number}
  defaults(sdk:{state:{graph:WorkspaceGraph},settings:ControllerSDK['settings']},options?:Settings):LayoutNode
  presets?:Record<string,()=>LayoutNode>
  variants?:{id:string,title:string,pageName?:string,last?:boolean,build:()=>LayoutNode}[]
 }
 sessionPresenter?(sdk:PerformanceSDK,session:PerformanceSession):void|Promise<void>
 grid?(sdk:PerformanceSDK,links:DockContext['links']):GridProvider
 serviceFactory?(sdk:ControllerSDK & {signal:AbortSignal,notice(message:string):void},settings:Settings,
  id:string,emit:()=>void):WorkspaceService
}
export interface EngineHooks {
 readonly active?:boolean
 dispose?():void|Promise<void>
 ioStatus?():LiveState['io'][string]
 draw?(target:CanvasRenderingContext2D,now:number):void
}
export type ActivateUI=(sdk:PerformanceSDK)=>void|ViewHooks|(()=>void)|Promise<void|ViewHooks|(()=>void)>
export interface PanelServices {
 mount?(parent:HTMLElement,settings:Settings,signal:AbortSignal):HTMLElement
 [key:string]:unknown
}
export type ActivatePanel=(sdk:ControllerSDK & {shell:PanelShell},spec:AddonSpec)=>void|PanelServices|Promise<void|PanelServices>
/** Interoperation with the permanent library/deck controls. See Samples/standard/standard. */
export interface PanelShell {
 $(selector:string):HTMLElement|null
 $$(selector:string):HTMLElement[]
 readonly ICONS:Record<string,string>
 readonly D:string[]
 readonly deck:LiveState['deck']
 readonly db:{files:Asset[],[key:string]:unknown}
 readonly page:string
 readonly initial:ReturnType<RendererLibrary['init']>
 readonly collections:Map<string,{id:number,name:string,assets:Set<number>}>
 readonly tagColors:string[]
 selected:number
 cue:number|null
 folder:string
 uid:number
 filter:string
 phonesSave:number
 file(id:number):Asset|undefined
 f():Asset
 cues(asset:Asset):Cue[]
 chosen():Cue|undefined
 /** Pass edited asset IDs, [] for settings only, or omit to check all assets. */
 save(assetIds?:readonly number[]):boolean
 /** Replace top-level settings only after the host saves them. Excludes graph, files and nextCue. */
 commitSettings(patch:Record<string,unknown>):boolean
 notice(message:string):void
 modal(title:string,content:string):void
 close():void
 icon(name:string):string
 esc(value:unknown):string
 drawLibrary():void
 drawDeck(id:string):void
 enabled(id:string):boolean
 performanceInputReady():boolean
 actions(title:string,action:string,value?:string):string
 assignSlots(asset:Asset):void
 readonly audioMixer:{toggle(deck:string):void,volume(value:number):void,update():void}
 bindFolders():void
 check(label:string,id:string,value:boolean):string
 choose(id:number,cue?:number|null):void
 clearPad(deck:string,index:number):void
 command(action:string,value?:string|number):void
 customFolders():string
 deckId(deck:string):string
 drawFolders():void
 editCollections(action:string,id:number,value:unknown):Promise<void>
 field(label:string,id:string,value:unknown,type?:string):string
 hotCue(deck:string,index:number):void
 ib(name:string,act:string,label:string,value?:string|number):string
 imageUrl(asset:Asset,us?:number):string
 inFolder(asset:Asset,key:string,tag?:string):boolean
 ingest(action:string,files?:File[],side?:string,destination?:Pick<FolderInfo,'id'>):Promise<void>
 inspector():void
 invalid(message:string):void
 libraryFolders():[string,string,string][]
 readonly libraryManager:{activeIds():number[],dragIds(id:number):number[],drawTabs():void,reset():void,
  sync(list:Asset[]):void,summary():boolean,pick(id:number,event:MouseEvent,toggle?:boolean):void,action(name:string):void}
 readonly libraryTags:{readonly size:number,matches(asset:Asset):boolean,sidebar():string,preview(asset:Asset):string,
  details(asset:Asset):string,add(ids:number[]):void,clear():void,toggle(tag:string):void,editShortcuts():void,open():void,parse(value:string):string[]}
 loadDeck(deck:string,force?:boolean,id?:number,region?:number|null):Promise<unknown>
 modules():void
 padMode():boolean
 pads(deck:string,asset:Asset):string
 play(deck:string):void
 remember(asset:Asset):void
 resetFilters():void
 results():void
 send(operation:string,value?:unknown,deck?:string):Promise<unknown>
 setMix(percent:number):void
 sideColor(deck:string):string
 still(src:string,cls?:string):string
 syncFolders(folders:FolderInfo[]):void
 thumbnail(asset:Asset,cue:Cue):string
 time(seconds:number,decimal?:boolean):string
 updateMix():void
 waveform(asset:Asset):string
}
export interface AudioOutputs {
 devices:LiveState['audio']['devices']
 readonly outputs:LiveState['audio']['devices']
 device(id?:string):LiveState['audio']['devices'][number]|undefined
 conflict(phones:string,program:string,audio:boolean):boolean
 canMonitor(settings:{phonesDevice?:string,programDevice?:string,audio?:boolean}):boolean
}
export interface RendererTools {
 AudioOutputs:new()=>AudioOutputs
 createChannelModel(options:{buses:string[],columns?:number,defaultBus?:string,disconnected?:string,title?:string,initial?:ChannelState,channel?:ChannelState,fade?:boolean}):ChannelModel
 routingInfo(graph:WorkspaceGraph):RoutingInfo
 item(addon:string,settings?:Settings):DockPanel
 leaf(...tabs:DockPanel[]):LayoutNode
 split(dir:'x'|'y',ratio:number,first:LayoutNode,second:LayoutNode):LayoutNode
 overview():LayoutNode
 captureNodes(map:Record<string,HTMLElement|HTMLElement[]|null>):ReturnType<LayoutAdapter['capture']>
 compositor(sdk:EngineSDK,pair?:boolean):Mixer
 normalizeSearch(value:string):string
 usesMixNodes(video?:VideoGraph):boolean
 usesLocalInputs(video?:VideoGraph):boolean
 /** Match all query terms across fields prepared with normalizeSearch. */
 searchQuery(value:string):{text:string,terms:readonly string[],matches(fields:readonly string[]):boolean}
 sameData(a:unknown,b:unknown):boolean
 aliasFx(graph:WorkspaceGraph):VideoGraph['nodes'][number]|undefined
 fxSettings(value:Settings,recover?:boolean):FxSettings
 fxFields:Record<string,SettingField>
 neutralFx:FxSettings
 moduleAt(graph:WorkspaceGraph,id:string):WorkspaceGraph['layers'][number]|VideoGraph['nodes'][number]|undefined
 isMix(node?:{addon:string}):boolean
 mixSlots(node:VideoGraph['nodes'][number]|undefined,values?:LiveState['moduleValues']):ReadonlyArray<Readonly<MixSlot>>|undefined
 mixSlotLabel(node:VideoGraph['nodes'][number],key:string,slots?:ReadonlyArray<Readonly<MixSlot>>):string
 labels(graph:WorkspaceGraph,catalog:readonly AddonSpec[]):Map<string,string>
 source(graph:WorkspaceGraph,to:string):string|undefined
 videoPorts(graph:WorkspaceGraph):[string,string][]
 entries(files:Map<number,Asset>,folders:FolderInfo[],bin:Settings):ClipSlot[]
 assetOf(slot:ClipSlot):number
 keyOf(slot:ClipSlot):string
 matches(slot:ClipSlot,deck:LiveDeck):boolean
 resolveSlot(files:Map<number,Asset>,slot:ClipSlot):{file?:Asset,cue?:Cue|null,error:string}
 signals:{transform(options:SignalOptions):(value:number|null)=>number|null,
  combine(mode:'replace'|'add'|'multiply'|'min'|'max',base:number,value:number,min?:number,max?:number):number}
 fxPath(graph:WorkspaceGraph,id:string):string
 indices:number[]
 bins:string[]
 modes:Record<string,string>
 controls:[string,string,number,number,string][]
 fxDefaults:Settings
 freshRow(index:number):Settings
 groupAt(data:MatrixData,index:number):number
 groupMuted(data:MatrixData,index:number):boolean
 waiting(data:MatrixData,index:number,cross:number|null):boolean
 mixedRows(data:MatrixData,count:number,localInputs?:boolean):Settings[]
 crossPosition(data:MatrixData,count:number):number|null
 busLevel(index:number,cross:number|null):number
 level(rows:Settings[],index:number):number
 monitorStatus(data:MatrixData,rows:Settings[],index:number,deck:LiveDeck,black:boolean,photo:boolean,
  cross:number|null):{status:string,transport:string,air:boolean,reason?:string}
 gridState(saved?:Record<string,unknown>,count?:number,columns?:number):{bin:number,bins:Settings[],slots:MatrixData['slots']}
 assign(slots:MatrixData['slots'],items:ClipSlot[],start?:[number,number],rows?:number[],columns?:number[]):number
 setup(sdk:ControllerSDK,options?:Settings):{data:MatrixData,graph:WorkspaceGraph,recall?:unknown}
 createGrid(config:Pick<ClipGrid,'indices'|'columns'|'options'|'data'|'files'|'save'|'run'> & {
  sdk:PerformanceSDK,inputs:string[],selected():number,select(i:number):void,notify(message:string):void,
  update():void,guarded():boolean,editing():boolean,resetEdit():void,
  modal(title:string,html:string,handler?:(value:string)=>void):void,
  confirmAction(title:string,detail:string,label:string,fn:()=>void):void
 }):Omit<ClipGrid,'folders'> & {inputs:string[],selected():number,select(i:number):void}
 effects:Record<string,string>
 layoutDefaults:LogoLayout
 geometry(value?:Partial<LogoLayout>):LogoLayout
 logoSettings(saved?:Partial<LogoLayout>&{ids?:number[],selected?:number|null}):LogoLayout & {ids:number[],selected:number|null}
 liveControls(config:{sdk:PerformanceSDK,data:MatrixData,save:ClipGrid['save'],notify(message:string):void,
  files:Map<number,Asset>,disarm():void}):NonNullable<NonNullable<DockContext['matrix']>['live']>
 createLive(loadStill:EngineSDK['loadStill'],now?:()=>number):{
  hold(keys:string[]):void,release():void,reset():void,advance():void,flashing(index:number):boolean,
  logo(action:{op:'show'|'hide'|'adjust',id?:number,settings?:Partial<LogoLayout>}):Promise<boolean>,
  background(ctx:CanvasRenderingContext2D):void,overlay(ctx:CanvasRenderingContext2D):void,
  snapshot():{logo:LogoLayout & {assetId:number|null},fx:Record<string,boolean>}
 }
}
declare global {var vjTools:Readonly<RendererTools>}

export type MatrixData=ClipGrid['data'] & {channels?:DeckChannel[]}
export type LogoLayout={x:number,y:number,size:number,opacity:number}
