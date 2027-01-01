// Layouts only reference registered panels. Imported data never supplies code or markup.
export const item=(addon,settings={})=>({id:crypto.randomUUID(),addon,settings})
export const leaf=(...tabs)=>({tabs,active:tabs[0].id})
export const split=(dir,ratio,first,second)=>({dir,ratio,first,second})
export function leaves(node){
 return node.tabs?[node]:[...leaves(node.first),...leaves(node.second)]
}
export const panels=node=>leaves(node).flatMap(group=>group.tabs)
export const locate=(node,id)=>leaves(node).find(g=>g.tabs.some(p=>p.id===id))
export function normalize(node,specs,missing){
 const ids=new Set(),single=new Set()
 function read(n,depth){
  if(!n||depth>16)throw Error('分割の階層が不正です')
  if(Array.isArray(n.tabs)){
   if(!n.tabs.length)throw Error('空のパネルです')
   const tabs=n.tabs.map(p=>{
    const spec=specs.get(p.addon)??(typeof p.addon==='string'&&/^[a-z][a-z0-9.-]{0,90}$/.test(p.addon)&&missing?.(p.addon))
    if(!spec)throw Error('利用できないパネルです　'+p.addon)
    if(ids.size>=48||typeof p.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(p.id)||ids.has(p.id))throw Error('パネル数またはIDが不正です')
    if(!spec.multiple&&single.has(p.addon))throw Error('複数設置できません　'+spec.title)
    ids.add(p.id);single.add(p.addon)
    const settings={}
    for(const [k,v] of Object.entries(p.settings??{})){
     if(!/^[a-z][\w.-]{0,48}$/i.test(k)||['constructor','prototype'].includes(k)||
      !(typeof v==='boolean'||Number.isFinite(v)||typeof v==='string'&&v.length<=1024))throw Error('パネル設定が不正です')
     settings[k]=v
    }
    return {id:p.id,addon:p.addon,settings,title:typeof p.title==='string'?p.title.slice(0,36):'',
     ...(p.preview===false?{preview:false}:{})}
   })
   return {tabs,active:tabs.find(p=>p.id===n.active)?.id??tabs[0].id}
  }
  if(!['x','y'].includes(n.dir)||!Number.isFinite(n.ratio)||n.ratio<.05||n.ratio>.95)throw Error('分割比率が不正です')
  return split(n.dir,n.ratio,read(n.first,depth+1),read(n.second,depth+1))
 }
 return read(node,0)
}
export function remove(node,id){
 if(node.tabs){
  const tabs=node.tabs.filter(p=>p.id!==id)
  return tabs.length?{tabs,active:node.active===id?tabs[0].id:node.active}:null
 }
 const first=remove(node.first,id),second=remove(node.second,id)
 return first&&second?{...node,first,second}:first||second
}
export function insert(node,panel,target,side){
 if(!node)return leaf(panel)
 if(!node.tabs)return {...node,first:insert(node.first,panel,target,side),second:insert(node.second,panel,target,side)}
 if(!node.tabs.some(p=>p.id===target))return node
 if(side==='tab')return {tabs:[...node.tabs,panel],active:panel.id}
 const before=side==='left'||side==='top'
 const child=leaf(panel)
 return split(['left','right'].includes(side)?'x':'y',.5,before?child:node,before?node:child)
}
export function move(node,id,target,side){
 if(id===target||!locate(node,target))return node
 const panel=panels(node).find(p=>p.id===id)
 return panel?insert(remove(node,id),panel,target,side):node
}
