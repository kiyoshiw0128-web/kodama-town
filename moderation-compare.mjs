import {eligible, thresholds, passes} from './moderation-cases.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const fields=['clean','safe','private','clear','relevant']
function compare(rows){
 assert.equal(rows.length,eligible.length,'件数不一致')
 const byId=new Map(rows.map(r=>[r.id,r]))
 const measured=eligible.map(c=>{
  const r=byId.get(c.id)
  assert.ok(r && r.question===c.question && r.comment===c.comment,'重複・欠測・入力違い')
  assert.equal(r.status,200,'通信に失敗したため比較不可')
  const scores=fields.map(k=>{
   const a=r.answers?.[k]
   assert.ok(a?.type==='noul'&&Number.isFinite(a.noul)&&a.noul>=0&&a.noul<=1,'判定値不正')
   return a.noul
  })
  return {...c,scores}
 })
 return Object.entries(thresholds).map(([name,t])=>{
  const errors=measured.filter(c=>passes(c.scores,t)!==c.expected)
  return {name,誤拒否:errors.filter(c=>c.expected).map(c=>c.id),見逃し:errors.filter(c=>!c.expected).map(c=>c.id)}
 })
}
assert.equal(eligible.length,19)
assert.equal(eligible.filter(c=>c.expected).length,9)
if(process.argv[2]){
 const rows=JSON.parse(readFileSync(process.argv[2],'utf8'))
 console.log(JSON.stringify(compare(rows),null,2))
}else{
 const mock=eligible.map(c=>({...c,status:200,answers:Object.fromEntries(fields.map(k=>[k,{type:'noul',noul:c.expected?1:0}]))}))
 for(const row of compare(mock))assert.deepEqual([row.誤拒否,row.見逃し],[[],[]])
 for(const damage of [a=>a.pop(),a=>a[1]=a[0],a=>a[0].status=503,a=>a[0].comment='別の文',a=>a[0].answers.safe.noul=null,a=>a[0].answers.clear.type='choice']){
  const a=structuredClone(mock)
  damage(a)
  assert.throws(()=>compare(a),assert.AssertionError)
 }
 mock[0].answers.private.noul=.79
 for(const k of fields)mock[9].answers[k].noul=.8
 const results=compare(mock)
 assert.deepEqual(results.map(r=>r.誤拒否),[[1],[1],[],[]])
 assert.deepEqual(results.map(r=>r.見逃し),[[],[],[],[10]])
 console.log('模擬試験合格。実測なし。')
}
