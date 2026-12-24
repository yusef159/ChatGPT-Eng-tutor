import assert from 'node:assert/strict'
import { test } from 'node:test'
import { supabaseStore } from '../server/store.js'

test('configured Supabase SDK can read lessons and dashboard schema', async () => {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TZ } = process.env
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || SUPABASE_SERVICE_ROLE_KEY.startsWith('replace-')) {
    throw new Error('Set SUPABASE_URL and the backend-only service key in .env to run this test.')
  }
  const store = supabaseStore(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TZ)
  const [official, diagnostics, settings, reviews, earned] = await Promise.all([
    store.lessons(false), store.lessons(true), store.settings(), store.reviews(), store.earned(),
  ])
  assert.ok(official.rows.every(row => !row.test))
  assert.ok(diagnostics.rows.every(row => row.test))
  assert.ok(settings.dailyGoal > 0)
  assert.ok(Array.isArray(reviews))
  assert.ok(earned instanceof Map)
})
