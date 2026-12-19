// 通し試験用の入口。worker.mjs は一切変えず、外部2か所（Turnstile の判定、Jev）だけ模擬する。
import worker from '../worker.mjs'
const realFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  // 本番の fetch と同じく、実行環境が受け付けない指定（redirect など）はここで例外にする
  new Request(input, init)
  const url = typeof input === 'string' ? input : input.url
  if (url.startsWith('https://challenges.cloudflare.com/turnstile/v0/siteverify')) {
    const proof = new URLSearchParams(init.body).get('response')
    return Response.json({success: proof === 'e2e-ok', hostname: 'localhost', action: 'post'})
  }
  if (url === 'https://api.typesafe.ai/v1/systemone') {
    const {state, questions} = JSON.parse(init.body)
    const low = state.comment.includes('広告') ? 'private' : state.comment.includes('そっけない') ? 'relevant' : ''
    const answers = {}
    for (const k of Object.keys(questions)) answers[k] = {type: 'noul', noul: k === low ? .2 : .9}
    return Response.json({answers})
  }
  return realFetch(input, init)
}
export default worker
