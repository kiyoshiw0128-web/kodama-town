// 本番（一般公開）へのデプロイ。wrangler にログイン済みの端末で実行する。何度実行してもよい。
//   node deploy.mjs            … 準備と公開
//   node deploy.mjs --dry-run  … 何をするかだけ表示（Cloudflare には何もしない）
// 鍵や識別子は ~/.config/kodama-town-prod/ に置き、画面にもリポジトリにも出さない。
// 必要に応じてこのフォルダに置くもの（本人が用意する）:
//   turnstile.json   {"sitekey":"…","secret":"…"}  本番用Turnstileウィジェット（ホスト名は公開URL）
//   typesafe-key     TypeSafe（Jev）のAPIキー1行
// どちらかがなければ、町は表示できるが投稿は受け付けない（403）。そのまま公開してよい。
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import {d1Results, missingTopicAlters} from './migrate.mjs'

const dry = process.argv.includes('--dry-run')
const wrangler = process.env.WRANGLER_BIN || 'wrangler'
const here = path.dirname(new URL(import.meta.url).pathname)
const conf = process.env.KODAMA_PROD_DIR || path.join(os.homedir(), '.config', 'kodama-town-prod')
const NAME = 'kodama-town'
const log = s => console.log((dry ? '[dry-run] ' : '') + s)

function cf(args, input) {
  if (dry) { log('wrangler ' + args.join(' ')); return '' }
  const r = spawnSync(wrangler, args, {cwd: here, input, encoding: 'utf8', env: {...process.env, WRANGLER_SEND_METRICS: 'false'}})
  if (r.status !== 0) throw Error('wrangler ' + args[0] + ' に失敗\n' + r.stdout + r.stderr)
  return r.stdout
}
const file = n => path.join(conf, n)
const read = n => fs.existsSync(file(n)) ? fs.readFileSync(file(n), 'utf8').trim() : ''
function save(n, v) { if (!dry) fs.writeFileSync(file(n), v + '\n', {mode: 0o600}) }

// 1. ログインと保管フォルダ
cf(['whoami'])
if (!dry) fs.mkdirSync(conf, {recursive: true, mode: 0o700})
if (!dry) fs.chmodSync(conf, 0o700)

// 2. D1（初回だけ作成する）
let d1 = read('d1-id')
if (!d1) {
  const out = cf(['d1', 'create', NAME, '--location', 'apac'])
  d1 = dry ? 'DRY-RUN-ID' : (out.match(/"?database_id"?\s*[:=]\s*"([0-9a-f-]{36})"/) || [])[1]
  if (!d1) throw Error('D1の識別子を読み取れませんでした\n' + out)
  save('d1-id', d1)
  log('D1を作成しました')
}

// 3. 設定（識別子を埋めた設定は .dist/ にだけ書く。.dist は git 管理外）
const dist = path.join(here, '.dist')
const base = JSON.parse(fs.readFileSync(path.join(here, 'wrangler.jsonc'), 'utf8'))
const config = {...base, main: '../worker.mjs', assets: {directory: './public'},
  d1_databases: [{binding: 'DB', database_name: NAME, database_id: d1}]}
const turnstile = read('turnstile.json') ? JSON.parse(read('turnstile.json')) : null
let html = fs.readFileSync(path.join(here, 'public/index.html'), 'utf8')
const marker = 'REPLACE_WITH_TURNSTILE_SITE_KEY'
if (html.split(marker).length !== 2) throw Error('index.html の置換欄が1か所ではありません')
if (turnstile) {
  if (!/^[0-9A-Za-z_-]{10,100}$/.test(turnstile.sitekey)) throw Error('turnstile.json の sitekey を確認してください')
  html = html.replace(marker, turnstile.sitekey)
}
if (!dry) {
  fs.rmSync(dist, {recursive: true, force: true})
  fs.mkdirSync(path.join(dist, 'public'), {recursive: true})
  for (const f of fs.readdirSync(path.join(here, 'public'))) fs.copyFileSync(path.join(here, 'public', f), path.join(dist, 'public', f))
  fs.writeFileSync(path.join(dist, 'public/index.html'), html)
  fs.writeFileSync(path.join(dist, 'wrangler.jsonc'), JSON.stringify(config, null, 1))
}
const cfgArg = ['--config', path.join(dist, 'wrangler.jsonc')]
// schema.sql は CREATE … IF NOT EXISTS。足りない表は作る。既存の表への列追加は PRAGMA を見て ALTER する
cf(['d1', 'execute', NAME, '--remote', '--file', path.join(here, 'schema.sql'), ...cfgArg])
if (dry) log('topics の列を確認します')
else {
  const names = d1Results(cf(['d1', 'execute', NAME, '--remote', '--json', '--command', 'PRAGMA table_info(topics)', ...cfgArg])).map(r => r.name)
  if (!names.length) throw Error('topics の列を読み取れませんでした')
  for (const sql of missingTopicAlters(names))
    cf(['d1', 'execute', NAME, '--remote', '--command', sql, ...cfgArg])
}
log('表を確認しました')

// 4. 鍵（初回だけ乱数で作る。値は表示しない）
for (const k of ['ADMIN_KEY', 'PATROL_KEY', 'MODERATOR_KEY', 'NEWS_KEY', 'IP_SALT'])
  if (!read(k)) save(k, crypto.randomBytes(32).toString('base64url'))
const secrets = {}
for (const k of ['ADMIN_KEY', 'PATROL_KEY', 'MODERATOR_KEY', 'NEWS_KEY', 'IP_SALT']) secrets[k] = read(k)
if (turnstile?.secret) secrets.TURNSTILE_SECRET = turnstile.secret
if (read('typesafe-key')) secrets.TYPESAFE_API_KEY = read('typesafe-key')

// 5. 公開（先にWorkerを作ってから秘密情報を入れる。初回は秘密情報なしの数秒だけ投稿が403になる）
const out = cf(['deploy', ...cfgArg])
const tmp = path.join(conf, 'secrets.tmp.json')
try {
  if (!dry) fs.writeFileSync(tmp, JSON.stringify(secrets), {mode: 0o600})
  cf(['secret', 'bulk', tmp, ...cfgArg])
} finally { if (!dry) fs.rmSync(tmp, {force: true}) }
const url = dry ? 'https://kodama-town.<あなたのサブドメイン>.workers.dev' : (out.match(/https:\/\/[^\s]+\.workers\.dev/) || [])[0]
if (url && !dry) save('origin', url)
log('公開しました: ' + (url || '（URLは wrangler の出力を確認）'))
log('投稿の受付: ' + (turnstile && secrets.TYPESAFE_API_KEY ? 'あり' : 'なし（turnstile.json と typesafe-key を置いて再実行すると受付開始）'))
log('管理室: ' + (url || '') + '/admin.html （鍵は ' + file('ADMIN_KEY') + '）')
