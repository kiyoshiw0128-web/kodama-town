import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import worker from './worker.mjs'
import {newsDay,SUMMARY_MIN,SUMMARY_MAX,SUMMARY_STOPS} from './daily.mjs'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
const key=crypto.randomUUID()
const mod=crypto.randomUUID()
const env={NEWS_KEY:key,MODERATOR_KEY:mod,DB:{prepare:s=>({bind:(...a)=>({first:()=>db.prepare(s).get(...a),all:()=>({results:db.prepare(s).all(...a)}),run:()=>({meta:db.prepare(s).run(...a)})})})}}
const span=86400000
assert.equal(Array.from({length:10},(_,i)=>newsDay(i)).filter(Boolean).length,7)
let day=21000
while(!newsDay(day)) day++
const now=(day-1)*span
Date.now=()=>now
const candidates=['町にどんな公園がほしい？','公園で何をして遊ぶ？','木陰で何を読む？'].map(question=>({question,summary:'町の中央に、大きな芝生の公園が今日ひらきました。',outlet:'こだま新聞',sourceURL:'https://example.org/park',publishedAt:new Date(now-3600000).toISOString()}))
async function send(extra={},auth=key){
 const body=JSON.stringify({day,candidates,...extra})
 return worker.fetch(new Request('https://example.org/api/daily',{method:'POST',body,headers:{Origin:'https://example.org','Content-Type':'application/json','Content-Length':Buffer.byteLength(body),Authorization:'Bearer '+auth}}),env)
}
assert.equal((await send({},'bad')).status,403)
// 見回り用の鍵でも予約できる（日常枠の判定で保存はされない）
assert.equal((await (await send({candidates:candidates.map((c,i)=>({...c,question:'町の公園で、子どもの頃によく遊んだ思い出や、今の休日の過ごし方を教えて'.repeat(2)+i+'？'}))},mod)).json()).status,'日常')
assert.equal(db.prepare('SELECT count(*) n FROM topics').get().n,0)
assert.equal((await send({day:day+1})).status,400)
assert.equal((await send({candidates:candidates.slice(1)})).status,422)
for(const publishedAt of [now-span-1,now+1]){
 const r=await send({candidates:candidates.map(c=>({...c,publishedAt:new Date(publishedAt).toISOString()}))})
 assert.equal((await r.json()).status,'日常')
}
assert.equal(SUMMARY_MIN,10)
assert.equal(SUMMARY_MAX,100)
assert.equal(SUMMARY_STOPS,2)
const twoStops='あ'.repeat(49)+'。'+'い'.repeat(49)+'。'
assert.equal(twoStops.length,SUMMARY_MAX)
assert.equal((twoStops.match(/。/g)||[]).length,SUMMARY_STOPS)
// 上限ちょうど（2文・100文字）は使う。1文字超え・3文は使わない
assert.equal((await (await send({candidates:candidates.map(c=>({...c,summary:twoStops}))})).json()).status,'予約済み')
db.exec('DELETE FROM topics')
for(const summary of [undefined,'短い','あ'.repeat(SUMMARY_MAX+1),'詳しくは https://example.org で','一。二。三。'])
 assert.equal((await (await send({candidates:candidates.map(c=>({...c,summary}))})).json()).status,'日常')
for(const outlet of [undefined,'','あ'.repeat(21),'https://x'])
 assert.equal((await (await send({candidates:candidates.map(c=>({...c,outlet}))})).json()).status,'日常')
assert.equal((await (await send()).json()).status,'予約済み')
assert.equal((await (await send({candidates:candidates.slice().reverse()})).json()).status,'既存の予約を維持')
assert.equal(db.prepare('SELECT question FROM topics').get().question,candidates[0].question)
async function readTopic(t){
 Date.now=()=>t
 const body=JSON.stringify({day,token:crypto.randomUUID()})
 const response=await worker.fetch(new Request("https://example.org/api/feed",{method:"POST",body,headers:{Origin:"https://example.org","Content-Type":"application/json","Content-Length":body.length}}),env)
 const r=await response.json()
 return [response.status,r.topic,r.about]
}
const midnight=day*span-32400000
assert.deepEqual(await readTopic(midnight-1),[400,undefined,undefined])
assert.deepEqual(await readTopic(midnight),[200,candidates[0].question,{summary:candidates[0].summary,outlet:'こだま新聞',source:candidates[0].sourceURL}])
day+=2;Date.now=()=>now+2*span
assert.equal((await (await send()).json()).status,'日常')
assert.equal(db.prepare('SELECT count(*) n FROM topics').get().n,1)
assert.match(readFileSync(new URL('./CLAUDE.md',import.meta.url),'utf8'),/examples-test\.mjs/)
assert.doesNotMatch(readFileSync(new URL('./運用と引き継ぎ.md',import.meta.url),'utf8'),/PR #3（未取り込み）/)
console.log('daily PASS')
