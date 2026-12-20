// 実投稿の通し試験。ブラウザ → 本物のHTTP → worker.mjs（wrangler dev, workerd）→ ローカルD1（schema.sql）→ 画面。
// 模擬は外部2か所のみ（e2e/worker.mjs）。外部通信・デプロイ・実キーは使わない。
// 使い方: WRANGLER_BIN=<wrangler> NODE_PATH=<playwrightのnode_modules> node e2e-test.cjs
const assert = require('node:assert/strict')
const {spawn, spawnSync} = require('node:child_process')
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const {chromium} = require('playwright')

const wrangler = process.env.WRANGLER_BIN || 'wrangler'
const port = 18800 + Math.floor(Math.random() * 100), origin = 'http://localhost:' + port
let dev
process.on('exit', () => dev?.kill('SIGKILL'))
const persist = fs.mkdtempSync(path.join(os.tmpdir(), 'kodama-e2e-'))
const rand = () => crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '')
const admin = rand(), patrol = rand()
const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8')
const marker = 'REPLACE_WITH_TURNSTILE_SITE_KEY'
assert.equal(html.split(marker).length, 2)
const stub = `window.turnstile={render(sel,o){window.__cb=o.callback;return'w'},remove(){},getResponse(){return'e2e-ok'}}`
const env = {...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', WRANGLER_LOG_PATH: path.join(persist, 'log')}
const cfg = path.join(__dirname, 'e2e/wrangler.jsonc')

// 件数制限は「分」ごとの集計。試験の途中で分をまたぐと数え直されるので、分の前半に始める
async function freshMinute() {
  const ms = Date.now() % 60000
  if (ms > 30000) await new Promise(r => setTimeout(r, 60500 - ms))
}
function sql(command) {
  const r = spawnSync(wrangler, ['d1', 'execute', 'kodama-town-e2e', '--local', '--persist-to', persist, '--config', cfg, '--command', command], {env, encoding: 'utf8'})
  assert.equal(r.status, 0, r.stdout + r.stderr)
}
async function api(name, values, key = '') {
  const res = await fetch(origin + '/api/' + name, {method: 'POST', headers: {'Content-Type': 'application/json', Origin: origin, Authorization: 'Bearer ' + key}, body: JSON.stringify(values)})
  return [res.status, await res.json()]
}
async function newViewer(browser, width) {
  const ctx = await browser.newContext({viewport: {width, height: 810}, reducedMotion: 'reduce', serviceWorkers: 'block'})
  await ctx.route('https://challenges.cloudflare.com/**', r => r.fulfill({contentType: 'application/javascript', body: stub}))
  await ctx.route(origin + '/', r => r.fulfill({contentType: 'text/html; charset=utf-8', body: html.replace(marker, 'e2e-key')}))
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.errors = []
  page.on('pageerror', e => page.errors.push(e.message))
  await page.goto(origin + '/')
  await page.waitForFunction(() => window.turnstile)
  return page
}
async function post(page, text, proofOK = true) {
  await page.fill('form input', text)
  const response = page.waitForResponse(r => r.url() === origin + '/api/post')
  response.catch(() => {})
  await page.click('#send')
  await page.waitForFunction(() => window.__cb)
  await page.evaluate(ok => window.__cb(ok ? 'e2e-ok' : 'e2e-bad'), proofOK)
  const res = await response
  await page.evaluate(() => { window.__cb = null })
  return res.status()
}

;(async () => {
  try {
    const dx = spawnSync(wrangler, ['d1', 'execute', 'kodama-town-e2e', '--local', '--persist-to', persist, '--config', cfg, '--file', path.join(__dirname, 'schema.sql')], {env, encoding: 'utf8'})
    assert.equal(dx.status, 0, dx.stdout + dx.stderr)
    dev = spawn(wrangler, ['dev', '--local', '--port', String(port), '--persist-to', persist, '--config', cfg,
      '--var', 'IP_SALT:' + rand(), '--var', 'TYPESAFE_API_KEY:e2e', '--var', 'TURNSTILE_SECRET:e2e',
      '--var', 'ADMIN_KEY:' + admin, '--var', 'PATROL_KEY:' + patrol], {env, stdio: ['ignore', 'pipe', 'pipe']})
    let log = ''
    dev.stdout.on('data', d => log += d); dev.stderr.on('data', d => log += d)
    for (let i = 0; ; i++) {
      if (/Ready on/.test(log)) break
      if (i > 120) throw Error('wrangler dev が起動しない\n' + log)
      await new Promise(r => setTimeout(r, 250))
    }
    const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || (process.platform === 'darwin' ? 'chrome' : undefined)})
    try {
      for (const width of [390, 1366]) {
        const tag = '幅' + width
        const text = '小さな本屋さん' + width
        await freshMinute()
        const a = await newViewer(browser, width)
        // 1 投稿 → 画面に自分の声が出る
        assert.equal(await post(a, text), 200)
        await a.waitForSelector('.latest')
        assert.match(await a.innerText('.latest'), new RegExp(text))
        // 2 再読み込みしても残り、「自分の声」と分かる（実D1から取得）
        await a.reload(); await a.waitForFunction(() => window.turnstile)
        await a.waitForSelector('.bubble.mine')
        assert.match(await a.innerText('.bubble.mine'), new RegExp(text))
        // 3 同じ答えの重複は409で、1件のまま
        assert.equal(await post(a, text), 409)
        // 4 手前の判定（電話番号）と、Jevの低評価、Turnstile失敗は保存されない
        // 画面側にも同じ連絡先フィルタがあり、電話番号は送信前に止まる（Workerには届かない）
        await a.fill('form input', '連絡は090-1234-5678まで')
        await a.click('#send')
        await a.waitForSelector('#hint.error')
        assert.match(await a.innerText('#hint'), /連絡先/)
        // Worker側も単独で拒否する（画面を通さず直接）
        const today = Math.floor((Date.now() + 32400000) / 86400000)
        assert.equal((await api('post', {day: today, token: crypto.randomUUID(), question: '', comment: '連絡は090-1234-5678まで', proof: 'e2e-ok'}))[0], 422)
        assert.equal(await post(a, '全品半額の広告です' + width), 422)
        assert.equal(await post(a, 'そっけない答え' + width), 422)
        // 同じ接続元から1分に5件目は止まる（429）。quota表だけ空にして続ける
        assert.equal(await post(a, '別の本屋さん' + width, false), 429)
        sql('DELETE FROM quota')
        assert.equal(await post(a, '別の本屋さん' + width, false), 403)
        // 5 別のブラウザ（別の識別子）には他人の声として見え、いいねと通報ができる
        const b = await newViewer(browser, width)
        await b.waitForFunction(t => entries.some(p => p.text === t), text)
        const id = (await api('admin', {action: 'list'}, admin))[1].rows.find(r => r.text === text).id
        await b.evaluate(t => show(entries.findIndex(p => p.text === t), 'e2e'), text)
        assert.equal(await b.isVisible('#flag'), true)
        await b.click('#heart')
        await b.waitForFunction(() => document.querySelector('#heart').getAttribute('aria-pressed') === 'true')
        let row = (await api('admin', {action: 'list'}, admin))[1].rows.find(r => r.id === id)
        assert.equal(row.likes, 1)
        await b.click('#report')
        await b.waitForSelector('#hint')
        row = (await api('admin', {action: 'list'}, patrol))[1].rows.find(r => r.id === id)
        assert.ok(row.reasons)
        // 6 管理室が隠すと、両方の画面から消える
        assert.equal((await api('admin', {action: 'hide', id}, admin))[0], 200)
        await a.reload(); await b.reload()
        for (const p of [a, b]) {
          await p.waitForFunction(() => window.turnstile)
          assert.equal(await p.locator('.bubble', {hasText: text}).count(), 0)
        }
        assert.equal((await api('admin', {action: 'restore', id}, admin))[0], 200)
        assert.deepEqual(a.errors.concat(b.errors), [])
        // 7 時事の問いの日の作例：印が出て、本物が増えるほど引っ込み、5件でなくなる
        const samples = ['作例その一です', '作例その二です', '作例その三です', '作例その四です', '作例その五です']
        sql('DELETE FROM posts')
        sql("INSERT INTO topics(day,question,source) VALUES(" + today + ",'今日の話題を見て思い出したことは？','https://example.org')")
        assert.equal((await api('admin', {action: 'examples', day: today, texts: samples}, admin))[0], 200)
        const count = () => a.evaluate(() => entries.filter(p => !p.at).length)
        const open = async () => { await a.reload(); await a.waitForFunction(() => window.turnstile); await a.waitForFunction(() => topic) }
        await open()
        assert.equal(await count(), 5)
        await a.waitForSelector('.bubble.sample:visible')
        assert.match(await a.locator('.bubble.sample:visible').first().innerText(), /作例/)
        await a.screenshot({path: path.join(process.env.SHOT_DIR || persist, 'examples' + width + '.png')})
        await a.evaluate(() => show(entries.findIndex(p => !p.at), 'e2e'))
        assert.equal(await a.isVisible('#heart'), false)
        assert.equal(await a.isVisible('#flag'), false)
        for (let n = 1; n <= 5; n++) {
          const now = Date.now()
          sql("INSERT INTO posts(day,text,norm,author,at,expiry) VALUES(" + today + ",'本物" + n + "','n" + n + "','x'," + now + ',' + (now + 10800000) + ')')
          if (n === 1 || n === 5) { await open(); await a.waitForFunction(k => state.posts.length === k, n); assert.equal(await count(), 5 - n) }
        }
        // 8 日常の問いの日でも、管理者が入れた作例が画面に出る
        sql('DELETE FROM posts'); sql('DELETE FROM topics'); sql('DELETE FROM examples')
        assert.equal((await api('admin', {action: 'examples', day: today, texts: ['手で入れた作例です']}, admin))[0], 200)
        await a.reload(); await a.waitForFunction(() => window.turnstile)
        await a.waitForFunction(() => entries.length === 1 && entries[0].text === '手で入れた作例です')
        console.log(tag, 'PASS')
        await a.context().close(); await b.context().close()
        // 次の幅のため掃除
        for (const t of ['posts', 'quota', 'reports', 'hearts', 'decisions', 'examples', 'topics']) sql('DELETE FROM ' + t)
      }
    } finally { await browser.close() }
    console.log('e2e PASS')
  } finally {
    dev?.kill('SIGTERM')
    fs.rmSync(persist, {recursive: true, force: true})
  }
})().catch(e => { console.error(e); process.exitCode = 1 })
