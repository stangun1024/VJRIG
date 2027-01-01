// The meter and FFT describe exactly the same non-overlapping PCM block.
export const fftSize=1024
const N=fftSize
const windowGain=new Float32Array(N),reverse=new Uint16Array(N)
const cos=new Float32Array(N/2),sin=new Float32Array(N/2)
for(let i=0;i<N;i++){
 const angle=2*Math.PI*i/N
 windowGain[i]=(1-Math.cos(angle))/2
 reverse[i]=(reverse[i>>1]>>1)|((i&1)*N/2)
 if(i<N/2){cos[i]=Math.cos(angle);sin[i]=-Math.sin(angle)}
}

export function createAnalyzer(source,sampleRate){
 const real=new Float32Array(N),imag=new Float32Array(N)
 const decay=Math.exp(-N/(sampleRate*0.1))
 let volume=0
 return ({sampleIndex,waveform})=>{
  let peak=0,power=0
  imag.fill(0)
  for(let i=0;i<N;i++){
   const x=waveform[i]
   peak=Math.max(peak,Math.abs(x))
   power+=x*x
   real[reverse[i]]=x*windowGain[i]
  }
  // Radix-2 FFT with a periodic Hann window. Scale bins to linear amplitude.
  for(let span=2;span<=N;span*=2){
   const half=span/2,step=N/span
   for(let start=0;start<N;start+=span){
    for(let a=start,k=0;a<start+half;a++,k+=step){
     const b=a+half
     const re=real[b]*cos[k]-imag[b]*sin[k],im=real[b]*sin[k]+imag[b]*cos[k]
     real[b]=real[a]-re;imag[b]=imag[a]-im
     real[a]+=re;imag[a]+=im
    }
   }
  }
  const spectrum=new Float32Array(N/2)
  for(let i=0;i<N/2;i++)spectrum[i]=Math.hypot(real[i],imag[i])*(i?4:2)/N
  const rms=Math.min(1,Math.sqrt(power/N))
  volume=volume*decay+rms*(1-decay)
  return {source,sampleRate,fftSize,sampleIndex,timestamp:sampleIndex/sampleRate,
   volume,peak:Math.min(1,peak),rms,spectrum,waveform}
 }
}
