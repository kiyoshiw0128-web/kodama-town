import {readFileSync} from 'node:fs'
import {newsDay,choose} from './daily.mjs'
const now=Date.now(),day=Math.floor((now+32400000)/86400000)+1
const date=new Date(day*86400000).toISOString().slice(0,10)
const mode=process.argv[2]
console.log(date,newsDay(day)?'時事枠':'日常枠')
if(mode==='--date')process.exit(0)
if(mode&&mode!=='--reserve')throw Error('オプションを確認してください')
const input=JSON.parse(readFileSync(0,'utf8'))
const {candidates}=input
if(input.date!==date||!Array.isArray(candidates)||![0,3].includes(candidates.length)||
 candidates.some(c=>typeof c?.question!=='string')||
 new Set(candidates.map(c=>c.question.trim())).size!==candidates.length)throw Error('翌日の日付と異なる3案が必要です。候補なしなら空配列にします。')
// 作例は選ばれる案の分だけ送る（本文は4096バイトまで）
const picked=choose(day,candidates,now).question
const body=JSON.stringify({day,candidates:candidates.map(({question,summary,outlet,publishedAt,sourceURL,examples})=>({question,summary,outlet,publishedAt,sourceURL,...(question===picked&&{examples})}))})
if(Buffer.byteLength(body)>4096)throw Error('入力が長すぎます')
const pick=choose(day,candidates,now)
console.log(JSON.stringify({candidates,選定案:pick},null,2))
if(mode==='--reserve'&&pick.sourceURL){
 const {TOWN_ORIGIN}=process.env
 // クラウドの定期実行では鍵（MODERATOR_KEY）をプロキシが差し込むので、未設定なら仮の値を送る
 const key=process.env.NEWS_KEY||process.env.MODERATOR_KEY||'set-by-proxy'
 const url=new URL(TOWN_ORIGIN)
 if(url.protocol!=='https:'||url.origin!==TOWN_ORIGIN)throw Error('予約先が未設定です')
 const r=await fetch(url.origin+'/api/daily',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Origin:url.origin,Authorization:'Bearer '+key,'Content-Type':'application/json'},body})
 if(!r.ok)throw Error('予約失敗 '+r.status)
 console.log(await r.json())
}
