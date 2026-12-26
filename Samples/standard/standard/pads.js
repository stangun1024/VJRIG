export function create(sdk,shell){
function pads(d,x){
 const cs=x.cues.filter(c=>c.approved);
 return Array.from({length:+sdk.settings('standard').pads},(_,i)=>{
  const number=i+1,c=cs.find(c=>c.slot===number);
  if(!c)return '<button class="pad addCue" data-act="padAdd" data-v="'+d+'" data-slot="'+number+'" title="現在位置を HOT CUE '+number+' に記録" aria-label="HOT CUE '+number+' を追加"><b>'+number+'</b>'+shell.icon('Plus')+'</button>';
  const label=shell.esc(c.name)+'　'+shell.time(c.pos,true);
  return '<button class="pad '+(shell.padMode()?'hasImage':'')+'" data-act="jump" data-v="'+d+':'+c.id+'" data-slot="'+number+'" style="--c:'+c.color+'" title="'+label+'　／　Shift＋クリックで削除" aria-label="HOT CUE '+number+' '+label+'">'+
   (shell.padMode()?shell.still(shell.thumbnail(x,c)):'<span>'+shell.esc(c.name)+'</span>')+'<b>'+number+'</b></button>';
 }).join('');
}
 return {pads}
}
