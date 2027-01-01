// Shared by the main-process archive reader and the bundled catalog.
// No code or import paths are evaluated while reading metadata.
const flags={
 optional:null,managed:['dock'],clips:['dock'],liveInput:['video'],
 preview:['video','overlay','layer'],mixThrough:['video'],channelMixer:['mixer']
}
export function capabilities(s){
 const extra={}
 function reject(key){throw Error('アドオンの機能指定が不正です　'+s.id+' / '+key)}
 for(const [key,kinds] of Object.entries(flags)){
  if(!Object.hasOwn(s,key))continue
  if(typeof s[key]!=='boolean'||kinds&&!kinds.includes(s.kind))reject(key)
  extra[key]=s[key]
 }
 if(s.channelMixer&&(!s.input?.length||s.input.length!==2&&!s.providers?.includes('channelModel')))reject('channelMixer')
 if(s.mixThrough&&!s.input?.includes('in'))reject('mixThrough')
 if(s.layerInput!==undefined){
  if(s.kind!=='layer'||!['deck','video'].includes(s.layerInput)||!s.input.includes(s.layerInput))reject('layerInput')
  extra.layerInput=s.layerInput
 }
 if(s.minInputs!==undefined){
  if(s.kind!=='mixer'||!Number.isInteger(s.minInputs)||s.minInputs<1||s.minInputs>s.input.length)reject('minInputs')
  extra.minInputs=s.minInputs
 }
 if(s.workspace!==undefined){
  if(s.kind!=='ui'||!['overview','standard','clips'].includes(s.workspace))reject('workspace')
  extra.workspace=s.workspace
 }
 if(s.service!==undefined){
  if(s.kind!=='dock'||!Array.isArray(s.providers)||!s.providers.includes('serviceFactory')||
    typeof s.service!=='string'||!/^[a-z][a-z0-9.-]*$/.test(s.service)||
    s.service!==(s.id.startsWith('dock.')?s.id.slice(5):s.id))reject('service')
  extra.service=s.service
 }
 if(s.providers!==undefined){
  const names=s.kind==='dock'?['grid','serviceFactory']:s.kind==='ui'?['templates','sessionPresenter']:s.kind==='mixer'&&s.channelMixer?['channelModel']:[]
  if(!Array.isArray(s.providers)||s.providers.includes('serviceFactory')&&!s.service||!s.providers.length||s.providers.some(k=>!names.includes(k))||
    new Set(s.providers).size!==s.providers.length)reject('providers')
  extra.providers=s.providers
 }
 return extra
}
