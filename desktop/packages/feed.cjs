const {identity}=require('./manifest.cjs')
const {hash,collect,maxBytes}=require('./archive.cjs')
function httpsURL(value,base){
 if(typeof value!=='string'||!value.trim())throw Error('カタログのURLを入力してください')
 const url=new URL(value,base)
 if(url.protocol!=='https:'||url.username||url.password||url.hash)throw Error('認証情報を含まないHTTPSのURLが必要です')
 return url.href
}
async function download(url,limit,request=fetch){
 const res=await request(httpsURL(url),{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)})
 if(!res.ok||!res.body)throw Error('取得に失敗しました　HTTP '+res.status)
 if(Number(res.headers.get('content-length'))>limit)throw Error('ファイルが大きすぎます')
 return collect(res.body,limit)
}
async function feed(url,request){
 const json=JSON.parse((await download(url,512*1024,request)).toString('utf8'))
 if(json.version!==1||!Array.isArray(json.packages)||json.packages.length>300)throw Error('未対応のカタログ形式です')
 const ids=new Set()
 return json.packages.map(p=>{
  const meta=identity(p)
  if(ids.has(p.id)||typeof p.sha256!=='string'||!/^[a-f0-9]{64}$/.test(p.sha256))throw Error('IDの重複またはSHA-256の不備　'+p.id)
  ids.add(p.id)
  return {...meta,url:httpsURL(p.url,url),sha256:p.sha256}
 })
}
async function getZip(item,request){
 const bytes=await download(item.url,maxBytes,request)
 if(hash(bytes)!==item.sha256)throw Error('カタログのSHA-256と一致しません')
 return bytes
}
module.exports={feed,getZip}
