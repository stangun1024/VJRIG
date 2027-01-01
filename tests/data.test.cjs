const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createData}=require('../desktop/base/data.mjs')
test('media and assistant share search terms while keeping paths, scenes and candidates separate',()=>{
 const {entries}=require('../desktop/base/media-entries.mjs')
 const {libraryView}=require('../desktop/base/assistant-edits.mjs')
 const asset={id:1,name:'ＡＢＣ',tags:['Live'],file:'secret.mp4',scenes:[{name:'登場'}],
  cues:[{id:2,name:'サビ',approved:true},{id:3,name:'候補',approved:false}]}
 const files=new Map([[1,asset]])
 const query=' abc　 LIVE   サビ '
 assert.deepEqual(entries(files,[],{search:query,cues:true}),[{assetId:1,cueId:2}])
 assert.deepEqual(entries(files,[],{search:'secret 登場',details:true}),[1])
 assert.deepEqual(entries(files,[],{search:'候補',details:true,cues:true}),[])
 assert.equal(libraryView([asset],{query}).total,1)
 for(const text of ['secret','登場','候補'])assert.equal(libraryView([asset],{query:text}).total,0)
 assert.equal(libraryView([asset],{query:'　 '}).total,1)
})
test('DATA query normalizes names, tags and approved cues and never exposes mutable database objects',()=>{
 const a={id:3,name:'ABC live',tags:['曲名'],len:4.5,cues:[{approved:true,name:'サビ',pos:1.2,id:1},{approved:false,name:'候補',pos:2}]}
 const files=[a,{...a,id:1,name:'ABC'},{...a,id:2,archived:true},{...a,id:4,offline:true}]
 const api=createData(()=>files)
 assert.deepEqual(api.search({query:'ａｂｃ',online:true}).map(x=>x.assetId),[1,3])
 assert.equal(api.search({query:'候補'}).length,0)
 assert.equal(api.search({query:'曲名 サビ',limit:1})[0].cues[0].startUs,1200000)
 assert.throws(()=>api.get(3).tags.push('bad'))
 assert.equal(api.get(2),null)
 a.tags[0]='次の曲';a.revision=2
 assert.equal(api.search({query:'次の曲',limit:1})[0].reason,'タグ')
 assert.equal(api.search({query:'abc サビ',limit:1})[0].reason,'素材名・キュー')
 a.archived=true;assert.equal(api.get(3),null)
})
