const test=require('node:test'),assert=require('node:assert/strict')
test('camera overlay, route, stop while permission is pending and device loss',async t=>{
 const {activate}=await import('../desktop/addons/io/input.mjs')
 let allow,stopped=0,draws=0,notice
 const track={stop:()=>stopped++},stream={getTracks:()=>[track],getVideoTracks:()=>[track]}
 global.document={createElement:()=>({play:async()=>{},readyState:3,videoWidth:32,videoHeight:18})}
 navigator.mediaDevices={getUserMedia:opts=>{assert.equal(opts.audio,false);return new Promise(r=>allow=r)}}
 t.after(()=>{delete global.document;delete navigator.mediaDevices})
 const a=activate({key:'camera',notice:x=>notice=x}),target={canvas:{width:64,height:36},drawImage(){draws++}}
 const first=a.camera({action:'start'})
 a.dispose();allow(stream);await first
 assert.equal(stopped,1)
 const second=a.camera({action:'start',level:0})
 allow(stream);await second
 a.draw(target);assert.equal(draws,0)
 a.create()({target});assert.equal(draws,1)
 await a.camera({action:'opacity',level:50})
 a.draw(target);assert.equal(target.globalAlpha,.5)
 track.onended();assert.equal(a.active,false);assert.match(notice,/切断/);assert.equal(stopped,2)
})
test('sender drops busy frames before reading pixels, a late error cannot stop a replacement',async t=>{
 const {activate}=await import('../desktop/addons/spout.mjs')
 const job=Promise.withResolvers()
 const warnings=[]
 let reads=0
 const videoIO=async(key,op)=>{if(op==='send')await job.promise}
 const sender=activate({videoIO,key:'spout',pixels:()=>reads++,notice:x=>warnings.push(x)})
 sender.spout({fps:15})
 sender.draw(null,100);sender.draw(null,140)
 assert.equal(sender.ioStatus().dropped,0)
 sender.draw(null,170)
 assert.equal(sender.ioStatus().dropped,1)
 assert.equal(reads,1)
 sender.dispose();sender.spout({fps:24})
 job.reject(Error('late'))
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(sender.active,true)
 assert.equal(sender.ioStatus().fps,24)
 assert.deepEqual(warnings,[])
 sender.dispose()
})
