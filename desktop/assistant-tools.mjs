const str={type:'string',minLength:1,maxLength:180},bool={type:'boolean'}
const choice=(...values)=>({...str,enum:values})
const object=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false})
const list=(items,maxItems=24)=>({type:'array',items,minItems:1,maxItems})
const tool=(name,description,inputSchema=object({}),readOnlyHint=true)=>({
 name,description,inputSchema,annotations:{readOnlyHint,destructiveHint:!readOnlyHint,openWorldHint:false}
})
const propose=(name,read,description,properties,required)=>tool(name,
 description+' 先に '+read+' で取得した snapshot を指定。direct=true なら即時保存、通常はアプリで本人の確認待ち。',
 object({snapshot:str,...properties},['snapshot',...required]),false)
export const tools=[
 tool('vj_library','素材を名前・タグ・承認済みキュー名で検索。空欄で一覧、50件ずつ。',object({query:str,offset:{type:'integer',minimum:0}})),
 tool('vj_plugins','ワークスペースの機能と、全体の導入済み追加パッケージを取得。'),
 tool('vj_layout','現在の演奏ページのパネルと分割を取得。x は左右、y は上下。ratio は先頭の割合。'),
 tool('vj_routing','現在のデッキ送出先、映像ポートと接続を取得。'),
 tool('vj_review','直接操作の許可状態 direct と直近の変更結果を確認。pending は本人の確認待ち、applied は保存済み。'),
 propose('vj_edit_assets','vj_library','検索結果の素材に表示名・お気に入り・タグの変更を提案。',
  {edits:list(object({id:{type:'integer',minimum:1},name:str,fav:bool,addTags:list(str),removeTags:list(str)},['id']),50)},['edits']),
 propose('vj_set_plugin','vj_plugins','任意機能（workspace）または導入済みパッケージ（package）の有効化・無効化を提案。',
  {scope:choice('workspace','package'),id:str,enabled:bool},['scope','id','enabled']),
 propose('vj_arrange','vj_layout','演奏ページの変更を提案。パネルIDと配置先target、sideで移動。idの代わりにaddonで追加。requiresDeckの場合はdeckも指定。分割はsplitとratio（0.05〜0.95）で調整。',
  {edits:list(object({id:str,addon:str,deck:str,target:str,side:choice('left','right','top','bottom','tab'),split:str,ratio:{type:'number',minimum:.05,maximum:.95}}))},['edits']),
 propose('vj_route','vj_routing','映像配線またはバス変更を提案。from に出力端子または auto（手動配線解除）、to に入力端子。バス変更はdeckとbusを指定。',
  {edits:list(object({from:str,to:str,deck:str,bus:str}))},['edits'])
]

// Check the same closed schemas at the controller boundary, including direct WS clients.
export function checkRequest(name,args){
 const spec=tools.find(t=>t.name===name)
 function valid(s,v){
  if(s.type==='object')return !!v&&typeof v==='object'&&!Array.isArray(v)&&s.required.every(k=>Object.hasOwn(v,k))&&
   Object.entries(v).every(([k,x])=>Object.hasOwn(s.properties,k)&&valid(s.properties[k],x))
  if(s.type==='array')return Array.isArray(v)&&v.length>=s.minItems&&v.length<=s.maxItems&&v.every(x=>valid(s.items,x))
  if(s.type==='boolean')return typeof v==='boolean'
  if(s.type==='string')return typeof v==='string'&&!!v.trim()&&v.length<=s.maxLength&&!/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(v)&&(!s.enum||s.enum.includes(v))
  return Number.isFinite(v)&&(s.type!=='integer'||Number.isSafeInteger(v))&&v>=s.minimum&&v<=(s.maximum??Number.MAX_SAFE_INTEGER)
 }
 if(!spec||!valid(spec.inputSchema,args))throw Error('未対応のツールまたは引数です')
}
