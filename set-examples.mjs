// 作例を入れる（管理者鍵）。使い方: TOWN_ORIGIN=… ADMIN_KEY=… node set-examples.mjs 今日|明日|YYYY-MM-DD '文1' '文2' …
const [when,...texts]=process.argv.slice(2),{TOWN_ORIGIN,ADMIN_KEY}=process.env
const today=Math.floor((Date.now()+32400000)/86400000)
const day=when==='今日'?today:when==='明日'?today+1:Date.parse(when+'T00:00:00Z')/86400000
if(!TOWN_ORIGIN||!(ADMIN_KEY?.length>=32)||!Number.isInteger(day)||!texts.length)throw Error('TOWN_ORIGIN、ADMIN_KEY、日付、作例（1〜5件）が必要です')
const r=await fetch(TOWN_ORIGIN+'/api/admin',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Origin:TOWN_ORIGIN,Authorization:'Bearer '+ADMIN_KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'examples',day,texts})})
if(!r.ok)throw Error('失敗 '+r.status+'（50文字以内・重複なし・今日から30日先まで）')
console.log('作例を入れました',texts.length,'件')
