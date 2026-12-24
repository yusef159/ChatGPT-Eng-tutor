import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { supabaseStore } from '../server/store.js'

test('Supabase SDK sends the scoped lesson query, follows the cursor, caches and refreshes', async t => {
  let calls = 0
  let unavailable = false
  const server = createServer((req, res) => {
    calls++
    const url = new URL(req.url ?? '/', 'http://localhost')
    assert.equal(url.pathname, '/rest/v1/learning_sessions')
    assert.equal(req.headers.apikey, 'test-service-key-for-http-fixture')
    assert.match(url.searchParams.get('is_test') ?? '', /^eq\.(false|true)$/)
    res.setHeader('Content-Type', 'application/json')
    if (unavailable) { res.statusCode = 503; res.end('{}'); return }
    const count = url.searchParams.has('id') ? 1 : 500
    const cursor = url.searchParams.get('id')
    if (cursor) assert.equal(cursor, 'gt.fixture-499')
    res.end(JSON.stringify(Array.from({ length: count }, (_, i) => ({
      id: `fixture-${cursor ? 500 : i}`, lesson_date: '2026-12-24', duration_minutes: 10, fluency_score: 80,
      is_test: url.searchParams.get('is_test') === 'eq.true',
    }))))
  })
  server.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const store = supabaseStore(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, 'test-service-key-for-http-fixture')
  const [first, parallel] = await Promise.all([store.lessons(false), store.lessons(false)])
  assert.equal(first.rows.length, 501)
  assert.strictEqual(first, parallel)
  assert.equal(first.rows[500].scores.grammar, null)
  assert.equal(calls, 2)
  assert.ok((await store.lessons(true)).rows.every(row => row.test))
  assert.equal(calls, 4)
  unavailable = true
  await assert.rejects(store.refresh(), /Lesson read failed/)
  unavailable = false
  assert.equal((await store.lessons(false)).rows.length, 501)
})
