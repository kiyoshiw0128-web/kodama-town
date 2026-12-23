// 古い topics 表に schema.sql を流しても列は増えない。移行後は summary と outlet がある。
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {applySchema, missingTopicAlters, schemaSql} from './migrate.mjs'

const oldTopics = 'CREATE TABLE topics(day INTEGER PRIMARY KEY,question TEXT,source TEXT)'
const columns = db => db.prepare('PRAGMA table_info(topics)').all().map(c => c.name)

{
  const db = new DatabaseSync(':memory:')
  db.exec(oldTopics)
  db.prepare('INSERT INTO topics(day,question,source) VALUES(?,?,?)').run(1, '昔の問い？', 'https://example.org')
  db.exec(schemaSql())
  assert.deepEqual(columns(db), ['day', 'question', 'source'], 'CREATE TABLE IF NOT EXISTS だけでは列は増えない')
  applySchema(db)
  assert.deepEqual(columns(db), ['day', 'question', 'source', 'summary', 'outlet'])
  assert.equal(db.prepare('SELECT question FROM topics WHERE day=1').get().question, '昔の問い？')
  applySchema(db)
  assert.deepEqual(columns(db), ['day', 'question', 'source', 'summary', 'outlet'])
  db.close()
}

{
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE topics(day INTEGER PRIMARY KEY,question TEXT,source TEXT,summary TEXT)')
  applySchema(db)
  assert.deepEqual(columns(db), ['day', 'question', 'source', 'summary', 'outlet'])
  db.close()
}

{
  const db = new DatabaseSync(':memory:')
  applySchema(db)
  assert.deepEqual(columns(db), ['day', 'question', 'source', 'summary', 'outlet'])
  db.close()
}

assert.deepEqual(missingTopicAlters(['day', 'question', 'source']), [
  'ALTER TABLE topics ADD COLUMN summary TEXT',
  'ALTER TABLE topics ADD COLUMN outlet TEXT',
])
assert.deepEqual(missingTopicAlters(['day', 'question', 'source', 'summary', 'outlet']), [])
console.log('migrate PASS')
