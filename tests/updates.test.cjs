const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {createUpdates,latestRelease,releaseTag}=require('../desktop/updates.cjs')
const {feedURL,parseFeed}=require('../desktop/announcements.cjs')
const emptyFeed=()=>Response.json({version:1,items:[]})
const pkg={version:'0.1.0',vjPreview:5},current=releaseTag(pkg)
const zip='VJRIG-v0.1.0-win-x64.zip'
const release=(tag_name,extra={})=>({tag_name,prerelease:true,assets:[{name:zip,state:'uploaded',size:128}],...extra})
const next=release('v0.1.0-preview.10')
function temp(){
 fs.mkdirSync('.runs',{recursive:true})
 return fs.mkdtempSync(path.resolve('.runs','updates-'))
}

test('Preview releases use numeric order, exclude the old bare prerelease, and allow stable upgrades',()=>{
 const items=[release('v0.1.0'),release(current),release('v0.1.0-preview.8',{draft:true}),
  release('v0.1.0-preview.6',{assets:[]}),release('v0.1.0-preview.7',{assets:[{name:zip,state:'new',size:0}]}),
  release('v0.1.0-preview.99/../../bad'),release('v0.1.0-rc.1')]
 assert.equal(latestRelease(items,current),null)
 assert.equal(latestRelease(items,'v0.1.0-preview.3').tag,current)
 items.push(next,release('v0.1.0-preview.9'))
 assert.deepEqual(latestRelease(items,current),{tag:next.tag_name,file:zip})
 items.push(release('v0.1.0',{prerelease:false}))
 assert.equal(latestRelease(items,current).tag,'v0.1.0')
 items.push(release('v0.2.0-preview.1',{assets:[{name:'VJRIG-v0.2.0-win-x64.zip',state:'uploaded',size:1}]}))
 assert.equal(latestRelease(items,'v0.1.0'),null)
 assert.equal(latestRelease(items,current).tag,'v0.2.0-preview.1')
 assert.throws(()=>latestRelease([],current))
})

test('Preview 4 remains discoverable before the first VJRIG release. New tags require the new ZIP name',()=>{
 const old=release('v0.1.0-preview.4',{assets:[{name:'VJSystem-v0.1.0-win-x64.zip',state:'uploaded',size:1}]})
 assert.equal(latestRelease([old],current),null)
 assert.equal(latestRelease([old,release(current)],old.tag_name).file,zip)
 assert.equal(latestRelease([old,{...old,tag_name:next.tag_name}],current),null)
})

test('Startup respects saved opt-out, 24-hour limit and offline attempts. Manual checks still work',async()=>{
 const dir=temp()
 let clock=1000,count=0
 const request=async url=>{
  if(url===feedURL)return emptyFeed()
  if(++count===1)throw Error('offline')
  return Response.json([next])
 }
 const launch=()=>createUpdates(dir,null,{pkg,request,now:()=>clock})
 assert.equal((await launch()('startup')).releaseError,true)
 assert.equal(await launch()('startup'),null)
 clock+=86400000
 assert.equal((await launch()('startup')).latest,next.tag_name)
 clock+=86399999
 assert.equal(await launch()('startup'),null)
 await launch()('enable',false)
 clock+=86400000
 assert.equal(await launch()('startup'),null)
 assert.deepEqual(await launch()('check'),{enabled:false,current,latest:next.tag_name,announcements:[],releaseError:false,newsError:false})
 assert.equal(count,3)
 await launch()('enable',true)
 assert.equal((await launch()('status')).enabled,true)
})

test('Checks share one request, re-read preferences, and only open the verified GitHub tag and ZIP',async()=>{
 const opened=[],response=Promise.withResolvers()
 let calls=0
 const updates=createUpdates(temp(),url=>opened.push(url),{pkg,request:(url,options)=>{
  if(url===feedURL)return emptyFeed()
  assert.equal(url,'https://api.github.com/repos/stangun1024/VJRIG/releases?per_page=30')
  assert.equal(options.redirect,'error')
  calls++;return response.promise
 }})
 await assert.rejects(updates('download',next.tag_name))
 const auto=updates('startup'),manual=updates('check')
 await updates('enable',false)
 response.resolve(Response.json([{...next,html_url:'https://invalid.example'}]))
 assert.equal((await auto).enabled,false)
 assert.equal((await manual).latest,next.tag_name)
 assert.equal(calls,1)
 await assert.rejects(updates('notes','https://invalid.example'))
 await updates('notes',next.tag_name)
 await updates('download',next.tag_name)
 const home='https://github.com/stangun1024/VJRIG/releases/'
 assert.deepEqual(opened,[home+'tag/'+next.tag_name,home+'download/'+next.tag_name+'/'+zip])
})

const news={id:'community',title:'Discord サーバー',body:'質問や作例の共有はこちら',button:'参加する',url:'https://discord.gg/example'}
test('Announcements are independent of release availability and dismissal persists by ID',async()=>{
 const dir=temp(),opened=[]
 let items=[news],fail=false
 const launch=()=>createUpdates(dir,url=>opened.push(url),{pkg,request:async(url,options)=>{
  if(url===feedURL){
   assert.equal(options.redirect,'error')
   assert.equal(options.credentials,'omit')
   return Response.json({version:1,items})
  }
  if(fail)throw Error('release API unavailable')
  return Response.json([release(current)])
 }})
 const app=launch(),info=await app('startup')
 assert.equal(info.latest,null)
 assert.equal(info.announcements[0].host,'discord.gg')
 assert.equal(info.announcements[0].url,undefined)
 await assert.rejects(app('announcement','https://discord.gg/example'))
 await app('announcement',news.id)
 assert.deepEqual(opened,[news.url])
 await app('hide',news.id)
 await assert.rejects(app('announcement',news.id))
 assert.deepEqual((await launch()('check')).announcements,[])
 items=[{...news,id:'new'}]
 fail=true
 const independent=await launch()('check')
 assert.equal(independent.releaseError,true)
 assert.equal(independent.announcements[0].id,'new')
})

test('Targeted notices follow the available tag or first successful check after upgrading',async()=>{
 const dir=temp()
 const items=[{...news,id:'before',when:'update',tag:next.tag_name},
  {...news,id:'after',when:'installed',tag:current},{...news,id:'other',when:'installed',tag:next.tag_name}]
 let offline=false
 const launch=version=>createUpdates(dir,null,{pkg:version??pkg,request:async url=>{
  if(url!==feedURL)return Response.json([next])
  if(offline)throw Error('unavailable')
  return Response.json({version:1,items})
 }})
 const ids=result=>result.announcements.map(x=>x.id)
 assert.deepEqual(ids(await launch({...pkg,vjPreview:4})('startup')),['before'])
 offline=true
 const fallback=await launch()('startup')
 assert.equal(fallback.newsError,true)
 assert.equal(fallback.latest,next.tag_name)
 offline=false
 assert.deepEqual(ids(await launch()('check')),['after','before'])
 assert.deepEqual(ids(await launch()('check')),['before'])
})

test('Invalid links, oversized or malformed feeds do not provide browser actions',async()=>{
 const parse=items=>parseFeed(Buffer.from(JSON.stringify({version:1,items})))
 assert.doesNotThrow(()=>parseFeed(fs.readFileSync('announcements.json')))
 for(const url of ['javascript:alert(1)','file:///a','https://discord.gg.evil.example/a','https://evil@discord.gg/a','https://discord.com/login','http://discord.gg/a','https://discord.gg:9000/a']){
  assert.throws(()=>parse([{...news,url}]))
 }
 assert.throws(()=>parse([news,news]))
 assert.throws(()=>parse([{...news,body:'x'.repeat(241)}]))
 assert.throws(()=>parse([{...news,when:'update'}]))
 assert.throws(()=>parseFeed(Buffer.alloc(65537)))
 const app=createUpdates(temp(),null,{pkg,request:async url=>url===feedURL?Response.json({version:1,items:[{...news,url:'file:///x'}]}):Response.json([next])})
 const result=await app('check')
 assert.equal(result.latest,next.tag_name)
 assert.equal(result.newsError,true)
 await assert.rejects(app('announcement',news.id))
})

test('Automatic notice is suppressed during playback, output and recording',async()=>{
 const {performing}=await import('../desktop/base/updates.mjs')
 const idle={deck:{a:{playing:false,onAir:false}},active:[],projecting:false}
 assert.equal(performing(idle),false)
 for(const patch of [{projecting:true},{deck:{b:{playing:true}}},{deck:{c:{onAir:true}}},{active:['recorder']},{active:['ndiout']},{active:['spout']}]){
  assert.equal(performing({...idle,...patch}),true)
 }
})
