const fs=require('node:fs/promises'),path=require('node:path')
const media=require('./media.cjs')
const key='starter-library-v1'

// Only a new distribution profile opts in. Never use an empty list as a
// first-run signal: a user may have removed every demo clip on purpose.
async function starterLibrary(lib,root,first){
 const previous=lib.q('SELECT value FROM preference WHERE key=?').get(key)?.value
 if(!first&&(!previous||previous===root))return
 const clips=JSON.parse(await fs.readFile(path.join(root,'library.json'),'utf8'))
 const entries=[]
 for(const clip of clips){
  if(!/^(?:[a-zA-Z0-9_-]+[/])*[a-zA-Z0-9 -]+[.]mp4$/.test(clip.file))throw Error('同梱素材のファイル名が不正です')
  const file=path.join(root,clip.file)
  const stat=await fs.stat(file)
  if(stat.size!==clip.size||await media.hash(file)!==clip.hash)throw Error('同梱素材を確認してください　'+clip.file)
  entries.push({...clip,path:file,stat})
 }
 lib.transaction(()=>{
  if(first){
   const playlists=new Map()
   // Newest first in the browser. Insert in reverse so First Mix opens at the top.
   for(const e of entries)playlists.set(e.playlist,[])
   for(const e of entries.reverse()){
    const id=lib.storeFile(e.path,e.stat,e.hash,e.info)
    lib.writeTags(id,e.tags)
    playlists.get(e.playlist).push(id)
   }
   for(const [name,ids] of playlists){
    const folder=lib.q('INSERT INTO folder(name,normalized) VALUES(?,?)').run(name,name.normalize('NFKC').toLowerCase()).lastInsertRowid
    lib.addToFolder(folder,ids)
   }
  }else{
   // A portable ZIP was moved. Reconnect only its own original locations.
   const relocate=lib.q("UPDATE OR IGNORE location SET path=?,stamp=?,state='online' WHERE path=? AND file=(SELECT id FROM file WHERE hash=?)")
   for(const e of entries)relocate.run(e.path,e.stat.mtimeMs,path.join(previous,e.file),e.hash)
  }
  lib.q('INSERT OR REPLACE INTO preference VALUES(?,?)').run(key,root)
 })
}
module.exports={starterLibrary}
