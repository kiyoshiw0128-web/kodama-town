import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync, lstatSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import worker from './worker.mjs'

const name = 'kodama-town-staging'
const cloud = process.argv[2] === '--cloud'
if (process.argv.length !== (cloud ? 3 : 2)) throw Error('引数は省略するか --cloud を指定してください')
const folder = join(homedir(), '.config', name)
const db = new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
const schema = "SELECT type,name,sql FROM sqlite_master WHERE name IN ('active','decisions','hearts','posts','quota','reports','topics') ORDER BY name"
const expected = db.prepare(schema).all()
assert.equal(expected.length, 7)

const selects = []
const admin = crypto.randomUUID()
const env = {ADMIN_KEY:admin, DB:{
  prepare(sql) {
    assert.ok(/^SELECT\s/i.test(sql) && !sql.includes(';'))
    const statement = db.prepare(sql)
    return {bind(...params){
      const rows = statement.all(...params)
      const query = statement.expandedSQL
      assert.ok(!query.includes(';') && !query.includes('?'))
      selects.push('SELECT count(*) AS n FROM (' + query + ')')
      return {first:()=>rows[0], all:()=>({results:rows})}
    }}
  }
}}
const origin = 'https://example.org'
async function read(url, values, key='') {
  const body = JSON.stringify(values)
  const response = await worker.fetch(new Request(origin+'/api/'+url, {
    method:'POST', body, headers:{Origin:origin, 'Content-Type':'application/json',
      'Content-Length':String(Buffer.byteLength(body)), Authorization:'Bearer '+key}
  }),env)
  assert.equal(response.status,200)
  return response.json()
}
const day = Math.floor((Date.now()+32400000)/86400000)
const feed = await read('feed',{day,token:crypto.randomUUID()})
const management = await read('admin',{action:'list'},admin)
assert.deepEqual(feed.posts,[])
assert.deepEqual(management.rows,[])
assert.deepEqual(management.topics,[])
assert.equal(selects.length,4)
for(const query of selects) assert.equal(db.prepare(query).get().n,0)
db.close()
console.log('PASS 町と管理室の読み取り4件（ローカル）')

function run(...args) {
  const result = spawnSync(process.env.WRANGLER_BIN || 'wrangler', [...args,'--json'],{
    cwd:folder,encoding:'utf8',timeout:30000,
    env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true',
      WRANGLER_LOG_PATH:join(folder,'log')}
  })
  if(result.status!==0) throw Error('Wranglerの実行に失敗しました。接続先とログイン状態を確認してください。')
  try{return JSON.parse(result.stdout)}catch{throw Error('Cloudflareの応答を確認できませんでした。')}
}

if(cloud) {
  const dir=lstatSync(folder)
  assert.ok(dir.isDirectory() && !(dir.mode & 0o077))
  const widgetFile=join(folder,'turnstile.json')
  const mode=lstatSync(widgetFile)
  assert.ok(mode.isFile() && !(mode.mode & 0o077))
  const {sitekey}=JSON.parse(readFileSync(widgetFile,'utf8'))
  const id=readFileSync(join(folder,'d1-id'),'utf8').trim()
  assert.match(id,/^[a-f0-9-]{36}$/i)
  const widgets=run('turnstile','widget','list').filter(w=>w.name===name)
  assert.ok(widgets.length===1 && widgets[0].sitekey===sitekey && widgets[0].mode==='managed')
  assert.deepEqual(widgets[0].domains,['localhost'])
  console.log('PASS Turnstile 検証用ホストとサイトキー')
  const matches=run('d1','list').filter(d=>d.name===name)
  assert.ok(matches.length===1 && matches[0].uuid===id)
  const result=run('d1','execute',name,'--remote','--command',[schema,'PRAGMA foreign_key_check',...selects].join(';\n'))
  assert.ok(result.length===6 && result.every(r=>r.success))
  assert.deepEqual(result[0].results,JSON.parse(JSON.stringify(expected)))
  assert.equal(result[1].results.length,0)
  for(const r of result.slice(2)) assert.ok(Number.isSafeInteger(r.results[0].n))
  console.log('PASS 検証用D1の6表・索引・外部キー・町と管理室の集計4件（本文の取得なし）')
}

