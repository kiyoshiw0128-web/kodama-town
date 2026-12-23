// 作例の試験。本物の worker.mjs とメモリ上のDB。外部通信なし。
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import worker from './worker.mjs'
import {questions} from './policy.mjs'
const db=new DatabaseSync(':memory:')
db.exec(fs.readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
const bound=(sql,args)=>({first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:db.prepare(sql).run(...args)})})
const env={DB:{prepare:sql=>({bind:(...args)=>bound(sql,args)}),batch:async a=>Promise.all(a.map(s=>s.run()))},ADMIN_KEY:'a'.repeat(32),MODERATOR_KEY:'m'.repeat(32),NEWS_KEY:'n'.repeat(32)}
const today=Math.floor((Date.now()+32400000)/86400000),token=crypto.randomUUID()
async function call(path,values,key=''){
 const body=JSON.stringify(values)
 const r=await worker.fetch(new Request('https://example.org/api/'+path,{method:'POST',body,headers:{Origin:'https://example.org','Content-Type':'application/json','Content-Length':String(Buffer.byteLength(body)),Authorization:'Bearer '+key}}),env)
 return [r.status,await r.json()]
}
const feed=async(day=today)=>(await call('feed',{day,token}))[1]
const set=(texts,day=today,key=env.ADMIN_KEY)=>call('admin',{action:'examples',day,texts},key)
const five=['部活で「今年はあかん」と言われた年ほど、みんな練習に残ってた気がする。','名監督が抜けた後の職場を思い出した。2年で戻せるのはほんまにすごい。','弱いと言われてから強くなる方が、ずっと強い。応援したくなるな。','負け続けた草野球チームが初めて勝った日。あの帰り道の空気、覚えてる。','「前の方がよかった」に勝つには、結果しかないんやな。']

assert.deepEqual((await feed()).examples,[])
assert.equal((await set(five,today,env.MODERATOR_KEY))[0],403)
for(const bad of [[],[...five,'六つ目の作例です'],['連絡は090-1234-5678まで'],['あ'.repeat(51)],[five[0],five[0]],'文字列'])assert.equal((await set(bad))[0],400)
assert.equal((await set(five,today-1))[0],400)
assert.equal((await set(five))[0],200)
// その日のうちは何時でも出る（3時間では消えない）
const midnight=today*86400000-32400000,real=Date.now
for(const hour of [0,12,23]){Date.now=()=>midnight+hour*3600000;assert.deepEqual((await feed()).examples,five)}
Date.now=real
assert.equal(db.prepare('SELECT count(*) n FROM posts').get().n,0)
// 問いが差し替わったら、前の問いの作例は出さない
db.prepare('INSERT INTO topics(day,question,source) VALUES(?,?,?)').run(today,'差し替えた問いは何？','https://example.org')
assert.deepEqual((await feed()).examples,[])
assert.notEqual(questions[today%questions.length],'差し替えた問いは何？')

// 毎晩の予約：選ばれた案の作例だけが翌日に入る
const news=[2,5,9].includes((today+1)%10)?null:today+1
const candidates=[0,1,2].map(i=>({question:'公園の話題'+'一二三'[i]+'を見て思い出したことは？',summary:'公園が新しくひらいたという記事です。',outlet:'テスト新聞',sourceURL:'https://example.org/'+i,publishedAt:new Date().toISOString(),examples:['作例その'+i]}))
if(news){
 assert.equal((await call('daily',{day:news,candidates},env.MODERATOR_KEY))[1].status,'予約済み')
 assert.equal(db.prepare('SELECT texts FROM examples WHERE day=?').get(news).texts,'["作例その0"]')
 // 管理者が入れ直した作例は、同じ予約をもう一度流しても残る
 assert.equal((await set(['手で直した作例です'],news))[0],200)
 await call('daily',{day:news,candidates},env.MODERATOR_KEY)
 assert.equal(db.prepare('SELECT texts FROM examples WHERE day=?').get(news).texts,'["手で直した作例です"]')
 // 別の問いが予約済みの日には作例を入れない
 db.exec('DELETE FROM examples;DELETE FROM topics')
 db.prepare('INSERT INTO topics(day,question,source) VALUES(?,?,?)').run(news,'管理者が予約した問いは？','https://example.org')
 await call('daily',{day:news,candidates},env.MODERATOR_KEY)
 assert.equal(db.prepare('SELECT count(*) n FROM examples').get().n,0)
}else console.log('（明日は日常枠のため、予約の確認は省略）')
// 壊れた作例データは空配列にせず、失敗として返す
const current=db.prepare('SELECT question FROM topics WHERE day=?').get(today)?.question||questions[today%questions.length]
db.prepare('INSERT OR REPLACE INTO examples VALUES(?,?,?)').run(today,current,'not-json')
assert.equal((await call('feed',{day:today,token}))[0],503)
// 作例の表がない本番DB（移行前）でも町は開く
db.exec('DROP TABLE examples')
assert.equal((await call('feed',{day:today,token}))[0],200)
assert.deepEqual((await feed()).examples,[])
console.log('examples PASS')
