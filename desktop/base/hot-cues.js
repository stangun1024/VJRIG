function hotCue(d,slot){
 
 const a=deck[d],x=file(a.id);if(!x.id)return notice('素材をロードしてください');
 if(slot==null)slot=Array.from({length:8},(_,i)=>i+1).find(n=>!x.cues.some(c=>c.slot===n));
 if(!slot||x.cues.some(c=>c.slot===slot))return notice('8枠とも登録済みです。素材管理でキューを編集できます');
 const pos=Math.max(0,Math.min(Math.round(x.len*1e6)-1,Math.round(a.pos*1e6)))/1e6;
 const c={id:uid++,name:'Hot Cue '+slot,pos,slot,approved:true,auto:false,offset:0,color:tagColors[(slot-1)%tagColors.length]};
 x.cues.push(c);
 if(!save([x.id]))return;
 for(const side of D)if(deck[side].id===x.id)drawDeck(side);
 if(selected===x.id){cue=c.id;inspector(false)}
 if($('#search')?.value)results();
 notice(d.toUpperCase()+'　HOT CUE '+slot+'　'+time(pos,true)+' を登録');
}
function clearPad(d,slot){
 if(page!=='live'||$('#modal').open||!D.includes(d))return;
 const x=file(deck[d].id),c=x.cues.find(item=>item.slot===slot);
 if(c)removeCue(x,c,d);
}
