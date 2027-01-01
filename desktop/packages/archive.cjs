const fs=require('node:fs/promises')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {crc32}=require('node:zlib')
const yauzl=require('yauzl'),yazl=require('yazl')
const maxBytes=32*1024*1024,maxFiles=512,maxBundle=64*1024*1024
const types={mjs:'text/javascript',js:'text/javascript',json:'application/json',css:'text/css',md:'text/plain',txt:'text/plain',
 png:'image/png',jpeg:'image/jpeg',jpg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml',woff2:'font/woff2'}
const mime=name=>{
 const ext=path.extname(name).slice(1).toLowerCase()
 return Object.hasOwn(types,ext)?types[ext]:undefined
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
function checkName(name){
 const parts=name.split('/')
 if(name.length>240||parts.length>12||parts.some(s=>!s||s.startsWith('.')||/[\\:*?"<>|#%\x00-\x1f]/.test(s)||/[. ]$/.test(s)))
  throw Error('ファイル名を確認してください　'+name.slice(0,120))
}
async function collect(stream,max=maxBytes){
 let length=0
 const chunks=[]
 for await(const chunk of stream){
  length+=chunk.length
  if(length>max)throw Error('サイズ上限を超えました')
  chunks.push(chunk)
 }
 return Buffer.concat(chunks)
}
function bundle(){
 const files=new Map(),seen=new Set()
 let size=0
 function reserve(name,length){
  checkName(name)
  if(!mime(name))throw Error('対象外のファイルです　'+name)
  const key=name.normalize('NFC').toLowerCase()
  if(seen.has(key))throw Error('ファイル名が重複しています　'+name)
  if(seen.size>=maxFiles||length>maxBytes||(size+=length)>maxBundle)throw Error('ファイル数またはサイズの上限を超えました')
  seen.add(key)
 }
 function finish(){
  // Also accept ZIPs containing a single enclosing directory.
  const first=files.keys().next().value
  if(first?.includes('/')&&!files.has('addon.json')){
   const prefix=first.split('/')[0]+'/'
   if([...files.keys()].every(n=>n.startsWith(prefix)))
    return new Map([...files].map(([n,b])=>[n.slice(prefix.length),b]))
  }
  return files
 }
 return {files,reserve,finish}
}
async function unpack(bytes){
 if(bytes.length>maxBytes)throw Error('ZIPは32 MiBまでです')
 const zip=await yauzl.fromBufferPromise(bytes,{strictFileNames:true})
 const {files,reserve,finish}=bundle()
 try{
  if(zip.entryCount>maxFiles*2)throw Error('ZIPの項目数が多すぎます')
  for await(const e of zip.eachEntry()){
   const name=e.fileName
   if(e.isEncrypted()||((e.externalFileAttributes>>>16)&0xf000)===0xa000)throw Error('暗号化・リンクは使えません')
   if(name.endsWith('/')){checkName(name.slice(0,-1));continue}
   reserve(name,e.uncompressedSize)
   const data=await collect(await zip.openReadStreamPromise(e),e.uncompressedSize)
   if(data.length!==e.uncompressedSize||crc32(data)!==e.crc32)throw Error('ZIPが破損しています　'+name)
   files.set(name,data)
  }
  return finish()
 }finally{zip.close()}
}
async function pack(files){
 const zip=new yazl.ZipFile()
 for(const [name,data] of files)zip.addBuffer(data,name)
 zip.end()
 return collect(zip.outputStream)
}
async function readBounded(file,max=maxBytes){
 const stat=await fs.lstat(file)
 if(!stat.isFile()||stat.size>max)throw Error('ファイルの種類・容量を確認してください')
 const data=await fs.readFile(file)
 if(data.length>max)throw Error('サイズ上限を超えました')
 return data
}
async function folder(dir){
 const {files,reserve}=bundle()
 if(!(await fs.lstat(dir)).isDirectory())throw Error('実フォルダを指定してください')
 let count=0
 async function visit(prefix){
  for(const e of await fs.readdir(path.join(dir,prefix),{withFileTypes:true})){
   if(e.name.startsWith('.')||e.name==='node_modules')continue
   if(++count>1024)throw Error('項目数が多すぎます')
   const name=prefix+e.name
   checkName(name)
   if(e.isSymbolicLink())throw Error('リンクは使えません　'+name)
   if(e.isDirectory()){await visit(name+'/');continue}
   if(!e.isFile()||!mime(name))continue
   const data=await readBounded(path.join(dir,name))
   reserve(name,data.length)
   files.set(name,data)
  }
 }
 await visit('')
 return files
}
function fingerprint(files){
 const result=createHash('sha256')
 for(const name of [...files.keys()].sort())result.update(JSON.stringify([name,hash(files.get(name))]))
 return result.digest('hex')
}
module.exports={unpack,pack,folder,hash,fingerprint,collect,readBounded,mime,maxBytes}
