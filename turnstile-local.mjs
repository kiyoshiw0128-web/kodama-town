import {createServer} from 'node:http'
import {readFileSync, lstatSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'

const folder = join(homedir(), '.config', 'kodama-town-staging')
const file = join(folder, 'turnstile.json')
const dir = lstatSync(folder), config = lstatSync(file)
if (!dir.isDirectory() || !config.isFile() || ((dir.mode | config.mode) & 0o077)) {
  throw Error('検証用の鍵の保存先と読み取り権限を確認してください。')
}
const {sitekey, secret} = JSON.parse(readFileSync(file, 'utf8'))
if (!/^[a-zA-Z0-9_-]{10,100}$/.test(sitekey) || typeof secret !== 'string' || secret.length < 24) {
  throw Error('検証用の設定を確認してください。')
}

const nonce = randomBytes(18).toString('base64')
let origin, busy = false, attempts = 0
const page = body => `<!doctype html><html lang="ja"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>こだま町 ｜ 投稿前の確認</title>
<style>body{background:#fffdf4;color:#234138;font:16px/1.8 system-ui;margin:9vh auto;padding:0 16px;max-width:34em}h1{font-size:1.4em;border-bottom:1px solid #94ab96;padding-bottom:.6em}a{color:#17533b}small{color:#52685a}</style>
<main><small>こだま町　／　このMacだけのテスト</small><h1>投稿前の確認</h1>${body}</main></html>`

const start = page(`<p>Cloudflareで確認しています。チェック欄が出たら、チェックを入れてください。</p>
<p>回答の投稿や保存は行いません。</p>
<form method="post" action="/verify">
<div class="cf-turnstile" data-sitekey="${sitekey}" data-action="post" data-size="flexible" data-callback="verified" data-error-callback="failed" data-retry="never"></div></form>
<p id="status" role="status"></p><a href="/">やり直す</a>
<script nonce="${nonce}">function verified(){document.querySelector('form').requestSubmit()}function failed(){document.querySelector('#status').textContent='確認できませんでした。接続を確かめて、もう一度お試しください。';return true}</script>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>`)

const server = createServer(async (req, res) => {
  res.setHeader('Content-Type','text/html; charset=utf-8')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',`default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; connect-src 'self' https://challenges.cloudflare.com; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`)
  const reply = (code,body='') => { res.writeHead(code); res.end(body) }
  if ('http://' + req.headers.host !== origin) return reply(403)
  if (req.method === 'GET' && req.url === '/') return reply(200,start)
  if (req.method !== 'POST' || req.url !== '/verify') return reply(404)
  if (req.headers.origin !== origin || req.headers['content-type']?.split(';',1)[0].trim() !== 'application/x-www-form-urlencoded') return reply(403)
  if (!(Number(req.headers['content-length']) > 0 && Number(req.headers['content-length']) <= 8192)) return reply(413)
  if (busy || attempts >= 5) return reply(429,page('<p>確認をいったん終了してください。</p>'))
  busy = true
  try {
    let body = ''
    for await (const chunk of req) body += chunk
    const token = new URLSearchParams(body).get('cf-turnstile-response')
    if (!token || token.length > 2048) return reply(400)
    attempts++
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      body:new URLSearchParams({secret,response:token})
    })
    if (!response.ok) throw Error()
    const result = await response.json()
    if (result.success !== true || result.hostname !== 'localhost' || result.action !== 'post') {
      console.log('認証未完了')
      return reply(403,page('<p>認証できませんでした。</p><a href="/">もう一度試す</a>'))
    }
    console.log('Turnstile PASS localhost post')
    reply(200,page('<p>認証が完了しました。投稿はしていません。このタブを閉じてください。</p>'))
    server.close()
  } catch {
    reply(502,page('<p>通信に失敗しました。</p><a href="/">再試行する</a>'))
  } finally { busy = false }
})
server.requestTimeout = 15000
server.listen(0,'127.0.0.1',()=>{
  origin = 'http://localhost:'+server.address().port
  console.log(origin)
  setTimeout(()=>server.close(),10*60*1000).unref()
})

