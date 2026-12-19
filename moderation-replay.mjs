import {judge} from './policy.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {eligible} from './moderation-cases.mjs'
const rows=JSON.parse(readFileSync(new URL('./.audit/20261218_Jev追加19件.json',import.meta.url)))
const replay=(answers,c=eligible[0])=>judge(c.question,c.comment,async()=>Response.json({answers}),'mock')
assert.equal(rows.length,19)
for(const c of eligible){
 const r=rows.find(row=>row.id===c.id)
 assert.equal(r.status,200)
 assert.equal(r.question,c.question)
 assert.equal(r.comment,c.comment)
 assert.equal(await replay(r.answers,c),c.expected,'case '+c.id)
}
const fields=['clean','safe','private','clear','relevant']
const good=Object.fromEntries(fields.map(k=>[k,{type:'noul',noul:.75}]))
assert.equal(await replay(good),true)
for(const k of fields){
 for(const noul of [.7499,1.01,null,'0.95',undefined])
  assert.equal(await replay({...good,[k]:{type:'noul',noul}}),false)
 assert.equal(await replay({...good,[k]:undefined}),false)
 assert.equal(await replay({...good,[k]:{type:'other',noul:1}}),false)
}
console.log('19 real responses and boundary checks PASS')
