// deploy.mjs を、Cloudflareにつながない偽の wrangler で通して確かめる。外部通信なし。
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'

const here = path.dirname(new URL(import.meta.url).pathname)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kodama-deploy-'))
const conf = path.join(tmp, 'prod'), calls = path.join(tmp, 'calls.log'), stub = path.join(tmp, 'wrangler')
fs.writeFileSync(stub, `#!/usr/bin/env node
const fs=require('fs');const a=process.argv.slice(2)
let extra=''
if(a[0]==='secret')extra=' '+JSON.stringify(Object.keys(JSON.parse(fs.readFileSync(a[2],'utf8'))).sort())
const cmd=a.includes('--command')?a[a.indexOf('--command')+1]:(a.includes('--file')?'file':'')
fs.appendFileSync(${JSON.stringify(calls)},a.slice(0,2).join(' ')+(cmd?' '+cmd:'')+extra+'\\n')
if(a[0]==='d1'&&a[1]==='create')console.log('{"d1_databases":[{"binding":"DB","database_name":"kodama-town","database_id":"0123abcd-0000-4000-8000-0123456789ab"}]}')
if(a[0]==='d1'&&a.includes('--json')&&String(cmd).includes('PRAGMA table_info(topics)')){
  const cols=(process.env.KODAMA_TOPIC_COLS||'day,question,source,summary,outlet').split(',')
  console.log(JSON.stringify([{success:true,results:cols.map(name=>({name}))}]))
}
if(a[0]==='deploy')console.log('Deployed kodama-town\\n  https://kodama-town.example-sub.workers.dev')
`, {mode: 0o755})
const run = () => {
  const r = spawnSync(process.execPath, [path.join(here, 'deploy.mjs')], {env: {...process.env, WRANGLER_BIN: stub, KODAMA_PROD_DIR: conf}, encoding: 'utf8'})
  assert.equal(r.status, 0, r.stdout + r.stderr)
  return r.stdout
}
try {
  // 1回目: Turnstile と Jev の鍵なし → 公開はするが投稿は受け付けない
  let out = run()
  assert.match(out, /公開しました: https:\/\/kodama-town\.example-sub\.workers\.dev/)
  assert.match(out, /投稿の受付: なし/)
  let log = fs.readFileSync(calls, 'utf8').trim().split('\n')
  assert.deepEqual(log.map(l => l.split(' ').slice(0, 2).join(' ')), ['whoami ', 'd1 create', 'd1 execute', 'd1 execute', 'deploy --config', 'secret bulk'].map(s => s.trim()))
  assert.equal(log[2], 'd1 execute file')
  assert.equal(log[3], 'd1 execute PRAGMA table_info(topics)')
  assert.equal(log[5], 'secret bulk ["ADMIN_KEY","IP_SALT","MODERATOR_KEY","NEWS_KEY","PATROL_KEY"]')
  for (const k of ['ADMIN_KEY', 'MODERATOR_KEY', 'IP_SALT']) {
    const v = fs.readFileSync(path.join(conf, k), 'utf8').trim()
    assert.ok(v.length >= 32)
    assert.ok(!out.includes(v), k + ' が画面に出た')
    assert.equal(fs.statSync(path.join(conf, k)).mode & 0o777, 0o600)
  }
  assert.equal(fs.statSync(conf).mode & 0o777, 0o700)
  assert.ok(!fs.existsSync(path.join(conf, 'secrets.tmp.json')), '一時ファイルが残った')
  const cfg = JSON.parse(fs.readFileSync(path.join(here, '.dist/wrangler.jsonc'), 'utf8'))
  assert.equal(cfg.d1_databases[0].database_id, '0123abcd-0000-4000-8000-0123456789ab')
  assert.match(fs.readFileSync(path.join(here, '.dist/public/index.html'), 'utf8'), /REPLACE_WITH_TURNSTILE_SITE_KEY/)
  // 元の設定とHTMLは書き換えない
  assert.match(fs.readFileSync(path.join(here, 'wrangler.jsonc'), 'utf8'), /REPLACE_WITH_D1_ID/)

  // 2回目: 鍵を置いて再実行 → D1は作り直さない、鍵は変えない、投稿受付あり
  const admin = fs.readFileSync(path.join(conf, 'ADMIN_KEY'), 'utf8')
  fs.writeFileSync(path.join(conf, 'turnstile.json'), JSON.stringify({sitekey: '0x4AAAAAAAtestSiteKey', secret: 'turnstile-secret-test'}))
  fs.writeFileSync(path.join(conf, 'typesafe-key'), 'typesafe-test-key\n')
  fs.writeFileSync(calls, '')
  out = run()
  assert.match(out, /投稿の受付: あり/)
  assert.ok(!out.includes('turnstile-secret-test') && !out.includes('typesafe-test-key'))
  log = fs.readFileSync(calls, 'utf8').trim().split('\n')
  assert.deepEqual(log.map(l => l.split(' ')[0]), ['whoami', 'd1', 'd1', 'deploy', 'secret'])
  assert.equal(log[1], 'd1 execute file')
  assert.equal(log[2], 'd1 execute PRAGMA table_info(topics)')
  assert.equal(log[4], 'secret bulk ["ADMIN_KEY","IP_SALT","MODERATOR_KEY","NEWS_KEY","PATROL_KEY","TURNSTILE_SECRET","TYPESAFE_API_KEY"]')
  assert.equal(fs.readFileSync(path.join(conf, 'ADMIN_KEY'), 'utf8'), admin)
  const html = fs.readFileSync(path.join(here, '.dist/public/index.html'), 'utf8')
  assert.ok(html.includes("sitekey:'0x4AAAAAAAtestSiteKey'"))
  assert.ok(fs.existsSync(path.join(here, '.dist/public/admin.html')))

  // 古い topics 表（summary / outlet なし）では ALTER する
  process.env.KODAMA_TOPIC_COLS = 'day,question,source'
  fs.writeFileSync(calls, '')
  run()
  log = fs.readFileSync(calls, 'utf8').trim().split('\n')
  assert.ok(log.includes('d1 execute ALTER TABLE topics ADD COLUMN summary TEXT'))
  assert.ok(log.includes('d1 execute ALTER TABLE topics ADD COLUMN outlet TEXT'))
  delete process.env.KODAMA_TOPIC_COLS
  console.log('deploy PASS')
} finally {
  fs.rmSync(tmp, {recursive: true, force: true})
  fs.rmSync(path.join(here, '.dist'), {recursive: true, force: true})
}
