import {signals} from './signals.mjs'
import {lifecycle} from './lifecycle.mjs'
// A Component can expose ports from several families. Only the ports are typed.
const types=Object.freeze(['video','audio','signal','event','data','clock'])
const name=/^[a-zA-Z0-9_:-]+$/
const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
// Input metadata specifies requirements. Unspecified input fields are wildcards.
const fields={
 video:['width','height','fps','colorSpace','alpha'],
 audio:['sampleRate','channels'],signal:['unit','min','max','frequency'],
 event:['schema','origin','timebase'],clock:['timebase','precisionMs'],data:['schema','version']
}
function format(p,path){
 const meta=p.format??{}
 if(!record(meta))throw Error('ポート形式が不正です　'+path)
 for(const [k,v] of Object.entries(meta)){
  const valid=['min','max'].includes(k)?Number.isFinite(v):
   ['width','height','sampleRate','channels','version'].includes(k)?Number.isSafeInteger(v)&&v>0:
   ['fps','frequency','precisionMs'].includes(k)?Number.isFinite(v)&&v>0:
   typeof v==='string'&&v.trim()
  if(!fields[p.type].includes(k)||!valid)throw Error('ポート形式が不正です　'+path+' / '+k)
 }
 if(meta.min>meta.max)throw Error('ポート値域が不正です　'+path)
 return meta
}

function compile(graph){
 if(graph?.version!==1||!Array.isArray(graph.nodes)||!Array.isArray(graph.links))
  throw Error('Component 構成の形式またはバージョンが不正です')
 const nodes=new Map(),ports=new Map(),sources=new Map()
 for(const node of graph.nodes){
  const id=node?.id
  if(typeof id!=='string'||!name.test(id)||nodes.has(id))throw Error('Component ID が不正または重複しています　'+id)
  nodes.set(id,{pending:0,next:[]})
  for(const side of ['inputs','outputs']){
   if(node[side]===undefined)continue
   if(!record(node[side]))throw Error('ポート一覧が不正です　'+id)
   for(const [key,p] of Object.entries(node[side])){
    const path=id+'.'+key
    if(!name.test(key)||ports.has(path)||!record(p)||!types.includes(p.type)||
       (p.optional!==undefined&&(side!=='inputs'||typeof p.optional!=='boolean')))
     throw Error('ポート定義が不正または重複しています　'+path)
    // A contract distinguishes e.g. normalized values from BPM, or two data schemas.
    if(typeof p.contract!=='string'||!p.contract.trim())throw Error('ポートの契約がありません　'+path)
    ports.set(path,{id,side,type:p.type,contract:p.contract,optional:p.optional,format:format(p,path)})
   }
  }
 }
 for(const link of graph.links){
  const {from,to}=link??{}
  const a=ports.get(from),b=ports.get(to)
  if(!a||!b)throw Error('ポートが見つかりません　'+(!a?from:to))
  if(a.side!=='outputs'||b.side!=='inputs')throw Error('出力から入力へ接続してください　'+from+' → '+to)
  if(a.type!==b.type||a.contract!==b.contract)
   throw Error('型が一致しません　'+from+' ('+a.type+'/'+a.contract+') → '+to+' ('+b.type+'/'+b.contract+')')
  for(const [key,v] of Object.entries(b.format))if(a.format[key]!==v)
   throw Error('ポート形式が一致しません　'+from+' → '+to+' / '+key)
  if(sources.has(to))throw Error('入力の二重接続です　'+to)
  sources.set(to,from)
  nodes.get(a.id).next.push(b.id)
  nodes.get(b.id).pending++
 }
 for(const [path,p] of ports)
  if(p.side==='inputs'&&!p.optional&&!sources.has(path))throw Error('必須入力が未接続です　'+path)
 const order=[]
 for(const [id,n] of nodes)if(!n.pending)order.push(id)
 for(let i=0;i<order.length;i++){
  for(const id of nodes.get(order[i]).next){
   const node=nodes.get(id)
   node.pending--
   if(!node.pending)order.push(id)
  }
 }
 if(order.length!==nodes.size)
  throw Error('循環接続のため実行できません　'+[...nodes.keys()].filter(id=>nodes.get(id).pending).join('、'))
 return Object.freeze({
  order:Object.freeze(order),
  sourceOf(input){
   if(ports.get(input)?.side!=='inputs')throw Error('入力ポートがありません　'+input)
   return sources.get(input)??null
  }
 })
}

// Synchronous transitions for control data. A callback returns named outputs;
// event edges deliver every occurrence, even when payloads are identical.
function connect(graph,handlers,signal){
 const plan=compile(graph),routes=new Map(),values=new Map()
 let active=true,busy=false
 for(const n of graph.nodes){
  for(const [key,p] of Object.entries(n.outputs??{})){
   if(p.type==='video'||p.type==='audio')throw Error('映像・音声は専用の描画・解析経路を使ってください')
   routes.set(n.id+'.'+key,{port:p,targets:[]})
  }
  if(Object.keys(n.inputs??{}).length&&(!Object.hasOwn(handlers,n.id)||typeof handlers[n.id]!=='function'))
   throw Error('受信処理がありません　'+n.id)
 }
 for(const {from,to} of graph.links){
  const [id,key]=to.split('.')
  routes.get(from).targets.push({id,key,receive:handlers[id]})
 }
 const scope=lifecycle(signal)
 scope.own(()=>{active=false;values.clear();routes.clear()})
 scope.activate()
 function send(output,value){
  if(!active)return
  if(busy)throw Error('処理中の再送信はできません')
  busy=true
  const queue=[]
  function push(path,v){
   const route=routes.get(path)
   if(!route)throw Error('出力ポートがありません　'+path)
   const {type,contract,format}=route.port
   if(type==='signal'&&!(contract==='boolean'?typeof v==='boolean':Number.isFinite(v)&&
      (contract!=='normalized'||v>=0&&v<=1)))throw Error('制御値が不正です　'+path)
   if(type==='signal'&&typeof v==='number'&&(v<format?.min||v>format?.max))throw Error('制御値が範囲外です　'+path)
   if(type==='signal'&&values.get(path)===v)return
   if(type==='signal')values.set(path,v)
   for(const target of route.targets){
    if(queue.length>=4096)throw Error('1回の配信上限を超えました')
    queue.push({target,v})
   }
  }
  try{
   push(output,value)
   for(let i=0;active&&i<queue.length;i++){
    const {target:{id,key,receive},v}=queue[i]
    const out=receive(key,v)
    if(!active||out===undefined)continue
    if(!record(out)||typeof out.then==='function')throw Error('同期処理の出力が不正です　'+id)
    for(const [name,val] of Object.entries(out))push(id+'.'+name,val)
   }
  }catch(e){values.clear();throw e}
  finally{busy=false}
 }
 return Object.freeze({plan,send,dispose:scope.dispose})
}

export const components=Object.freeze({types,compile,connect,signals,lifecycle})
