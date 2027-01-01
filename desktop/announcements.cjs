const semver=require('semver')
const {collect}=require('./packages/archive.cjs')
const feedURL='https://raw.githubusercontent.com/stangun1024/VJRIG/main/announcements.json'
const maxSize=64*1024

function text(value,max){
 if(typeof value!=='string'||!value.trim()||value.length>max||/[\x00-\x09\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value))throw Error('Invalid announcement text')
 return value.trim()
}
function link(value){
 const url=new URL(text(value,1024))
 if(url.protocol!=='https:'||url.username||url.password||url.port)throw Error('Invalid link')
 const routes={
  'discord.gg':/^\/[\w-]+\/?$/,
  'discord.com':/^\/invite\/[\w-]+\/?$/,
  'github.com':/^\/stangun1024\/VJRIG(?:\/|$)/i,
  'youtube.com':/^\/(?:watch|shorts\/|live\/|@|playlist)/,
  'www.youtube.com':/^\/(?:watch|shorts\/|live\/|@|playlist)/,
  'youtu.be':/^\/[\w-]+\/?$/,
  'forms.gle':/^\/[\w-]+\/?$/,
  'docs.google.com':/^\/forms\//
 }
 if(!Object.hasOwn(routes,url.hostname)||!routes[url.hostname].test(url.pathname))throw Error('Unsupported announcement link')
 return url.href
}
function parseFeed(bytes){
 if(bytes.length>maxSize)throw Error('Announcement feed too large')
 const data=JSON.parse(bytes.toString('utf8'))
 if(data?.version!==1||!Array.isArray(data.items)||data.items.length>20)throw Error('Invalid announcement feed')
 const ids=new Set()
 return data.items.map(item=>{
  const {id,when='always',tag}=item
  if(typeof id!=='string'||!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id)||ids.has(id))throw Error('Invalid or duplicate announcement ID')
  ids.add(id)
  if(!['always','update','installed'].includes(when))throw Error('Invalid announcement timing')
  if(when==='always'?tag!==undefined:typeof tag!=='string'||!tag.startsWith('v')||!semver.valid(tag))throw Error('Invalid announcement tag')
  const result={id,when,tag,title:text(item.title,64),body:text(item.body,240)}
  if(item.url!==undefined||item.button!==undefined){
   result.url=link(item.url)
   result.button=text(item.button,24)
  }
  return result
 })
}
async function fetchAnnouncements(request){
 const response=await request(feedURL,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(7000)})
 if(response.status===404)return []
 if(!response.ok)throw Error('Announcement check failed')
 return parseFeed(await collect(response.body,maxSize))
}
module.exports={fetchAnnouncements,parseFeed,feedURL}
