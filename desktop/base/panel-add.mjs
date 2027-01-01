import {item} from './layout-tree.mjs'
import {choicesFor,canAddPanel,deckKey,deckSettings} from './panel-behavior.mjs'
import {videoPorts,resolvedLinks} from './video-graph.mjs'
import {appendDeck,createModule,source,labels,moduleAt,rootOf,removeModule,targetName,
 moduleOrigin,moduleConnections,moduleSettings,duplicateModule} from './composition.mjs'
import {effects,fxTitle} from './fx.mjs'
import {element,button,select,field,settingsFields,inputName} from './node-fields.mjs'

const newLabel='新規モジュールを追加',existingLabel='既存モジュールを追加'

// Both entry points use the same availability rules, including single-instance panels.
export function panelChoices(sdk,specs,existing,removed,allPanels){
 const g=sdk.draft.graph(),names=labels(g,sdk.catalog),choices=[]
 const push=(fresh,label,id,section)=>choices.push({fresh,label,id,section})
 if(g.channels)push(true,'デッキ','new.deck')
 for(const spec of choicesFor(sdk.catalog,g)){
  const section=spec.liveInput?'映像入力':spec.kind==='layer'&&spec.behavior!=='connect'?'合成レイヤー':'エフェクト'
  if(spec.id==='video.fx')for(const [id,label] of Object.entries(effects))push(true,label,'fx:'+id,section)
  push(true,spec.title+(spec.liveInput?'（映像ノード）':''),'add:'+spec.id,section)
 }
 for(const [id,s] of specs){
  if(!canAddPanel(id,specs,existing))continue
  if(id==='dock.module'){
   for(const [key,name] of names){
    const n=moduleAt(g,key)
    if(!n)continue
    const effect=n.addon==='video.fx'&&fxTitle(n.settings,true)
    push(false,effect&&effect!=='FX'&&effect!==name?effect+' · '+name:name,'use:'+key)
   }
   continue
  }
  const fresh=['create','connect','local'].includes(s.behavior)
  const section=s.managed&&s.behavior!=='local'&&s.views?.length?sdk.catalog.find(v=>v.templates?.session&&s.views.includes(v.id))?.templates.page?.title:
   ['dock.osc','dock.streamdeck','dock.camera','dock.spout','dock.ndi','dock.recorder','dock.beat','dock.tempo'].includes(id)?'機器・信号':
   deckKey(id)?'接続先を選んで追加':undefined
  push(fresh,s.title+(['dock.camera','dock.spout','dock.ndi'].includes(id)?'（機器操作）':''),id,section)
 }
 const instances=sdk.modules.snapshot()
 for(const {p} of allPanels())if(p.addon==='dock.automation'){
  const key='automation:'+(p.settings.instance??p.id)
  instances[key]??=p.settings
 }
 if(canAddPanel('dock.automation',specs,existing))for(const [key,config] of Object.entries(instances)){
  if(key.startsWith('automation:')&&!removed.has(key))push(false,'Automation · '+(config.name||key.slice(11,15)),key)
 }
 return choices
}
export function fillPanelMenu(add,choices){
 for(const fresh of [true,false]){
  const group=element('optgroup')
  group.label=fresh?newLabel:existingLabel
  for(const c of choices)if(c.fresh===fresh)group.append(new Option(c.label,c.id))
  if(group.childElementCount)add.append(group)
 }
}
export function panelMenuItems(choices,sdk,actions,insert){
 const groups=[{label:newLabel,children:[]},{label:existingLabel,children:[]}]
 const [fresh,existing]=groups.map(g=>g.children)
 const decks=choices.filter(c=>deckKey(c.id))
 const g=sdk.draft.graph(),names=labels(g,sdk.catalog)
 if(decks.length)for(const deck of g.decks){
  existing.push({label:names.get('deck:'+deck),children:decks.map(({id,label})=>({
   label,run:()=>insert(item(id,deckSettings(id,deck)))
  }))})
 }
 const byInstance=c=>c.id.startsWith('use:')||c.id.startsWith('automation:')
 for(const {id,label,fresh:create,section} of [...choices.filter(byInstance),...choices.filter(c=>!byInstance(c))]){
  const list=create?fresh:existing
  const entry={label,run:()=>actions.add(id)}
  if(!section){list.push(entry);continue}
  let group=list.find(row=>row.children&&row.label===section)
  if(!group){group={label:section,children:[]};list.push(group)}
  group.children.push(entry)
 }
 return groups.filter(g=>g.children.length)
}
function form(dialog,title){
 dialog.replaceChildren(element('h3',title))
 const body=element('div'),error=element('p','','dk-error'),actions=element('div')
 dialog.append(body,error,actions)
 actions.append(button('キャンセル',()=>dialog.close()))
 dialog.showModal()
 return {body,action(label,fn){
  const b=button(label,()=>{
   try{
    const invalid=body.querySelector(':invalid')
    if(invalid){invalid.reportValidity();return}
    fn();dialog.close()
   }catch(e){error.textContent=e.message}
  })
  actions.append(b)
 }}
}
export function panelActions({sdk,current,dialog,insert,drop,links,treePanels,automationRefs}){
 const {draft,catalog}=sdk
 function context(g){
  const p=current(),t=p.settings[deckKey(p.addon)??'target'],id=p.settings.module
  if(id)return moduleOrigin(g,id)
  if(p.addon==='dock.program'||p.addon==='mx.output'||t==='program')return 'program.out'
  if(t?.startsWith('video:'))return t.slice(6)
  if(g.decks.includes(t))return 'deck:'+t+'.out'
  if(['left','right'].includes(t)){
   const d=g.inputs[t==='left'?0:1]
   if(d)return 'deck:'+d+'.out'
  }
 }
 function add(value,copy){
  const g=draft.graph(),names=labels(g,catalog),focus=context(g)
  const deck=focus?.startsWith('deck:')?rootOf(focus).slice(5):undefined
  const decks=g.decks.map(d=>[d,names.get('deck:'+d)])
  const choices=(arr,pref)=>select([['','選択してください'],...arr],arr.some(([v])=>v===pref)?pref:arr.length===1?arr[0][0]:'')
  if(value.startsWith('use:')){
   const module=value.slice(4),n=moduleAt(g,module)
   if(!n)return links.notice('参照先の映像処理がありません')
   const p=item('dock.module',{module})
   p.title=names.get(module)
   insert(p);return
  }
  if(value.startsWith('automation:')){
   insert(item('dock.automation',{instance:value.slice(11)}));return
  }
  if(value==='new.deck'){
   const p=item('dock.transport')
   insert(p,x=>{p.settings.target=appendDeck(x);p.title='デッキ '+p.settings.target.toUpperCase()})
   return
  }
  if(value.startsWith('add:')||value.startsWith('fx:')){
   const id=value.startsWith('fx:')?'video.fx':value.slice(4)
   const spec=catalog.find(s=>s.id===id),layer=spec.kind==='layer'
   const {body,action}=form(dialog,spec.title+' を追加')
   const config=moduleSettings(g,spec,{copy,settings:value.startsWith('fx:')?{effect:value.slice(3)}:{}})
   const ports=videoPorts(g).filter(([p])=>!layer||p!=='program.out')
   if(spec.input.includes('deck'))config.deck=copy?.settings.deck??deck??(decks.length===1?decks[0][0]:'')
   const linksIn={},original=copy?(layer?'layer:':'node:')+copy.id:''
   const keys=layer?(spec.layerInput==='video'?['in']:[]):config.slots?.map(s=>s.key)??spec.input
   for(const [i,key] of keys.entries()){
    const prev=original?source(g,original+'.'+key):i===0?focus:null
    linksIn[key]=field(body,inputName(key,{addon:id,settings:config}),choices(ports,prev))
    linksIn[key].required=!config.slots
   }
   let destination
   if(!layer){
    destination=field(body,'送り先',element('select'))
    function routes(){
     const from=linksIn.in?.value
     const edges=from?resolvedLinks(g).filter(l=>l.from===from):[]
     const target=current().settings.module
     destination.replaceChildren(new Option('プレビューのみ','preview'),new Option('新規レイヤーに重ねる','new'))
     for(const {to} of edges)destination.add(new Option(targetName(to,names,g)+' の直前',to))
     if(edges.length>1){
      destination.add(new Option('全送り先の直前','all'))
      destination.add(new Option('送り先を選択',''))
     }
     destination.value=copy?'preview':edges.find(l=>rootOf(l.to)===target)?.to??(edges.length===1?edges[0].to:edges.length?'':'preview')
     destination.required=true
    }
    routes()
    if(linksIn.in)linksIn.in.onchange=routes
   }
   settingsFields(body,spec,{settings:config},g,(k,v)=>config[k]=v)
   if(spec.input.includes('deck'))body.querySelector('[name=deck]').required=true
   body.append(element('p','保存まで本番映像は変わりません。'))
   action('追加',()=>{
    const p=item('dock.module')
    insert(p,x=>{
     const sources=Object.fromEntries(Object.entries(linksIn).map(([k,el])=>[k,el.value]))
     const to=destination?.value
     const targets=to==='all'?resolvedLinks(x).filter(l=>l.from===sources.in).map(l=>l.to):to?.includes('.')?[to]:[]
     const key=createModule(x,spec,{sources,settings:config,targets,copy})
     if(to==='new')createModule(x,catalog.find(m=>m.id==='route'),{sources:{in:key+'.out'}})
     p.settings.module=key
     p.title=id==='video.fx'?fxTitle(config):spec.title
    })
   })
   return
  }
  const q=item(value)
  let opts,initial=deck
  const key=deckKey(value)
  if(key){
   opts=[...decks]
   if(key==='deck'){
    opts.push(['follow','選択段に追従'])
   }else{
    opts.push(['left','左入力に追従'],['right','右入力に追従'],['air','送出中の1台に追従'])
    if(sdk.session)opts.push(['layer','選択段に追従'])
   }
   if(value==='dock.preview'){
    opts.push(['program','PROGRAM'],...videoPorts(g).filter(([id])=>/^(node:|mix\.)/.test(id)).map(([id,name])=>['video:'+id,name]))
    if(focus&&!deck)initial=focus==='program.out'?'program':'video:'+focus
   }
  }else if(['dock.cues','dock.inspector'].includes(value)){
   opts=[['browser','素材選択'],...treePanels().filter(p=>p.addon==='dock.browser').map((p,i)=>['browser:'+p.id,p.title||'ブラウザ '+(i+1)]),...decks.map(([d,t])=>['deck:'+d,t])]
   if(sdk.session)opts.push(['matrix','選択枠'])
   initial=current().addon==='dock.browser'?'browser:'+current().id:deck?'deck:'+deck:'browser'
  }
  if(!opts){insert(q);return}
  const {body,action}=form(dialog,'参照先を選択')
  const el=field(body,'接続先',choices(opts,initial))
  el.required=true
  action('追加',()=>{
   Object.assign(q.settings,key?deckSettings(value,el.value):{source:el.value})
   insert(q)
  })
 }
 function duplicate(){
  const p=current(),id=p.settings.module,g=draft.graph()
  const clone=structuredClone(p);clone.id=crypto.randomUUID()
  if(p.addon==='dock.automation')Object.assign(clone.settings,sdk.modules.snapshot()['automation:'+(p.settings.instance??p.id)])
  if(id){
   const n=moduleAt(g,id)
   if(!n)return links.notice('接続先がありません')
   const spec=catalog.find(m=>m.id===n.addon)
   if(!spec?.multiple)return insert(clone)
   if(spec.behavior==='connect')return add('add:'+n.addon,n)
   const {action}=form(dialog,'レイヤーを複製')
   action('既存の操作パネルを追加',()=>insert(clone))
   action('新しいレイヤーを作成',()=>insert(clone,x=>{
    clone.settings.module=duplicateModule(x,spec,id)
   }))
  }else if(p.addon==='dock.automation'){
   const {action}=form(dialog,'Automation を複製')
   action('別の演出として作成',()=>{delete clone.settings.instance;insert(clone)})
   action('同じ演出を操作',()=>{clone.settings.instance=p.settings.instance??p.id;insert(clone)})
  }else insert(clone)
 }
 function remove(){
  const p=current(),id=p.settings.module,n=moduleAt(draft.graph(),id)
  if(p.addon==='dock.automation'){
   const owner=p.settings.instance??p.id,refs=automationRefs(owner)
   const {action,body}=form(dialog,'Automation を外す')
   body.append(element('p','参照ページ　'+refs.join('、')))
   action('パネルのみ外す',()=>drop())
   if(refs.length===1)action('演出も削除',()=>drop(null,'automation:'+owner))
   return
  }
  if(!n)return drop()
  const refs=sdk.moduleReferences(id),g=draft.graph(),names=labels(g,catalog)
  const {body,action}=form(dialog,names.get(id)+' を外す')
  body.append(element('p','参照元　'+refs.join('、')))
  action('パネルのみ外す',()=>drop())
  if(refs.length>1)return
  const {upstream,outs}=moduleConnections(g,id)
  if(outs.length){
   if(!upstream)return
   body.append(element('p','取り外し後　'+names.get(rootOf(upstream))+' → '+outs.map(l=>names.get(rootOf(l.to))).join('、')))
  }
  action('処理も外す',()=>drop(x=>removeModule(x,id,true)))
 }
 return {add,duplicate,remove}
}
