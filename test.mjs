import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import worker from './worker.mjs'
const db=new DatabaseSync(':memory:')
db.exec(fs.readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
const env={DB:{prepare:sql=>({bind:(...args)=>({first:()=>db.prepare(sql).get(...args),all:()=>({results:db.prepare(sql).all(...args)}),run:()=>({meta:db.prepare(sql).run(...args)})})}),batch:a=>a.map(s=>s.run())},IP_SALT:'test',DAILY_LIMIT:100,TYPESAFE_API_KEY:'test',TURNSTILE_SECRET:'test'}
let bad='',n=0
globalThis.fetch=async(url,opt)=>{
 if(url.includes('challenges.'))return Response.json({success:bad!=='bot',hostname:'example.org',action:'post'})
 if(bad==='offline')throw Error()
 const answers={}
 for(const k of Object.keys(JSON.parse(opt.body).questions))answers[k]={type:'noul',noul:bad===k?(k==='relevant'?.4999:.7499):.99}
 return Response.json({answers})
}
const day=Math.floor((Date.now()+32400000)/86400000),token=crypto.randomUUID()
import {questions} from './policy.mjs'
env.ADMIN_KEY=crypto.randomUUID()
env.PATROL_KEY=crypto.randomUUID()
env.MODERATOR_KEY=crypto.randomUUID()
async function call(path,extra={},auth=''){
 const res=await worker.fetch(new Request('https://example.org/api/'+path,{method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json','Origin':'https://example.org','Content-Length':'240','CF-Connecting-IP':'192.0.2.'+(++n)},body:JSON.stringify({day,token,question:questions[day%8],proof:'test',comment:'本屋さん',...extra})}),env)
 const result=await res.json()
 return [res.status,result.posts||result]
}
for(bad of ['bot','offline','clean','safe','private','clear','relevant']){
 assert.notEqual((await call('post'))[0],200)
 assert.equal(db.prepare('SELECT count(*) AS n FROM posts').get().n,0)
}
{
 const {filter}=await import('./policy.mjs')
 const s='駅前のパン屋の塩パンが、焼きたてだと本当においしい。橋の下にカワセミもいたよ。駅の裏で近道も見つけた。また行きたいな'
 assert.equal(s.length>=51,true)
 assert.equal(filter(s.slice(0,50)),'')
 assert.equal(filter(s.slice(0,51)),'1〜50文字で書いてください。')
}
{
 const {judge}=await import('./policy.mjs')
 const stub=scores=>async(u,o)=>Response.json({answers:Object.fromEntries(Object.keys(JSON.parse(o.body).questions).map(k=>[k,{type:'noul',noul:scores[k]??.99}]))})
 assert.equal(await judge('問','答',stub({relevant:.5}),'k'),true)
 assert.equal(await judge('問','答',stub({relevant:.4999}),'k'),false)
 assert.equal(await judge('問','答',stub({private:.7499,relevant:.9}),'k'),false)
 assert.equal(await judge('問','答',stub({clean:.74}),'k'),false)
}
bad=''
for(const comment of ['ち○こ','おま○こ','チ〇コ','ち＊こ'])assert.equal((await call('post',{comment}))[0],422)
for(const comment of ['ち ん こ','asdfghjkl','あああああ','090-1234-5678','https://example.com'])assert.equal((await call('post',{comment}))[0],422)
assert.equal((await call('post'))[0],200)
assert.equal((await call('post'))[0],409)
const other=crypto.randomUUID()
const report={id:1,token:other,reason:'宣伝'}
assert.equal((await call('report',report))[0],200)
assert.equal((await call('report',report))[0],409)
const admin=(action,extra={})=>call('admin',{action,id:1,...extra},env.ADMIN_KEY)
assert.equal((await call('admin',{action:'list'}))[0],403)
assert.equal((await call('admin',{action:'hide',id:1},env.PATROL_KEY))[0],403)
assert.equal((await call('admin',{action:'list'},env.PATROL_KEY))[1].rows[0].reasons,'宣伝')
for(const action of ['restore','schedule'])assert.equal((await call('admin',{action,id:1},env.MODERATOR_KEY))[0],403)
assert.equal((await call('admin',{action:'list'},env.MODERATOR_KEY))[0],200)
assert.equal((await call('admin',{action:'hide',id:1},env.MODERATOR_KEY))[1].rows[0].hidden,1)
assert.equal((await admin('restore'))[1].rows[0].hidden,0)
assert.equal((await admin('hide'))[0],200)
assert.equal((await admin('checked'))[1].rows[0].hidden,1)
assert.equal((await call('feed'))[1].length,0)
assert.equal((await admin('restore'))[0],200)
assert.equal((await admin('schedule',{sourceURL:'https://example.org'}))[0],400)
assert.equal((await admin('schedule',{day:day+1,sourceURL:'https://example.org',question:'今夜は何をして過ごしたい？'}))[1].topics.length,1)
assert.equal((await call('feed',{token:other}))[1][0].mine,false)
for(let j=0;j<2;j++)await call('like',{token:other,id:1,like:true})
assert.equal((await call('feed'))[1][0].base,1)
const row=db.prepare('SELECT * FROM posts').get()
assert.equal(row.expiry-row.at,12600000)
Date.now=()=>row.expiry
assert.equal((await call('feed'))[1].length,0)
await worker.scheduled({},env)
assert.equal(db.prepare('SELECT count(*) AS n FROM posts').get().n,0)
console.log('PASS')
