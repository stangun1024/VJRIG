const fs=require('node:fs/promises'),path=require('node:path')
const assert=require('node:assert/strict')
const {standardPackage}=require('../../release/standard.cjs')
const {pack}=require('../../desktop/packages/archive.cjs')
const {createStore}=require('../../desktop/packages/store.cjs')

async function open(dir){
 const {catalog}=await import('../../desktop/addons/catalog.mjs?standard')
 const {checkCatalog}=await import('../../desktop/base/graph.mjs')
 return createStore(dir,catalog,checkCatalog)
}
async function bundle(dir,root){
 const files=root?await require('../../desktop/packages/archive.cjs').folder(path.join(root,'Samples','standard')):await standardPackage()
 const file=path.join(dir,'standard.zip')
 await fs.writeFile(file,await pack(files))
 return file
}
async function install(dir,root){
 const store=await open(dir)
 const candidate=await store.candidate('zip',await bundle(dir,root))
 await store.install(candidate,p=>{assert.equal(p.replaces.length,58);return true})
 assert.equal(store.catalog().length,0)
 assert.equal((await open(dir)).catalog().length,58)
}
module.exports={open,bundle,install}
