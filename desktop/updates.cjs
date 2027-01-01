const fs=require('node:fs'),path=require('node:path')
const semver=require('semver')
const {collect}=require('./packages/archive.cjs')
const {fetchAnnouncements}=require('./announcements.cjs')
const repo='stangun1024/VJRIG'
const releases='https://github.com/'+repo+'/releases/'
const day=24*60*60*1000

function releaseTag({version,vjPreview}){
 return 'v'+version+(vjPreview==null?'':'-preview.'+vjPreview)
}

// Preview tags share the same ZIP filename. Never open a URL supplied by the feed.
function latestRelease(items,current){
 if(!Array.isArray(items))throw Error('Invalid releases')
 let latest
 for(const item of items){
  const tag=item?.tag_name
  if(item?.draft||typeof tag!=='string'||!/^v\d+\.\d+\.\d+(?:-preview\.\d+)?$/.test(tag)||!semver.valid(tag))continue
  // The first Developer Preview used the bare v0.1.0 tag with prerelease=true.
  const preview=tag.includes('-preview.')
  if(preview?!current.includes('-preview.'):item.prerelease)continue
  // Earlier previews keep their original assets in the renamed repository.
  const legacy=/^v0\.1\.0-preview\.[1-4]$/.test(tag)
  const file=(legacy?'VJSystem-':'VJRIG-')+tag.split('-')[0]+'-win-x64.zip'
  if(!Array.isArray(item.assets)||!item.assets.some(a=>a?.name===file&&a.state==='uploaded'&&a.size>0))continue
  if(!latest||semver.gt(tag,latest.tag))latest={tag,file}
 }
 if(!latest)throw Error('No Windows release')
 return semver.gt(latest.tag,current)?latest:null
}

function createUpdates(dir,open,{request=(...args)=>fetch(...args),now=Date.now,pkg=require('../package.json')}={}){
 const current=releaseTag(pkg),file=path.join(dir,'updates.json')
 let enabled=true,checked=0,pending,available,items=[],hidden=[],upgraded=false
 let releaseError=false,newsError=false
 try{
  const data=JSON.parse(fs.readFileSync(file,'utf8'))
  enabled=data.enabled!==false
  if(Array.isArray(data.hidden))hidden=data.hidden.filter(id=>typeof id==='string')
  upgraded=data.current===current?data.upgraded===true:!!semver.valid(data.current)&&semver.gt(current,data.current)
  if(data.current===current&&Number.isSafeInteger(data.checked))checked=data.checked
 }catch{}
 function save(auto,time,ignored=hidden,first=upgraded){
  fs.writeFileSync(file+'.tmp',JSON.stringify({enabled:auto,checked:time,current,hidden:ignored,upgraded:first}))
  fs.renameSync(file+'.tmp',file)
  enabled=auto;checked=time;hidden=ignored;upgraded=first
 }
 const visible=()=>items.filter(item=>!hidden.includes(item.id))
 const status=()=>({enabled,current,latest:available?.tag??null,releaseError,newsError,
  announcements:visible().map(({id,title,body,button,url})=>({id,title,body,button,host:url&&new URL(url).hostname}))})
 async function checkRelease(){
  const res=await request('https://api.github.com/repos/'+repo+'/releases?per_page=30',{
   headers:{Accept:'application/vnd.github+json','User-Agent':'VJRIG/'+current},
   redirect:'error',credentials:'omit',signal:AbortSignal.timeout(7000)
  })
  if(!res.ok)throw Error('Release check failed')
  return latestRelease(JSON.parse((await collect(res.body,2*1024*1024)).toString('utf8')),current)
 }
 async function check(){
  const [release,news]=await Promise.allSettled([checkRelease(),fetchAnnouncements(request)])
  releaseError=release.status==='rejected'
  newsError=news.status==='rejected'
  available=release.value
  items=(news.value??[]).filter(item=>item.when==='always'||
   (item.when==='update'&&item.tag===available?.tag)||
   (item.when==='installed'&&upgraded&&item.tag===current))
  // The compact notice has one slot. Prefer first-launch messages over recurring ones.
  items.sort((a,b)=>Number(b.when==='installed')-Number(a.when==='installed'))
  // Keep the first-launch opportunity through offline attempts.
  if(upgraded&&!newsError)save(enabled,checked,hidden,false)
  return status()
 }
 return async(op,value)=>{
  if(op==='status')return status()
  if(op==='enable'&&typeof value==='boolean'){
   save(value,checked)
   return status()
  }
  if(op==='hide'||op==='announcement'){
   const item=visible().find(entry=>entry.id===value)
   if(!item)throw Error('Unknown announcement')
   if(op==='announcement'){
    if(!item.url)throw Error('No announcement link')
    return open(item.url)
   }
   save(enabled,checked,[...hidden,item.id])
   return status()
  }
  if(op==='startup'||op==='check'){
   const time=now()
   if(op==='startup'&&(!enabled||pending||checked>0&&time>=checked&&time-checked<day))return null
   if(!pending){
    // Remember failed attempts too, so offline launches don't repeatedly request GitHub.
    save(enabled,time)
    pending=check().finally(()=>{pending=null})
   }
   return pending
  }
  if(available&&value===available.tag){
   if(op==='notes')return open(releases+'tag/'+available.tag)
   if(op==='download')return open(releases+'download/'+available.tag+'/'+available.file)
  }
  throw Error('Invalid update action')
 }
}
module.exports={createUpdates,latestRelease,releaseTag}
