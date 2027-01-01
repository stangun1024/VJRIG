import {usesLocalInputs} from './compatibility.mjs'
import {indices,freshRow,level,modes,mixedRows} from './channel-state.mjs'
import {createLive} from './live.mjs'
import {sameData} from '../base/state-changes.mjs'

import {transitionValue} from '../base/graph.mjs'

// Legacy entry points share this compositor. Managed workspaces route by deck ID.
export function activate({source,loadStill,transport,paint},pair=false){
 const live=createLive(loadStill)
 let rowIndex=new Map(),channels=null,fade=null,inheritedMix=0,master=1,rows=[],cross=null
 const buffers=new WeakMap()
 const alpha=i=>live.flashing(i)?rows[i].flashAlpha:rows[i].alpha
 function set({rows:settings,master:percent,cross:position=null}){
  if(position!==null&&(!Number.isFinite(position)||position<0||position>100))throw Error('グループフェーダーの位置が不正です')
  if(!settings.length||channels&&settings.length!==channels.length||!Number.isFinite(percent)||percent<0||percent>100)throw Error('マスター設定が不正です')
  const next=settings.map((row,i)=>{
   if(!Object.hasOwn(modes,row.blend)||!Number.isFinite(row.opacity)||row.opacity<0||row.opacity>100)
    throw Error('レイヤー設定が不正です')
   const filter=[]
   if(row.brightness!==100)filter.push('brightness('+row.brightness+'%)')
   if(row.saturation!==100)filter.push('saturate('+row.saturation+'%)')
   if(row.hue)filter.push('hue-rotate('+row.hue+'deg)')
   const flashAlpha=row.mute||(!row.solo&&settings.some(x=>x.solo))?0:1
   const volume=row.volume??100
   if(!Number.isFinite(volume)||volume<0||volume>100)throw Error('デッキ音量が不正です')
   return {...row,alpha:level(settings,i),volume,flashAlpha,filter:filter.join(' ')}
  })
  rows=next;master=percent/100;cross=position
 }
 set({rows:indices.map(freshRow),master:100})
 const bus=i=>channels?.[i].bus??(i<3?'A':'B')
 const belongs=(i,side)=>bus(i)!=='off'&&(!side||bus(i)==='common'||bus(i)===side)
 const position=inputs=>channels||inputs.length>3?cross:null
 function weight(i,inputs){
  const p=position(inputs)
  if(bus(i)==='off')return 0
  if(p===null||bus(i)==='common')return 1
  return (bus(i)==='A'?100-p:p)/100
 }
 function move(value){
  inheritedMix=Math.max(0,Math.min(100,value))
  if(channels&&cross!=null)cross=inheritedMix
 }
 function stack(ctx,inputs,side,read){
   const {width:w,height:h}=ctx.canvas
   ctx.fillStyle='#000';ctx.fillRect(0,0,w,h)
   if(!master)return
   for(let i=0;i<inputs.length;i++){
    if(!belongs(i,side))continue
    const r=rows[i],el=read(inputs[i])
    if(!alpha(i)||!el||el.readyState<2)continue
    const sw=el.videoWidth||el.naturalWidth||el.width,sh=el.videoHeight||el.naturalHeight||el.height
    if(!sw||!sh)continue
    const fit=Math.min(w/sw,h/sh)*r.zoom/100
    ctx.save()
    try{
     ctx.globalCompositeOperation=r.blend
     ctx.globalAlpha=alpha(i)
     if(r.filter)ctx.filter=r.filter
     ctx.translate(w/2,h/2)
     if(r.mirror)ctx.scale(-1,1)
     ctx.drawImage(el,-sw*fit/2,-sh*fit/2,sw*fit,sh*fit)
    }finally{ctx.restore()}
   }
 }
 return {
  configure(graph,reset){
   const next=graph.channels
   const index=new Map(next?.map((c,i)=>[c.deck,i]))
   if(!next){
    rowIndex=index;channels=null;fade=null
    return
   }
   const data=graph.matrixSix
   const previous=channels
   channels=next
   try{
    set({rows:mixedRows({...data,channels},channels.length,usesLocalInputs(graph.video)),master:data.master,
     cross:data.ab?(reset||!previous||cross===null?data.cross:inheritedMix):null})
   }catch(e){channels=previous;throw e}
   rowIndex=index
   if(reset||!previous||!sameData(previous,next)||!data.ab)fade=null
   if(cross!==null)move(cross)
  },
  'matrix.set'(value){
   set(value)
   if(channels&&cross!==null&&value.move){fade=null;move(cross)}
   else if(channels&&cross!==null)cross=inheritedMix
  },
  'matrix.logo':live.logo,'matrix.hold':live.hold,
  live,
  onAir(d,inputs){
   if(pair&&!channels)return this.gain(d,inputs)>0
   const i=inputs.indexOf(d)
   return i>=0&&master>0&&alpha(i)>0&&weight(i,inputs)>0
  },
  get value(){return inheritedMix},
  get master(){return master},
  row(deck){
   const i=rowIndex.get(deck)??-1
   if(i<0||!rows[i])return
   return live.flashing(i)?{...rows[i],alpha:alpha(i),flash:true}:rows[i]
  },
  mix(v){fade=null;move(v)},
  transition(duration,inputs){
   if(!channels&&!pair||channels&&cross===null)throw Error('デッキ管理で A/B 合成を有効にしてください')
   const to=inheritedMix<50?100:0
   const targets=inputs.filter((d,i)=>(channels?bus(i)===(to?'B':'A'):i===Number(!!to))&&transport.loaded(d))
   if(!targets.length)throw Error('切替先に素材をロードしてください')
   for(const d of targets)transport.start(d)
   if(!duration)return this.mix(to)
   fade={from:inheritedMix,to,at:performance.now(),duration}
  },
  advance(now){
   live.advance()
   if(!fade)return
   move(transitionValue(fade.from,fade.to,now-fade.at,fade.duration))
   if(inheritedMix===fade.to)fade=null
  },
  gain(d,inputs){
   if(pair&&!channels)return d===inputs[0]?1-inheritedMix/100:d===inputs[1]?inheritedMix/100:0
   const i=inputs.indexOf(d)
   if(i<0||!rows[i].alpha||!master||!weight(i,inputs))return 0
   const share=side=>{
    if(!belongs(i,side))return 0
    let total=0
    for(let k=0;k<inputs.length;k++)if(belongs(k,side)&&source(inputs[k]))total+=rows[k].alpha
    return rows[i].alpha*master*(rows[i].volume/100)/Math.max(1,total)
   }
   const p=position(inputs)
   return p===null?share(null):share('A')*(1-p/100)+share('B')*(p/100)
  },
  draw(ctx,inputs,read=source){
   if(pair&&!channels){
    if(inheritedMix<100)paint(ctx,inputs[0],1,read)
    if(inheritedMix>0)paint(ctx,inputs[1],inheritedMix/100,read)
    return
   }
   const {width:w,height:h}=ctx.canvas,p=position(inputs)
   // Common rows participate in both scenes, in order, including backgrounds.
   stack(ctx,inputs,p===null?null:p===100?'B':'A',read)
   if(master&&p>0&&p<100){
    let buffer=buffers.get(ctx)
    if(!buffer||buffer.canvas.width!==w||buffer.canvas.height!==h){
     const canvas=document.createElement('canvas')
     canvas.width=w;canvas.height=h
     buffer=canvas.getContext('2d',{alpha:false})
     buffers.set(ctx,buffer)
    }
    stack(buffer,inputs,'B',read)
    ctx.globalAlpha=p/100;ctx.drawImage(buffer.canvas,0,0);ctx.globalAlpha=1
   }
   if(master<1){
    ctx.globalAlpha=1-master;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1
   }
  }
 }
}
