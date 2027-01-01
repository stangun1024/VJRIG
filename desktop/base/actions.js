'use strict'
// Shared commands for keyboard, MIDI, legacy controls and dock panels.
function choose(id,c=null){selected=+id;cue=c;vj.board.select('standard',selected,cue);tab='cue';results();inspector()}
function seek(d,pos){send('seek',pos,d)}
function play(d,region){
 if(region!=null)send('play',region,d)
 else vj.controls.dispatch('/vj/cmd/deck/'+d+'/toggle').catch(e=>notice(e.message))
}
async function loadDeck(d,confirmed=false,assetId=selected,cueId=cue){
 const x=file(assetId),region=x?.cues.find(c=>c.id===cueId)
 if(!x?.id||x.archived||!deck[d])return notice('素材と接続先を選択してください')
 if(cueId&&!region?.approved)return notice('承認済みのキューを選択してください')
 if(db.protect&&vj.needsLoadConfirmation(d)&&!confirmed){
  modal(active(d)?'出力中のデッキを変更':'ロードすると本番に出ます','<p>デッキ '+d.toUpperCase()+' を「'+esc(x.name)+'」に切り替えますか？</p>'+actions('切り替える','confirmload',d))
  // Keep the exact request even if a detached browser changes its selection.
  const button=$('#modal [data-act="confirmload"]')
  button.dataset.asset=x.id
  button.dataset.cue=cueId??''
  return
 }
 if(await send('load',{assetId:x.id,cueId:region?.id,confirmed},d)){
  db.history=[x.id,...db.history.filter(i=>i!==x.id)]
  save([]);drawLibrary();notice('デッキ '+d.toUpperCase()+' にロード　'+x.name)
 }
}
