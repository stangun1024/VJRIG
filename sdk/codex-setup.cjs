// Runs from sdk/ in the extracted Windows package. Never edit user-wide settings.
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const file=path.join(root,'.codex','config.toml')
const server=path.join(__dirname,'vj-mcp.mjs')
const config=`[mcp_servers.vjsystem]
command = ${JSON.stringify(process.execPath)}
args = [${JSON.stringify(server)}]

[mcp_servers.vjsystem.env]
ELECTRON_RUN_AS_NODE = "1"
`
try{
 fs.accessSync(server)
 fs.mkdirSync(path.dirname(file),{recursive:true})
 fs.writeFileSync(file,config,{flag:'wx'})
 console.log('Created',file)
 console.log('Open this folder in Codex:',root)
}catch(error){
 if(error.code==='EEXIST'&&fs.readFileSync(file,'utf8')===config){
  console.log('Already configured:',file)
 }else{
  console.error('Could not create',file,error.message)
  console.error('See sdk/CODEX.md for manual setup.\n'+config)
  process.exitCode=1
 }
}
