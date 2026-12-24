import { createClient } from '@supabase/supabase-js'
import { defaults } from '../shared/types.js'
import type { Award, Lesson, Review, Settings } from '../shared/types.js'
import { lesson } from './normalize.js'

export interface Store {
  lessons(test: boolean): Promise<{ rows: Lesson[]; syncedAt: string }>
  refresh(): Promise<void>
  settings(): Promise<Settings>
  updateSettings(patch: Partial<Settings>): Promise<Settings>
  reviews(): Promise<Review[]>
  recordReview(review: Review): Promise<void>
  earned(): Promise<Map<string, string>>
  saveAwards(awards: Award[]): Promise<string[]>
}
const person = 'owner'
const batch = 500
export function supabaseStore(url: string, key: string, timezone = defaults.timezone): Store {
  const db = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(15_000) }) },
  })
  type Snapshot = Awaited<ReturnType<Store['lessons']>>
  const cache = new Map<boolean, { expires: number; promise: Promise<Snapshot> }>()
  const base = { ...defaults, timezone }
  async function all<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
    const items: T[] = []
    for (let offset = 0; ; offset += batch) {
      const { data, error } = await read(offset, offset + batch - 1)
      if (error || !data) throw new Error('Database read failed')
      items.push(...data)
      if (data.length < batch) return items
    }
  }
  async function load(test: boolean): Promise<Snapshot> {
    const rows: Lesson[] = []
    let cursor: string | undefined
    for (;;) {
      let query = db.from('learning_sessions').select('id,created_at,lesson_date,topic,duration_minutes,grammar_score,pronunciation_score,fluency_score,grammar_mistakes,pronunciation_feedback,fluency_feedback,new_vocabulary,summary,next_lesson_focus,evidence_source,rubric_version,assessment_notes,is_test').eq('is_test', test).order('id').limit(batch)
      if (cursor) query = query.gt('id', cursor)
      const { data, error } = await query
      if (error || !data) throw new Error('Lesson read failed')
      rows.push(...data.map(lesson))
      if (data.length < batch) return { rows, syncedAt: new Date().toISOString() }
      cursor = data.at(-1)?.id
    }
  }
  const store: Store = {
    lessons(test) {
      const existing = cache.get(test)
      if (existing && existing.expires > Date.now()) return existing.promise
      const promise = load(test).catch(error => {
        if (cache.get(test)?.promise === promise) cache.delete(test)
        throw error
      })
      cache.set(test, { expires: Date.now() + 45_000, promise })
      return promise
    },
    async refresh() {
      cache.clear()
      await store.lessons(false)
    },
    async settings() {
      const { data, error } = await db.from('coach_settings').select('preferences').eq('owner_id', person).maybeSingle()
      if (error) throw new Error('Settings read failed')
      return { ...base, ...data?.preferences }
    },
    async updateSettings(patch) {
      const { data, error } = await db.rpc('coach_patch_settings', { profile: person, patch })
      if (error) throw new Error('Settings update failed')
      return { ...base, ...data }
    },
    async reviews() {
      const vocabulary = all((lo, hi) => db.from('coach_vocabulary_reviews').select('resource,day,status,recorded_at,completed').eq('owner_id', person).order('day').order('resource').range(lo, hi))
      const activity = all((lo, hi) => db.from('coach_weekly_activity').select('resource,day,kind,recorded_at').eq('owner_id', person).order('day').order('kind').order('resource').range(lo, hi))
      const [words, practice] = await Promise.all([vocabulary, activity])
      return [
        ...words.map(row => ({ ...row, kind: 'vocabulary' as const, status: row.status as Review['status'] })),
        ...practice.map(row => ({ ...row, kind: row.kind as 'grammar' | 'pronunciation', status: null, completed: true })),
      ]
    },
    async recordReview({ resource, kind, status, day, completed }) {
      const base = { owner_id: person, resource, day }
      const { error } = kind === 'vocabulary'
        ? await db.rpc('coach_record_vocabulary', { profile: person, item: resource, review_day: day, next_status: status, did_review: completed })
        : await db.from('coach_weekly_activity').upsert({ ...base, kind }, { onConflict: 'owner_id,kind,resource,day', ignoreDuplicates: true })
      if (error) throw new Error('Review write failed')
    },
    async earned() {
      const data = await all((lo, hi) => db.from('coach_achievements').select('achievement,earned_on').eq('owner_id', person).order('achievement').range(lo, hi))
      return new Map(data.map(row => [row.achievement, row.earned_on]))
    },
    async saveAwards(earned) {
      const records = earned.flatMap(row => row.earned ? [{ owner_id: person, achievement: row.id, earned_on: row.earned }] : [])
      if (!records.length) return []
      const { data, error } = await db.from('coach_achievements').upsert(records, { onConflict: 'owner_id,achievement', ignoreDuplicates: true }).select('achievement')
      if (error) throw new Error('Achievement write failed')
      return data.map(row => row.achievement)
    },
  }
  return store
}
