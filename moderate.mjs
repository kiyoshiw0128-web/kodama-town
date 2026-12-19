// 定期実行のClaudeが使う見回り。できるのは「未確認の投稿の一覧」「非表示」「確認済み」だけ。
// 鍵は MODERATOR_KEY（管理者鍵とは別）。クラウド環境ではネットワークシークレットとして町のホストに保存し、
// プロキシが Authorization を差し込むので、MODERATOR_KEY を設定しなくてよい（そのときは仮の値を送る）。
// 使い方: TOWN_ORIGIN=https://… node moderate.mjs list | hide <id> | checked <id>
import {pathToFileURL} from 'node:url'

export async function run(args, env, request = fetch) {
  const [command, rawId] = args
  const url = new URL(env.TOWN_ORIGIN || 'invalid:')
  if (url.protocol !== 'https:' || url.origin !== env.TOWN_ORIGIN) throw Error('TOWN_ORIGIN は https:// から始まり末尾スラッシュなしで指定してください')
  const key = env.MODERATOR_KEY || 'set-by-proxy'
  let body
  if (command === 'list') body = {action: 'list'}
  else if (command === 'hide' || command === 'checked') {
    const id = Number(rawId)
    if (!Number.isSafeInteger(id) || id < 1) throw Error('投稿IDを数字で指定してください')
    body = {action: command, id}
  } else throw Error('list、hide <id>、checked <id> のいずれかを指定してください')
  const response = await request(url.origin + '/api/admin', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: {Origin: url.origin, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json'},
    body: JSON.stringify(body)
  })
  if (!response.ok) throw Error('見回りの通信に失敗 ' + response.status + '（件数ゼロとは別）')
  const {rows} = await response.json()
  if (command !== 'list') {
    const row = rows.find(p => p.id === body.id)
    return {done: command, id: body.id, hidden: row ? !!row.hidden : null}
  }
  // 非表示でなく、未確認か、確認後に新しい通報があった投稿だけ
  const queue = rows.filter(p => !p.hidden && (!p.reviewed || p.lastReport > p.reviewed))
    .map(({id, question, text, reasons}) => ({id, question, text, reasons}))
  return {untrustedPosts: queue}
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2), process.env).then(
    r => console.log(JSON.stringify(r)),
    e => { console.error(e.message); process.exit(1) })
}
