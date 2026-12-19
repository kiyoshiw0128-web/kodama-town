const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {chromium} = require('playwright')

const online = process.argv.includes('--cloudflare-test')
const origin = 'http://localhost:18796'
const html = fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8')
const marker = 'REPLACE_WITH_TURNSTILE_SITE_KEY'
const mock = `
window.checks=[]
window.turnstile={
 render(selector,options){
  const id=String(checks.length)
  checks.push(options)
  if(window.throwOnce){ window.throwOnce=false; throw Error('test render failure') }
  return id
 },
 remove(){},
 getResponse(){return 'mock-token'}
}
`

async function exercise(browser,width,key){
 const page=await browser.newPage({viewport:{width,height:810},hasTouch:true,serviceWorkers:'block'})
 const errors=[],posts=[]
 let refuseOnce=false
 let topic=null
 page.setDefaultTimeout(online?20000:5500)
 page.on('pageerror',err=>errors.push(err.message))
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.origin==='https://challenges.cloudflare.com'){
   if(online)return route.continue()
   if(url.pathname.endsWith('api.js'))return route.fulfill({contentType:'application/javascript',body:mock})
  }
  if(url.origin!==origin)return route.abort()
  if(url.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html.replace(marker,key)})
  if(url.pathname==='/api/feed')return route.fulfill({json:{topic,posts:[]}})
  if(url.pathname!=='/api/post')return route.abort()
  const {proof,comment}=req.postDataJSON()
  if(refuseOnce){
   refuseOnce=false
   return route.fulfill({status:403,json:false})
  }
  posts.push(comment)
  if(online){
   const res=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
    body:new URLSearchParams({secret:'1x0000000000000000000000000000000AA',response:proof})
   })
   if(!(await res.json()).success)return route.fulfill({status:403,json:false})
  }else assert.equal(proof,'mock-token')
  const saved={id:1,text:comment,mine:true,at:Date.now(),row:1,base:0,liked:false}
  return route.fulfill({json:{topic:null,posts:[saved]}})
 })
 const text='小さな本屋さん'
 const tap=()=>page.tap('#send')
 const fail=async()=>{
  await page.waitForSelector('#hint.error')
  assert.match(await page.innerText('#hint'),/もう一度/)
  assert.equal(await page.inputValue('form input'),text)
  assert.equal(await page.isVisible('#proof'),false)
  assert.equal(await page.isEnabled('#send'),true)
  assert.deepEqual(posts,[])
 }
 try{
  if(!online)await page.clock.setFixedTime(new Date('2026-12-18T23:59:58+09:00'))
  await page.goto(origin)
  await page.waitForFunction(()=>window.turnstile?.render!=null)
  await page.fill('form input',text)
  if(!online){
   for(const event of ['error-callback','expired-callback','timeout-callback']){
    await tap()
    await page.evaluate(e=>window.checks.at(-1)[e]?.('600010'),event)
    await fail()
   }
   await page.evaluate(()=>{window.throwOnce=true})
   await tap()
   await fail()
   await tap()
   await page.fill('form input','別の答え')
   await page.fill('form input',text)
   await page.evaluate(()=>window.checks.at(-1).callback('mock-token'))
   await fail()
   assert.deepEqual(posts,[])
   await page.fill('form input',text)
   await tap()
   await page.click('#prev')
   await page.click('#today')
   await page.evaluate(()=>window.checks.at(-1).callback('mock-token'))
   assert.equal(await page.isVisible('#proof'),false)
   assert.deepEqual(posts,[])
   await tap()
   topic='どんな本を読みたい？'
   await page.evaluate(()=>updateFeed())
   await page.getByRole('heading',{name:topic}).waitFor()
   await page.evaluate(()=>window.checks.at(-1).callback('mock-token'))
   await fail()
   await tap()
   const today=await page.innerText('#date')
   await page.clock.setFixedTime(new Date('2026-12-19T00:00:00+09:00'))
   await page.waitForFunction(before=>document.querySelector('#date').innerText!==before,today)
   await page.evaluate(()=>window.checks.at(-1).callback('mock-token'))
   assert.equal(await page.isVisible('#proof'),false)
   assert.deepEqual(posts,[])
   await page.fill('form input',text)
   refuseOnce=true
   await tap()
   const denied=page.waitForResponse(r=>r.url()===origin+'/api/post'&&r.status()===403)
   await page.evaluate(()=>window.checks.at(-1).callback('mock-token'))
   await denied
   await page.waitForSelector('#send:enabled')
   assert.doesNotMatch(await page.innerText('#hint'),/再読み込み/)
   await fail()
  }
  await tap()
  if(online&&key.startsWith('2')){
   await fail()
   await tap()
   await fail()
  }else{
   if(!online)await page.evaluate(()=>{
    const cb=window.checks.at(-1).callback
    cb('mock-token');cb('mock-token')
   })
   await page.waitForSelector('.latest')
   assert.deepEqual(posts,[text])
   assert.equal(await page.inputValue('form input'),'')
   assert.equal(await page.isVisible('#proof'),false)
  }
  assert.deepEqual(errors,[])
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
  console.log(width,online?'Cloudflare test keys':'offline','posts',posts.length,'PASS')
 }finally{await page.close()}
}

;(async()=>{
 assert.equal(html.split(marker).length,2)
 const channel=process.env.BROWSER_CHANNEL || (process.platform==='darwin'?'chrome':undefined)
 const browser=await chromium.launch({channel})
 try{
  if(online){
   await exercise(browser,390,'1x00000000000000000000AA')
   await exercise(browser,320,'2x00000000000000000000AB')
  }else{
   for(const width of [320,390,1366])await exercise(browser,width,'mock-key')
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})

