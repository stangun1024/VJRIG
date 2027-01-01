// MessagePort is ordered. A null frame refers to the last identical image for
// that source on this connection. Both ends see the same access order.
const limit=8*1024*1024
// Node previews run less often than PROGRAM. Keep infrequent sources until
// displaced by more recent frames, including when a panel is temporarily hidden.
function frameCache(budget){
 const images=new Map()
 let bytes=0
 function take(id){
  const old=images.get(id)
  if(old){
   bytes-=old.data.byteLength
   images.delete(id)
  }
  return old
 }
 function keep(id,image){
  if(image.data.byteLength>budget)return
  while(bytes+image.data.byteLength>budget)take(images.keys().next().value)
  images.set(id,image)
  bytes+=image.data.byteLength
 }
 return {take,keep}
}
function samePixels(a,b){
 if(a.length!==b.length)return false
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false
 return true
}

export function previewEncoder(budget=limit){
 const cache=frameCache(budget)
 return function encode(ids,read){
  const frames=[],buffers=[]
  let bytes=0,reused=0
  for(const id of ids){
   const image=read(id)
   if(!image)continue
   const {width,height,data}=image
   const old=cache.take(id)
   if(data.byteLength<=budget){
    const pixels=new Uint32Array(data.buffer,data.byteOffset,data.byteLength/4)
    if(old?.width===width&&old.height===height){
     cache.keep(id,old)
     if(samePixels(old.data,pixels)){
      frames.push([id,null]);reused++;continue
     }
     old.data.set(pixels)
    }else cache.keep(id,{width,height,data:pixels.slice()})
   }
   frames.push([id,image])
   buffers.push(data.buffer)
   bytes+=data.byteLength
  }
  return {frames,buffers,bytes,reused}
 }
}

export function previewDecoder(budget=limit){
 const cache=frameCache(budget)
 return function decode(frames){
  for(const pair of frames){
   const id=pair[0],old=cache.take(id),image=pair[1]??old
   if(!image)throw Error('プレビューの直前の画像がありません')
   pair[1]=image
   cache.keep(id,image)
  }
  return frames
 }
}
