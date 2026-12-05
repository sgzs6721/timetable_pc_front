import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import test from 'node:test'
import { typescriptLoader } from './load-typescript.mjs'

function fixture(total, keys) {
  const root = resolve(import.meta.dirname, '../src')
  const calls = []
  const load = typescriptLoader({ [resolve(root, 'api/biz.ts')]: {
    getJson: (path, query) => new Promise((ok, fail) => calls.push({ path, query, ok, fail })),
  } })
  return { feed: load(resolve(root, 'pages/student-check-feed.ts')).createStudentCheckFeed(8, 32, total, keys), calls }
}

test('筛选后按同一快照加载，每页 20 条，续页失败保留已有明细', async () => {
  const { feed, calls } = fixture(21, '31,32')
  const first = feed.load()
  await feed.load()
  assert.equal(calls.length, 1)
  assert.equal(calls[0].path, '/consumptions/course-history-page')
  assert.deepEqual(calls[0].query, { studentId: 8, page: 1, groupKeys: '31,32', throughId: 32 })
  calls[0].ok(Array.from({ length: 20 }, (_, i) => ({ id: 32 - i })))
  await first
  const next = feed.load()
  assert.equal(calls[1].query.page, 2)
  calls[1].fail(new Error('offline'))
  await next
  assert.equal(feed.snapshot().rows.length, 20)
  const retry = feed.load()
  calls[2].ok([{ id: 1 }])
  await retry
  assert.equal(feed.snapshot().rows.length, 21)
  await feed.load()
  assert.equal(calls.length, 3)
})

test('没有记录时不查询明细，快照数量变化后要求重新加载总览', async () => {
  const empty = fixture(0)
  await empty.feed.load()
  assert.equal(empty.calls.length, 0)
  const { feed, calls } = fixture(3)
  const first = feed.load()
  calls[0].ok([{ id: 3 }])
  await first
  assert.equal(feed.snapshot().error, 'changed')
  assert.equal(feed.snapshot().rows.length, 0)
})
