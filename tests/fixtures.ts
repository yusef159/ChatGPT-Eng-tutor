import { defaults } from '../shared/types.js'
import type { Award, Lesson, Review, Settings } from '../shared/types.js'
import type { Store } from '../server/store.js'
import { lesson } from '../server/normalize.js'

export function fixture(date: string, overrides: Record<string, unknown> = {}): Lesson {
  return lesson({
    id: `lesson-${date}`, created_at: `${date}T08:00:00Z`, lesson_date: date,
    topic: 'Planning a weekend away', duration_minutes: 12, grammar_score: 78, pronunciation_score: null, fluency_score: 74,
    grammar_mistakes: [{ original: 'I went to the Spain.', corrected: 'I went to Spain.', category: 'Articles' }],
    pronunciation_feedback: ['Pronunciation was unavailable for this transcript.'],
    fluency_feedback: [{ type: 'False start', observation: 'A false start was recorded during the introduction.' }],
    new_vocabulary: [{ expression: 'make plans', meaning: 'arrange a future activity', example: 'Let’s make plans for Saturday.' }],
    next_lesson_focus: ['Practice complete clauses when giving an opinion.'],
    summary: 'Talked about weekend activities and making plans.', rubric_version: 'practice-v1', evidence_source: 'Live transcript', is_test: false,
    ...overrides,
  })
}
export const testingPassword = 'test-only-dashboard-password'
export const testNow = () => new Date('2026-12-24T10:00:00Z')
export const practiceRows = [
  fixture('2026-12-21', { grammar_score: 70, pronunciation_score: 71 }),
  fixture('2026-12-22', { grammar_score: 76, pronunciation_score: 74 }),
  fixture('2026-12-23', { topic: 'Talking about travel', grammar_score: 81, pronunciation_score: 77 }),
  fixture('2026-12-24', { topic: 'Describing a favorite place', grammar_score: 83, pronunciation_score: 80, duration_minutes: 16 }),
  fixture('2026-12-24', { id: 'test-diagnostic', topic: 'Diagnostics fixture', grammar_score: 100, is_test: true }),
]
export function memoryStore(rows = practiceRows, prefs: Partial<Settings> = {}): Store {
  let configuration = { ...defaults, ...prefs }
  const reviewLog = new Map<string, Review>()
  const earnedAwards = new Map<string, string>()
  return {
    async lessons(test) { return { rows: rows.filter(row => row.test === test), syncedAt: testNow().toISOString() } },
    async refresh() {},
    async settings() { return configuration },
    async updateSettings(patch) { configuration = { ...configuration, ...patch }; return configuration },
    async reviews() { return [...reviewLog.values()] },
    async recordReview(review) {
      const key = `${review.kind}:${review.resource}:${review.day}`
      reviewLog.set(key, { ...review, completed: review.completed || !!reviewLog.get(key)?.completed })
    },
    async earned() { return new Map(earnedAwards) },
    async saveAwards(awards: Award[]) {
      return awards.flatMap(item => {
        if (!item.earned || earnedAwards.has(item.id)) return []
        earnedAwards.set(item.id, item.earned)
        return [item.id]
      })
    },
  }
}
