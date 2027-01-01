// The engine uses MediaDeviceInfo and the monitor uses its serializable snapshot.
export class AudioOutputs {
 devices=[]
 get outputs(){
  return this.devices.filter(d=>d.deviceId&&!['default','communications'].includes(d.deviceId))
 }
 device(id){
  return this.devices.find(d=>d.deviceId===(id||'default'))
 }
 conflict(phones,program,audio){
  if(!audio||!phones)return false
  const p=this.device(phones),m=this.device(program)
  return phones===program||!!(p?.groupId&&p.groupId===m?.groupId)
 }
 canMonitor({phonesDevice,programDevice,audio}){
  return !!phonesDevice&&!!this.device(phonesDevice)&&!this.conflict(phonesDevice,programDevice,audio)
 }
}
