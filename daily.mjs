import {filter,questions} from './policy.mjs'
export const newsDay=day=>![2,5,9].includes(day%10)

function suitable(item,now){
 if(!item || typeof item.question!=='string'||typeof item.sourceURL!=='string')return false
 const {question,sourceURL,publishedAt,summary}=item
 // 時事の問いは問いだけでは何の話か分からないので、記事の要約（1文）を必須にする
 if(typeof summary!=='string'||summary.length<10||summary.length>80||/[\p{C}]|https?:|www\.|@|<|選挙|政党|死傷|災害|逮捕|戦争|処罰|賛成|反対/u.test(summary))return false
 if(question.length>50||filter(question)||!question.endsWith('？')||/[\p{C}]|選挙|政党|死傷|災害|逮捕|戦争|処罰|賛成|反対/u.test(question))return false
 if(typeof publishedAt!=='string'||!/(Z|[+-]\d\d:\d\d)$/.test(publishedAt))return false
 const age=now-Date.parse(publishedAt)
 if(!(age>=0&&age<=86400000)||sourceURL.length>500)return false
 try{
  const u=new URL(sourceURL)
  return u.protocol==='https:'&&!u.username&&!u.password&&u.hostname.includes('.')
 }catch{return false}
}
export function choose(day,candidates,now){
 if(newsDay(day)){
  const pick=candidates.find(c=>suitable(c,now))
  if(pick)return {question:pick.question,sourceURL:pick.sourceURL,summary:pick.summary}
 }
 return {question:questions[day%questions.length]}
}
export async function reserve(db,day,candidates,now){
 if(!Array.isArray(candidates)||![0,3].includes(candidates.length)||
   new Set(candidates.map(c=>c?.question?.trim?.())).size!==candidates.length)return Response.json(false,{status:422})
 const pick=choose(day,candidates,now)
 if(!pick.sourceURL)return Response.json({status:'日常',...pick})
 const result=await db.prepare('INSERT OR IGNORE INTO topics(day,question,source,summary) VALUES(?,?,?,?)').bind(day,pick.question,pick.sourceURL,pick.summary).run()
 return Response.json(result.meta.changes?{status:'予約済み',...pick}:{status:'既存の予約を維持'})
}
