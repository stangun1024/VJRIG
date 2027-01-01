// One instance per plugin. Only the host chooses the owner.
const {randomUUID}=require('node:crypto')
function extensions(db,owner){
 const q=s=>db.prepare(s)
 const check=(type,id)=>{
  if(!['asset','file','tag','cue'].includes(type)||!q('SELECT 1 FROM '+type+' WHERE id=?').get(id))throw Error('対象がありません')
 }
 function schema(type){
  const row=q('SELECT spec FROM definition WHERE owner=? AND type=?').get(owner,type)
  if(!row)throw Error('型が未登録です')
  return JSON.parse(row.spec)
 }
 return {
  save(target,id,key,data,version=1,attachment=null){
   check(target,id)
   q('INSERT OR REPLACE INTO extension VALUES(?,?,?,?,?,?,?)').run(owner,target,id,key,version,JSON.stringify(data),attachment)
  },
  get(target,id,key){
   const row=q('SELECT version,data,attachment FROM extension WHERE owner=? AND target=? AND ref=? AND key=?').get(owner,target,id,key)
   if(row)return {...row,data:JSON.parse(row.data)}
  },
  defineType(type,spec){
   if(!Number.isInteger(spec.version)||!Array.isArray(spec.public)||!Array.isArray(spec.targets))throw Error('型の定義が不正です')
   const old=q('SELECT spec FROM definition WHERE owner=? AND type=?').get(owner,type)
   if(old&&old.spec!==JSON.stringify(spec))throw Error('型の移行が必要です')
   q('INSERT OR IGNORE INTO definition VALUES(?,?,?)').run(owner,type,JSON.stringify(spec))
  },
  create(type,data,id=randomUUID()){
   const spec=schema(type)
   for(const [k,v] of Object.entries(spec.fields))if(typeof data[k]!==v)throw Error('項目が不正です '+k)
   q('INSERT INTO record VALUES(?,?,?,?)').run(owner,type,id,JSON.stringify(data))
   for(const key of spec.index||[])q('INSERT INTO lookup VALUES(?,?,?,?,?)').run(owner,type,id,key,JSON.stringify(data[key]))
   return id
  },
  link(type,id,relation,target,ref){
   if(!schema(type).targets.includes(target))throw Error('関連付けできません')
   if(target.startsWith('@')){
    if(!q('SELECT 1 FROM record WHERE owner=? AND type=? AND id=?').get(owner,target.slice(1),ref))throw Error('関連先がありません')
   }else check(target,ref)
   q('INSERT OR IGNORE INTO link VALUES(?,?,?,?,?,?)').run(owner,type,id,relation,target,String(ref))
  },
  query({plugin=owner,type,target,ref,relation,key,value}){
   const spec=q('SELECT spec FROM definition WHERE owner=? AND type=?').get(plugin,type)
   if(!spec)return []
   const pub=JSON.parse(spec.spec).public
   if(plugin!==owner&&(!pub.length||key&&!pub.includes(key)))return []
   let sql='SELECT DISTINCT r.* FROM record r LEFT JOIN link l USING(owner,type,id) WHERE r.owner=? AND r.type=?'
   const args=[plugin,type]
   for(const [k,v] of Object.entries({target,ref,relation}))if(v!=null){sql+=' AND l.'+k+'=?';args.push(String(v))}
   if(key){sql+=' AND r.id IN (SELECT id FROM lookup WHERE owner=? AND type=? AND key=? AND value=?)';args.push(plugin,type,key,JSON.stringify(value))}
   return q(sql).all(...args).map(row=>{
    const data=JSON.parse(row.data)
    return {id:row.id,data:plugin===owner?data:Object.fromEntries(Object.entries(data).filter(([k])=>pub.includes(k)))}
   })
  },
  remove(type,id){
   q('DELETE FROM record WHERE owner=? AND type=? AND id=?').run(owner,type,id)
   q('DELETE FROM link WHERE owner=? AND target=? AND ref=?').run(owner,'@'+type,id)
  }
 }
}
module.exports=extensions
