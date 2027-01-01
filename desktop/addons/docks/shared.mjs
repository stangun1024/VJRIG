export const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
export function connect(ctx,extra=[],initial){
 const el=document.createElement('select')
 el.setAttribute('aria-label','接続先')
 const {settings,sdk}=ctx
 const port=i=>sdk.state.graph.channels?' · '+(sdk.state.graph.inputs[i]?.toUpperCase()??'未接続'):''
 const choices=[...extra,['left','左入力'+port(0)],['right','右入力'+port(1)],...(ctx.matrix?[['layer','選択段']]:[]),['air','送出中の1台'],...sdk.state.graph.decks.map(d=>[d,('固定 '+d.toUpperCase()+' '+(sdk.state.graph.channels?.find(c=>c.deck===d)?.name??'')).trim()])]
 for(const [id,title] of choices)el.add(new Option(title,id))
 const selected=settings.target??initial??choices[0][0]
 if(!choices.some(([id])=>id===selected))el.add(new Option('接続先なし',selected))
 el.value=selected
 el.onchange=()=>ctx.change({target:el.value})
 ctx.root.querySelector('.line').prepend(el)
 return ()=>extra.some(([id])=>id===el.value)?el.value:ctx.resolve(el.value)
}
export function tick(ctx,fn){
 const update=()=>fn(ctx.sdk.state)
 ctx.subscribe(update);update()
}
export function command(ctx,op,value,d){
 return ctx.sdk.command(op,value,d).catch(e=>ctx.links.notice(e.message))
}
