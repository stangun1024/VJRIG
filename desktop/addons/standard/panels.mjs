const files={library:['folders','library-manager','library-tags','library'],deck:['deck'],monitor:['monitor'],pads:['pads'],wave:['wave'],midi:['midi']}
export async function activate(sdk,spec){
 const shell=Object.create(sdk.shell)
 for(const file of files[spec.id]){
  const {create}=await import('./'+file+'.js')
  Object.defineProperties(shell,Object.getOwnPropertyDescriptors(create(sdk,shell)))
 }
 return shell
}
