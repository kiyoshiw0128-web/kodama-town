const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'msedge'})
try{
for(const width of [1366,390]){
const p=await b.newPage({viewport:{width,height:810},reducedMotion:'reduce'})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.setDefaultTimeout(12000)
await p.clock.setFixedTime(new Date('2026-12-18T04:59:00+09:00'))
await p.goto(require('url').pathToFileURL(__dirname+'/public/index.html').href)
for(const [hour,expected] of [[4,'night'],[5,'morning'],[10,'day'],[16,'evening'],[19,'night']]){
await p.clock.setFixedTime(new Date('2026-12-18T'+String(hour).padStart(2,'0')+':00:00+09:00'))
await p.waitForFunction(v=>document.body.dataset.sky===v,expected)
await p.screenshot({path:__dirname+'/'+expected+width+'.png'})
}
await p.selectOption('#lightMode','朝')
assert.equal(await p.getAttribute('body','data-sky'),'morning')
await p.selectOption('#lightMode','自動')
assert.equal(await p.getAttribute('body','data-sky'),'night')
await p.fill('input','パン屋');await p.click('#send');await p.waitForSelector('.latest')
assert.deepEqual(errors,[])
console.log(width,'PASS')
}
}finally{await b.close()}
})()
