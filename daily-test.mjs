import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import worker from './worker.mjs'
import {newsDay,bannedWords} from './daily.mjs'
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
// 要約がない・長すぎる・リンク入りの案は使わない
for(const summary of [undefined,'短い','公園がひらいた'.repeat(15),'詳しくは https://example.org で','一。二。三。四。五。'])
 assert.equal((await (await send({candidates:candidates.map(c=>({...c,summary}))})).json()).status,'日常')
assert.equal(bannedWords.test('選挙の結果'),true)
assert.equal((readFileSync(new URL('./daily.mjs',import.meta.url),'utf8').match(/選挙\|政党\|死傷\|災害\|逮捕\|戦争\|処罰\|賛成\|反対/g)||[]).length,1)
// 禁止語は問いでも要約でも使わない
assert.equal((await (await send({candidates:candidates.map(c=>({...c,summary:'選挙の結果を伝える記事の要約です。'}))})).json()).status,'日常')
assert.equal((await (await send({candidates:candidates.map((c,i)=>({...c,question:'選挙のあと町で何を話したい'+i+'？'}))})).json()).status,'日常')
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
console.log('daily PASS')
