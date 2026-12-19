import {filter,questions} from './policy.mjs'
export const newsDay=day=>![2,5,9].includes(day%10)

function suitable(item,now){
 if(!item || typeof item.question!=='string'||typeof item.sourceURL!=='string')return false
 const {question,sourceURL,publishedAt,summary,outlet}=item
 // 時事の問いは問いだけでは何の話か分からないので、記事の要約（1文）を必須にする
 // 出典の媒体名（例: スポーツ報知）。画面の「出典：〇〇 ↗」に使う
 if(typeof outlet!=='string'||!outlet.trim()||outlet.length>20||/[\p{C}<@]|https?:/u.test(outlet))return false
 if(typeof summary!=='string'||summary.length<10||summary.length>100||(summary.match(/。/g)||[]).length>2||/[\p{C}]|https?:|www\.|@|<|選挙|政党|死傷|災害|逮捕|戦争|処罰|賛成|反対/u.test(summary))return false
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
  if(pick)return {question:pick.question,sourceURL:pick.sourceURL,summary:pick.summary,outlet:pick.outlet}
 }
 return {question:questions[day%questions.length]}
}
export async function reserve(db,day,candidates,now){
 if(!Array.isArray(candidates)||![0,3].includes(candidates.length)||
   new Set(candidates.map(c=>c?.question?.trim?.())).size!==candidates.length)return Response.json(false,{status:422})
 const pick=choose(day,candidates,now)
 if(!pick.sourceURL)return Response.json({status:'日常',...pick})
 const result=await db.prepare('INSERT OR IGNORE INTO topics(day,question,source,summary,outlet) VALUES(?,?,?,?,?)').bind(day,pick.question,pick.sourceURL,pick.summary,pick.outlet).run()
 return Response.json(result.meta.changes?{status:'予約済み',...pick}:{status:'既存の予約を維持'})
}
