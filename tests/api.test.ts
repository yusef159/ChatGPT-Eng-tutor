import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { createApp } from '../server/app.js'
import { memoryStore, testNow } from './fixtures.js'

test('LAN API serves the dashboard without a session and enforces write and diagnostics rules', async t => {
  const store = memoryStore()
  const app = createApp(store, { now: testNow })
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  async function request(path: string, method = 'GET', payload?: unknown, protectedRequest = true, site?: string) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (protectedRequest) headers['X-Coach-Request'] = '1'
    if (site) headers['Sec-Fetch-Site'] = site
    return fetch(base + path, { method, headers, body: payload === undefined ? undefined : JSON.stringify(payload) })
  }
  assert.equal((await request('/healthz')).status, 200)
  const direct = await fetch(base + '/api/dashboard/overview')
  assert.equal(direct.status, 200)
  assert.equal(direct.headers.get('set-cookie'), null)
  assert.equal((await request('/api/settings', 'PATCH', { dailyGoal: 10 }, false)).status, 403)
  assert.equal((await request('/api/settings', 'PATCH', { dailyGoal: 10 }, true, 'cross-site')).status, 403)
  assert.equal((await request('/api/auth/session')).status, 404)
  assert.equal((await request('/api/settings', 'PATCH', { dailyGoal: 0 })).status, 400)
  assert.equal((await request('/api/settings', 'PATCH', { serviceRoleKey: 'x' })).status, 400)
  assert.equal((await request('/api/settings', 'PATCH', { timezone: 'Mars/MountOlympus' })).status, 400)
  assert.equal((await request('/api/sessions?test=true')).status, 403)
  assert.equal((await request('/api/sessions/test-diagnostic')).status, 404)
  assert.equal((await request('/api/settings', 'PATCH', { dailyGoal: 20, diagnostics: true })).status, 200)
  assert.equal((await request('/api/sessions/test-diagnostic')).status, 200)
  assert.equal((await request('/api/sessions?test=true')).status, 200)
  assert.equal((await request('/api/sessions?range=custom&from=2026-02-29&to=2026-03-02')).status, 400)
  const page = await (await request('/api/sessions?from=2026-12-21&to=2026-12-24&sort=oldest&size=1&page=2')).json()
  assert.equal(page.total, 4)
  assert.equal(page.items[0].date, '2026-12-22')
  const filtered = await (await request('/api/sessions?q=travel&min=80&skill=grammar')).json()
  assert.equal(filtered.total, 1)
  const overview = await (await request('/api/dashboard/overview?from=2026-12-24&to=2026-12-24')).json()
  assert.equal(overview.total, 1)
  assert.equal(overview.minutes, 16)
  assert.equal(overview.streak.current, 4)
  assert.equal(overview.changes.grammar, 2)
  const unlocked = await (await request('/api/achievements/sync', 'POST')).json()
  assert.ok(unlocked.some((award: { id: string }) => award.id === 'first-lesson'))
  assert.deepEqual(await (await request('/api/achievements/sync', 'POST')).json(), [])
  const words = await (await request('/api/vocabulary')).json()
  const resource = words.items[0].key
  assert.equal((await request('/api/reviews', 'POST', { kind: 'vocabulary', resource: '0'.repeat(64), status: 'learning', completed: true })).status, 404)
  const practice = async () => (await (await request('/api/challenges')).json()).current.challenges.find((item: { id: string }) => item.id === 'vocabulary').progress
  assert.equal((await request('/api/reviews', 'POST', { kind: 'vocabulary', resource, status: 'mastered', completed: false })).status, 204)
  assert.equal(await practice(), 0)
  assert.equal((await request('/api/reviews', 'POST', { kind: 'vocabulary', resource, status: 'mastered', completed: true })).status, 204)
  assert.equal(await practice(), 1)
  assert.equal((await request('/api/reviews', 'POST', { kind: 'grammar', resource: 'test-diagnostic:grammar:0' })).status, 404)
  assert.equal((await request('/api/activity')).status, 200)
})
