import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import test from 'node:test'
import { typescriptLoader } from './load-typescript.mjs'

function fixture() {
  const root = resolve(import.meta.dirname, '../src')
  const calls = []
  const load = typescriptLoader({ [resolve(root, 'api/biz.ts')]: {
    getJson: (path, query) => new Promise((ok, fail) => calls.push({ path, query, ok, fail })),
  } })
  return { feed: load(resolve(root, 'pages/student-check-feed.ts')).createStudentCheckFeed(8), calls }
}

test('浏览按游标取页，失败保留已有行，快速重复触发只请求一次', async () => {
  const { feed, calls } = fixture()
  const first = feed.load('first')
  assert.deepEqual(calls[0].query, { studentId: 8 })
  const original = { id: 10 }
  calls[0].ok({ consumptions: [original], nextBeforeId: 10, financialDetailsHidden: true })
  await first
  const next = feed.load('next')
  await feed.load('next')
  assert.equal(calls.length, 2)
  calls[1].fail(new Error('offline'))
  await next
  assert.equal(feed.snapshot().rows[0], original)
  const retry = feed.load('next')
  assert.deepEqual(calls[2].query, { studentId: 8, beforeId: 10 })
  calls[2].ok({ consumptions: [{ id: 9 }] })
  await retry
  await feed.load('next')
  assert.deepEqual(feed.snapshot().rows.map(row => row.id), [10, 9])
  assert.equal(feed.snapshot().hidden, true)
  assert.equal(feed.snapshot().mode, 'recent')
  assert.deepEqual(calls.map(call => call.path), Array(3).fill('/consumptions/course-history-window'))
})

test('只有显式切换才拉取完整历史，迟到的续页不能覆盖完整总览', async () => {
  const { feed, calls } = fixture()
  const first = feed.load('first')
  calls[0].ok({ consumptions: [{ id: 3 }], nextBeforeId: 3 })
  await first
  const next = feed.load('next')
  const overview = feed.load('overview')
  assert.equal(calls[2].path, '/consumptions/course-tab-bootstrap')
  calls[2].ok({ consumptions: [{ id: 4 }], paymentRecords: [{ id: 2 }] })
  await overview
  calls[1].ok({ consumptions: [{ id: 1 }] })
  await next
  assert.equal(feed.snapshot().mode, 'complete')
  assert.deepEqual(feed.snapshot().rows, [{ id: 4 }])
  assert.deepEqual(feed.snapshot().payments, [{ id: 2 }])
})

test('不满一页时直接使用完整上下文，不重复请求', async () => {
  const { feed, calls } = fixture()
  const first = feed.load('first')
  calls[0].ok({ consumptions: [], paymentRecords: [{ id: 7 }] })
  await first
  await feed.load('next')
  assert.equal(feed.snapshot().mode, 'complete')
  assert.deepEqual(feed.snapshot().payments, [{ id: 7 }])
  assert.equal(calls.length, 1)
})
