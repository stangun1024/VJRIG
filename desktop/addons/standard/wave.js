export function create(sdk,shell){
function waveform(x){
 const bars=x.wave.map((v,i)=>{const h=Math.max(.4,Math.sqrt(v/100)*20);return 'M'+i+' '+(20-h)+'v'+(2*h)}).join('');
 return '<svg class="wave" viewBox="0 0 495 40" preserveAspectRatio="none" aria-hidden="true"><path d="'+bars+'" stroke="currentColor" stroke-width="0.95"/></svg>'
}
 return {waveform}
}
