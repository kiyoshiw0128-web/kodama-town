const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'msedge'})
try{
for(const width of [1366,390]){
const p=await b.newPage({viewport:{width,height:810}})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.setDefaultTimeout(12000)
const url=name=>require('url').pathToFileURL(__dirname+'/public/'+name+'.html').href
await p.goto(url('index'))
assert.equal(await p.locator('#world .person').count(),30)
await p.screenshot({path:__dirname+'/全景'+width+'.png'})
await p.fill('input','小さな喫茶店');await p.click('#send')
await p.waitForSelector('.latest')
assert.equal(await p.locator('#world .person').count(),31)
const counts=await p.evaluate(()=>{
 state.posts=Array.from({length:60},(_,i)=>({at:Date.now(),text:'公園を散歩してみたい。'+i,row:i%4,id:i+1,mine:i===59}))
 rebuild();populate(true)
 let seen=new Set(),min=10,max=0
 for(let i=0;i<80;i++){
 time=rotation+i*1.1;draw()
 const visible=actors.filter(a=>a.b&&!a.b.hidden)
 min=Math.min(min,visible.length);max=Math.max(max,visible.length)
 for(const a of visible){
 seen.add(a.idx)
 const v=a.b.getBoundingClientRect()
 for(const c of visible)if(c!==a){
 const z=c.b.getBoundingClientRect()
 if(v.left<z.right&&v.right>z.left&&v.top<z.bottom&&v.bottom>z.top)throw Error('overlap')
 }
 }
 }
 return {n:actors.length,seen:seen.size,min,max}
})
console.log(width,counts,errors)
assert.equal(counts.n,60);assert.ok(counts.seen>5);assert.deepEqual(errors,[])
await p.goto(url('admin'))
await p.screenshot({path:__dirname+'/管理室'+width+'.png'})
await p.locator('button').filter({hasText:'非表示'}).first().click()
await p.locator('button').filter({hasText:'復元'}).first().click()
}
}finally{await b.close()}
})()
