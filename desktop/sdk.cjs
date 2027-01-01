const {normalizeSearch,searchQuery}=require('./base/search.mjs')
const extensions=require('./extensions.cjs')
function createSDK(lib,owner){
 const asset=id=>{
  const x=lib.get(id)
  if(!x)throw Error('素材がありません')
  return x
 }
 const view=x=>({
  assetId:x.id,fileId:x.fileId,title:x.name,tags:x.tags,revision:x.revision,offline:x.offline,
  durationUs:Math.round(x.len*1e6),cues:x.cues.map(c=>({
   cueId:c.id,assetId:x.id,name:c.name,color:c.color,startUs:Math.round(c.pos*1e6),
   endUs:c.end==null?null:Math.round(c.end*1e6),loop:c.loop,origin:c.auto?'analysis':'manual',approved:c.approved
  }))
 })
 function commit(x,revision){
  lib.save({...lib.settings(),nextCue:Math.max(lib.nextCue(),...x.cues.map(c=>c.id+1))},[{...x,revision}])
  return view(asset(x.id))
 }
 function cue(input){
  if(!input.name?.trim()||!Number.isSafeInteger(input.startUs)||(input.endUs!=null&&!Number.isSafeInteger(input.endUs)))throw Error('キューの形式が不正です')
  const color=input.color||'#64dff8'
  if(!/^#[0-9a-f]{6}$/i.test(color))throw Error('色の形式が不正です')
  return {name:input.name.trim(),pos:input.startUs/1e6,end:input.endUs==null?null:input.endUs/1e6,loop:!!input.loop,color}
 }
 return {
  assets:{
   search({query='',includeCandidates=false}={}){
    const {matches}=searchQuery(query)
    return lib.searchEntries().filter(x=>!x.archived).map(view).map(x=>({...x,cues:x.cues.filter(c=>includeCandidates||c.approved)})).filter(x=>{
     const fields=normalizeSearch([x.title,...x.tags,...x.cues.map(c=>c.name)].join(' '))
     return matches([fields])
    })
   },
   get:id=>view(asset(id)),
   async resolve(id){const x=asset(id);return !x.archived&&!!await lib.resolve(x.fileId)}
  },
  tags:{assign(id,revision,tags){
   if(!Array.isArray(tags)||tags.some(t=>typeof t!=='string'))throw Error('タグの形式が不正です')
   return commit({...asset(id),tags:[...new Set(tags)]},revision)
  }},
  cues:{save(id,revision,input){
   const x=asset(id),entry=cue(input)
   if(input.cueId!=null){
    const old=x.cues.find(c=>c.id===input.cueId)
    if(!old)throw Error('キューがありません')
    Object.assign(old,entry,{approved:old.approved||!!input.approved})
   }else x.cues.push({...entry,id:lib.nextCue(),offset:0,auto:false,approved:true})
   return commit(x,revision)
  }},
  analysis:{publish(id,revision,items){
   const x=asset(id)
   if(revision!==x.revision)throw Error('更新が競合しました')
   const start=lib.nextCue();let next=start
   for(const input of items){
    const entry=cue(input)
    if(!x.cues.some(c=>c.pos===entry.pos&&c.name===entry.name))x.cues.push({...entry,id:next++,auto:true,approved:false,offset:0})
   }
   if(next===lib.nextCue())return view(x)
   const result=commit(x,revision)
   const ext=extensions(lib.db,owner)
   for(const c of result.cues.filter(c=>c.cueId>=start&&!c.approved)){
    if(items.some(v=>v.name===c.name&&v.startUs===c.startUs))ext.save('cue',c.cueId,'analysis',{owner})
   }
   return result
  }},
  media:{getFrame:(id,us)=>lib.frame(id,us)},
  extensions:extensions(lib.db,owner),
  onChange(handler){lib.on('library.changed',handler);return ()=>lib.off('library.changed',handler)}
 }
}
module.exports=createSDK
