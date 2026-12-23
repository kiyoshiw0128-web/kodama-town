import {reserve,validExamples,saveExamples} from './daily.mjs'
import {judge,filter,questions} from './policy.mjs'
const dayAt=t=>Math.floor((t+32400000)/86400000)
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}})
const deny=n=>json(false,n)
async function digest(s){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')
}
async function allow(db,key,limit,until){
 const r=await db.prepare('INSERT INTO quota VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET n=n+1 WHERE n<? RETURNING n').bind(key,until,limit).first()
 return !!r
}
async function handle(req,env){
 const url=new URL(req.url),db=env.DB,now=Date.now(),today=dayAt(now)
 if(req.method!=='POST'||req.headers.get('Origin')!==url.origin||req.headers.get('Content-Type')!=='application/json')return deny(403)
 const length=Number(req.headers.get('content-length'))
 if(!length||length>4096)return deny(413)
 const {candidates,day,token,comment,id,like,proof,reason,action,question,sourceURL,texts}=await req.json()
 if(url.pathname==='/api/daily'){
  // 翌日の問いの予約。定期実行のClaudeは見回りと同じ MODERATOR_KEY で呼ぶ（候補はreserveで検査され、管理者の予約は上書きしない）
  const auth=req.headers.get('Authorization')
  if(!(env.NEWS_KEY?.length>=32&&auth==='Bearer '+env.NEWS_KEY)&&!(env.MODERATOR_KEY?.length>=32&&auth==='Bearer '+env.MODERATOR_KEY))return deny(403)
  if(day!==today+1)return deny(400)
  return reserve(db,day,candidates,now)
 }
 if(url.pathname==='/api/admin'){
 const auth=req.headers.get('Authorization')
 const admin=env.ADMIN_KEY?.length>=32&&auth==='Bearer '+env.ADMIN_KEY
 const reader=env.PATROL_KEY?.length>=32&&auth==='Bearer '+env.PATROL_KEY
 // 定期実行のClaude用。読み取り・非表示・確認済みだけ。復元と問いの予約はできない
 const moderator=env.MODERATOR_KEY?.length>=32&&auth==='Bearer '+env.MODERATOR_KEY
 if(!admin&&!(reader&&action==='list')&&!(moderator&&['list','hide','checked'].includes(action)))return deny(403)
 if(action==='schedule'){
 if(!Number.isInteger(day)||day<=today||day>today+30||typeof question!=='string'||filter(question)||question.length>50||typeof sourceURL!=='string'||!/^https:\/\//.test(sourceURL)||sourceURL.length>500)return deny(400)
 await db.prepare('INSERT OR REPLACE INTO topics(day,question,source) VALUES(?,?,?)').bind(day,question,sourceURL).run()
 }else if(action==='examples'){
 if(!Number.isInteger(day)||day<today||day>today+30||!validExamples(texts))return deny(400)
 const t=await db.prepare('SELECT question FROM topics WHERE day=?').bind(day).first()
 await saveExamples(db,day,t?.question||questions[day%questions.length],texts)
 }else if(['hide','restore','checked'].includes(action)){
 if(!Number.isSafeInteger(id))return deny(400)
 await db.prepare(`INSERT INTO decisions SELECT id,?,? FROM posts WHERE id=? AND expiry>?
 ON CONFLICT(post) DO UPDATE SET at=excluded.at,hidden=CASE WHEN ?='checked' THEN decisions.hidden ELSE excluded.hidden END`).bind(Number(action==='hide'),now,id,now,action).run()
 }else if(action!=='list')return deny(400)
 const rows=await db.prepare(`SELECT p.id,p.day,p.text,p.at,p.expiry,t.question,coalesce(d.hidden,0) hidden,d.at reviewed,
 (SELECT count(*) FROM hearts WHERE post=p.id) likes,group_concat(r.reason) reasons,max(r.at) lastReport FROM posts p LEFT JOIN decisions d ON d.post=p.id LEFT JOIN reports r ON r.post=p.id LEFT JOIN topics t ON t.day=p.day WHERE p.expiry>? GROUP BY p.id ORDER BY count(r.viewer) DESC,p.id DESC`).bind(now).all()
 const topics=await db.prepare('SELECT * FROM topics WHERE day>=? ORDER BY day').bind(today).all()
 return json({today,topics:topics.results,rows:rows.results.map(p=>({...p,question:p.question||questions[p.day%questions.length]}))})
 }
 if(!Number.isInteger(day)||day<0||day>today||typeof token!=='string'||!/^[0-9a-f-]{36}$/.test(token))return deny(400)
 const viewer=await digest(token)
 const topic=await db.prepare('SELECT question,source,summary,outlet FROM topics WHERE day=?').bind(day).first()
 // 作例の表がまだない本番DBでも町は動かす。表がないこと以外の失敗は隠さない
 const examples=async()=>{try{
  const row=await db.prepare('SELECT texts FROM examples WHERE day=? AND question=?').bind(day,topic?.question||questions[day%questions.length]).first()
  return row?JSON.parse(row.texts):[]
 }catch(e){
  if(/no such table:\s*examples\b/i.test(String(e?.message||e)+'\n'+String(e?.cause?.message||'')))return []
  throw e
 }}
 const feed=async()=>{
 const {results}=await db.prepare(`SELECT p.id,p.text,p.at,p.author=? AS mine,count(h.viewer) AS total,
 max(CASE WHEN h.viewer=? THEN 1 ELSE 0 END) AS liked FROM posts p LEFT JOIN hearts h ON h.post=p.id
 WHERE p.day=? AND p.expiry>? AND NOT EXISTS(SELECT 1 FROM decisions WHERE post=p.id AND hidden=1) GROUP BY p.id ORDER BY p.id DESC LIMIT 60`).bind(viewer,viewer,day,Date.now()).all()
 return json({topic:topic?.question||null,examples:await examples(),about:topic?.source?{summary:topic.summary||null,outlet:topic.outlet||null,source:topic.source}:null,posts:results.reverse().map(p=>({id:p.id,text:p.text,at:p.at,mine:!!p.mine,liked:!!p.liked,base:p.total-p.liked,row:p.id%4}))})
 }
 if(url.pathname==='/api/feed')return feed()
 if(day!==today)return deny(409)
 const ip=req.headers.get('CF-Connecting-IP')
 if(!ip||!env.IP_SALT)return deny(503)
 const source=await digest(env.IP_SALT+today+':'+ip)
 const minute=Math.floor(now/60000)
 if(url.pathname==='/api/report'){
 if(!Number.isSafeInteger(id)||!['下ネタ','攻撃・差別','個人情報','宣伝','無関係・その他'].includes(reason))return deny(400)
 if(!await allow(db,'report'+source+minute,5,now+60000))return deny(429)
 const result=await db.prepare('INSERT OR IGNORE INTO reports SELECT id,?,?,? FROM posts WHERE id=? AND day=? AND author<>? AND expiry>?').bind(viewer,reason,now,id,day,viewer,now).run()
 return result.meta.changes?json(true):deny(409)
 }
 if(url.pathname==='/api/like'){
 if(!Number.isSafeInteger(id)||typeof like!=='boolean')return deny(400)
 if(!await allow(db,'like'+source+minute,30,now+60000))return deny(429)
 await db.batch([
 like?db.prepare('INSERT OR IGNORE INTO hearts SELECT id,? FROM posts WHERE id=? AND day=? AND expiry>?').bind(viewer,id,day,now):
 db.prepare('DELETE FROM hearts WHERE post=? AND viewer=?').bind(id,viewer),
 db.prepare('UPDATE posts SET expiry=at+10800000+1800000*min(6,(SELECT count(*) FROM hearts WHERE post=?)) WHERE id=? AND expiry>?').bind(id,id,now)])
 return feed()
 }
 if(url.pathname!=='/api/post'||typeof comment!=='string'||comment!==comment.trim()||filter(comment))return deny(422)
 if(!env.TYPESAFE_API_KEY||!env.TURNSTILE_SECRET||typeof proof!=='string'||!proof||proof.length>2048)return deny(403)
 if(!await allow(db,'post'+source+minute,4,now+60000))return deny(429)
 const verify=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:proof,remoteip:ip}),signal:AbortSignal.timeout(5000)})
 if(!verify.ok)return deny(503)
 const bot=await verify.json()
 if(bot.success!==true||bot.hostname!==url.hostname||bot.action!=='post')return deny(403)
 const norm=comment.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'')
 if(await db.prepare('SELECT id FROM posts WHERE norm=? AND expiry>?').bind(norm,now).first())return deny(409)
 const limit=Number(env.DAILY_LIMIT)
 if(!Number.isSafeInteger(limit)||limit<1||!await allow(db,'day'+today,limit,now+86400000))return deny(429)
 if(question!==(topic?.question||questions[day%questions.length]))return deny(409)
 if(!await judge(question,comment,fetch,env.TYPESAFE_API_KEY))return deny(422)
 const at=Date.now()
 if(dayAt(at)!==day)return deny(409)
 const result=await db.batch([db.prepare('DELETE FROM posts WHERE expiry<=?').bind(at),
 db.prepare('INSERT OR IGNORE INTO posts(day,text,norm,author,at,expiry) VALUES(?,?,?,?,?,?)').bind(day,comment,norm,viewer,at,at+10800000)])
 if(result[1].meta.changes!==1)return deny(409)
 return feed()
}
export default {
 async fetch(req,env){try{return await handle(req,env)}catch{return deny(503)}},
 async scheduled(event,env){const now=Date.now();await env.DB.batch(['DELETE FROM posts WHERE expiry<=?','DELETE FROM quota WHERE until<=?'].map(sql=>env.DB.prepare(sql).bind(now)))}
}
