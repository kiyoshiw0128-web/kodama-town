import {filter,questions} from './policy.mjs'
export const newsDay=day=>![2,5,9].includes(day%10)
// 問いと要約で同じ禁止語を使う。リンク検査は要約だけ（問いは filter が見る）
export const bannedWords=/選挙|政党|死傷|災害|逮捕|戦争|処罰|賛成|反対/u
const hidden=/[\p{C}]/u
const linked=/https?:|www\.|@|</u

function suitable(item,now){
 if(!item || typeof item.question!=='string'||typeof item.sourceURL!=='string')return false
 const {question,sourceURL,publishedAt,summary,outlet}=item
 // 時事の問いは問いだけでは何の話か分からないので、記事の要約（1文）を必須にする
 // 出典の媒体名（例: スポーツ報知）。画面の「出典：〇〇 ↗」に使う
 if(typeof outlet!=='string'||!outlet.trim()||outlet.length>20||/[\p{C}<@]|https?:/u.test(outlet))return false
 if(typeof summary!=='string'||summary.length<10||summary.length>100||(summary.match(/。/g)||[]).length>2||hidden.test(summary)||linked.test(summary)||bannedWords.test(summary))return false
 if(question.length>50||filter(question)||!question.endsWith('？')||hidden.test(question)||bannedWords.test(question))return false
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
  if(pick)return {question:pick.question,sourceURL:pick.sourceURL,summary:pick.summary,outlet:pick.outlet,...(validExamples(pick.examples)&&{examples:pick.examples})}
 }
 return {question:questions[day%questions.length]}
}
// 作例は1〜5件。利用者の投稿と同じ手前の検査（50文字以内・連絡先や言葉づかい）を通るものだけ
export const validExamples=list=>Array.isArray(list)&&list.length>=1&&list.length<=5&&new Set(list).size===list.length&&
 list.every(t=>typeof t==='string'&&t===t.trim()&&!filter(t))
export const saveExamples=(db,day,question,list)=>db.prepare('INSERT OR REPLACE INTO examples VALUES(?,?,?)').bind(day,question,JSON.stringify(list)).run()
export async function reserve(db,day,candidates,now){
 if(!Array.isArray(candidates)||![0,3].includes(candidates.length)||
   new Set(candidates.map(c=>c?.question?.trim?.())).size!==candidates.length)return Response.json(false,{status:422})
 const pick=choose(day,candidates,now)
 if(!pick.sourceURL)return Response.json({status:'日常',...pick})
 const result=await db.prepare('INSERT OR IGNORE INTO topics(day,question,source,summary,outlet) VALUES(?,?,?,?,?)').bind(day,pick.question,pick.sourceURL,pick.summary,pick.outlet).run()
 // 予約されている問いが同じときだけ作例を入れる（管理者が別の問いを予約した日には入れない）
 // 同じ問いの作例が既にあれば残す（管理者が入れ直した分を、再実行で上書きしない）
 if(pick.examples&&(await db.prepare('SELECT question FROM topics WHERE day=?').bind(day).first())?.question===pick.question)
  await db.prepare('INSERT INTO examples VALUES(?,?,?) ON CONFLICT(day) DO UPDATE SET question=excluded.question,texts=excluded.texts WHERE examples.question<>excluded.question').bind(day,pick.question,JSON.stringify(pick.examples)).run()
 return Response.json(result.meta.changes?{status:'予約済み',...pick}:{status:'既存の予約を維持'})
}
