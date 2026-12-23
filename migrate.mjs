// 既存DBへ、後から足した列を足す。CREATE TABLE IF NOT EXISTS は既存の表に列を足さない。
// 何度実行してもよい。足りない列だけ ALTER TABLE ADD COLUMN する。
import {readFileSync} from 'node:fs'

export const schemaSql = () => readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')

// schema.sql の topics 定義と揃える。列を足したらここにも書く
export const topicColumns = [
  ['summary', 'TEXT'],
  ['outlet', 'TEXT'],
]

export function missingTopicAlters(columnNames) {
  const have = new Set(columnNames)
  return topicColumns.filter(([name]) => !have.has(name)).map(([name, type]) =>
    'ALTER TABLE topics ADD COLUMN ' + name + ' ' + type)
}

export function d1Results(stdout) {
  const text = String(stdout)
  const start = text.indexOf('[')
  if (start < 0) throw Error('D1の応答を読み取れませんでした\n' + text)
  const data = JSON.parse(text.slice(start))
  const block = Array.isArray(data) ? data[0] : data
  if (!block?.success) throw Error('D1の照会に失敗しました\n' + text)
  return block.results || []
}

export function applySchema(db, sql = schemaSql()) {
  db.exec(sql)
  const names = db.prepare('PRAGMA table_info(topics)').all().map(c => c.name)
  if (!names.length) throw Error('topics 表がありません')
  for (const alter of missingTopicAlters(names)) db.exec(alter)
}
