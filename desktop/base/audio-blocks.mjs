// Capture on the audio clock. The output stays silent, including for live inputs.
class AudioBlocks extends AudioWorkletProcessor{
 constructor({processorOptions:{size}}){
  super()
  this.block=new Float32Array(size)
  this.used=0
  this.running=true
  this.port.onmessage=()=>{this.running=false}
 }
 process([input],outputs){
  if(!this.running)return false
  const samples=input[0],length=outputs[0][0].length
  let offset=0
  while(offset<length){
   const n=Math.min(length-offset,this.block.length-this.used)
   if(samples)this.block.set(samples.subarray(offset,offset+n),this.used)
   // Unconnected inputs contribute silence in the fresh zero-filled block.
   this.used+=n
   offset+=n
   if(this.used===this.block.length){
    const waveform=this.block
    this.block=new Float32Array(this.used)
    this.port.postMessage({sampleIndex:currentFrame+offset-this.used,waveform},[waveform.buffer])
    this.used=0
   }
  }
  return true
 }
}
registerProcessor('vj-audio-blocks',AudioBlocks)
