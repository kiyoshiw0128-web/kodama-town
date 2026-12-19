import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {filter} from './policy.mjs'
const html=readFileSync(new URL('./public/index.html',import.meta.url),'utf8')
const reject=runInNewContext('('+html.slice(html.indexOf('function reject(raw)'),html.indexOf('if(typeof module')).trim()+')')
const blocked=['予約は00·1234·5678まで','古本屋。電話は(000) 1234-5678','予約は000.1234.5678まで','連絡は000（1234）5678','おにぎり屋。予約は000・1234・5678','銭湯の番号は００（１２３４）５６７８','古本屋は000‐1234‐5678','番号は000 1234 5678','予約先はtest@example.invalid']
const allowed=['映画は2026.12.19 (1000円)','12月19日に海へ行く','2026.12.19の散歩','古本を1,000円で3冊買った','朝7時から10時までのおにぎり屋さん','公園でのんびりするんよ','駅前の本屋（2階）','海','うどん屋さんやな']
for(const check of [filter,reject]){
 for(const s of blocked)assert.match(check(s),/連絡先/,s)
 for(const s of allowed)assert.equal(check(s),'',s)
}
console.log('contact PASS',blocked.length,allowed.length)
