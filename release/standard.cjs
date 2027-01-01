// Produce a portable source package exclusively from the distribution allowlist.
// Do not copy local registrations, the app shell, or the catalog loader.
const fs=require('node:fs'),path=require('node:path')
const {parse}=require('../desktop/packages/manifest.cjs')
const root=path.join(__dirname,'..')
async function standardPackage(){
 const {catalog}=await import('../desktop/addons/catalog.mjs?standard')
 const {checkCatalog}=await import('../desktop/base/graph.mjs')
 const tools=await import('../desktop/addons/sdk.mjs')
 const files=new Map()
 const meta={api:1,id:'vj.standard',title:'VJRIG · Standard',version:require('../package.json').version,
  addons:catalog.map(spec=>({...spec,replaces:true}))}
 if(meta.addons.length!==58)throw Error('標準定義が揃っていません')
 files.set('addon.json',Buffer.from(JSON.stringify(meta,null,2)+'\n'))
 files.set('sdk.mjs',Buffer.from('// VJRIG public renderer helpers (API 1)\nexport const {\n '+Object.keys(tools).join(',\n ')+'\n}=globalThis.vjTools\n'))
 const exclude=new Set(['local.mjs','catalog.mjs','sdk.mjs','matrix-six/manifest.mjs',
  'standard/common.js','standard/workspace.js','standard/controller.js','standard/performance.js',
  'standard/modules.css','standard/context-actions.mjs'])
 for(const file of fs.readFileSync(path.join(__dirname,'desktop-files.txt'),'utf8').trim().split(/\r?\n/)){
  const name=file.slice('desktop/addons/'.length)
  if(!file.startsWith('desktop/addons/')||exclude.has(name))continue
  const bytes=fs.readFileSync(path.join(root,file))
  if(/\bhost\.|\/base\/|\bwindow\.vj\b/.test(bytes.toString()))throw Error('非公開の参照　'+name)
  files.set(name,bytes)
 }
 parse(files,catalog,checkCatalog)
 return files
}
module.exports={standardPackage}
