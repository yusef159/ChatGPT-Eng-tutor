import assert from 'node:assert/strict'
import { test } from 'node:test'
import { distance, localDay, monday, nextMidnight, shiftDay, validDay } from '../shared/dates.js'
import { activity, awards, challengeWeek, newestRubric, official, previous, scores, skillAnalytics, streak, trend, words } from '../server/analytics.js'
import { feedback, vocabulary } from '../server/normalize.js'
import { fixture, practiceRows } from './fixtures.js'

test('normalizes wrapped, mixed and missing JSONB fields without filling gaps', () => {
  const [text, grammar, pronunciation, count] = feedback({ items: ['Just an observation', { incorrect: 'They is here', correction: 'They are here' }, { word: 'clear', practice: 'Repeat once' }, { filler: 'um', count: 0 }, null, {}] }, 'sample')
  assert.equal(text.observation, 'Just an observation')
  assert.equal(grammar.corrected, 'They are here')
  assert.equal(grammar.observation, null)
  assert.equal(pronunciation.word, 'clear')
  assert.equal(count.count, 0)
  assert.equal(feedback(null, 'sample').length, 0)
  assert.deepEqual(feedback({ filler_words: ['um'], hesitations: ['Before answering'], repetitions: [{ note: 'Repeated the opening', count: 2 }] }, 'sample').map(item => [item.category, item.word, item.observation, item.count]), [
    ['Filler words', 'um', null, null], ['Hesitation', null, 'Before answering', null], ['Repetition', null, 'Repeated the opening', 2],
  ])
  assert.deepEqual(vocabulary({ words: ['serenity', { phrase: 'take an exam', definition: 'sit an exam' }] }).map(item => item.term), ['serenity', 'take an exam'])
})
test('excludes tests and future dates; separates score rubrics and null assessments', () => {
  const all = official([...practiceRows, fixture('2026-12-25')], '2026-12-24')
  assert.equal(all.length, 4)
  const rows = [fixture('2026-12-20', { grammar_score: 0, pronunciation_score: null }), fixture('2026-12-21', { grammar_score: 100, rubric_version: 'old' })]
  assert.equal(newestRubric(rows), 'old')
  assert.deepEqual(scores(rows, 'practice-v1'), { grammar: 0, pronunciation: null, fluency: 74 })
  assert.deepEqual(previous({ from: '2026-01-01', to: '2026-01-07' }), { from: '2025-12-25', to: '2025-12-31' })
  assert.equal(previous({}), null)
  assert.equal(trend(rows, 'practice-v1', { from: '2026-12-01', to: '2026-12-31' }).trend.length, 31)
  assert.equal(trend(rows, 'practice-v1', { from: '2026-10-01', to: '2026-12-31' }).bucket, 'Weekly')
  assert.equal(trend(rows, 'practice-v1', { from: '2026-01-01', to: '2026-12-31' }).bucket, 'Monthly')
})
test('counts recorded skill observations and identifies recurring grammar without inventing scores', () => {
  const rows = practiceRows.filter(row => !row.test)
  const grammar = skillAnalytics(rows, 'grammar', {})
  assert.equal(grammar.categories[0].count, 4)
  assert.equal(grammar.recurring[0].days.length, 4)
  assert.equal(skillAnalytics(rows, 'pronunciation', {}).items[0].word, null)
  assert.equal(skillAnalytics(rows, 'fluency', {}).categories[0].label, 'False start')
  assert.equal(skillAnalytics(rows, 'fluency', {}).items[0].count, null)
  assert.equal(skillAnalytics([fixture('2026-12-20')], 'pronunciation', {}).trend.length, 0)
})
test('preserves vocabulary meanings, examples, dates and related lessons during deduplication', () => {
  const rows = [
    fixture('2026-12-21', { new_vocabulary: [{ expression: 'bank', meaning: 'financial firm' }, { word: 'bank', definition: 'edge of a river' }] }),
    fixture('2026-12-22', { new_vocabulary: [{ word: 'Bank', definition: 'financial firm', example: 'I called the bank.' }] }),
  ]
  const result = words(rows, [])
  assert.equal(result.length, 2)
  assert.equal(result[0].occurrences, 2)
  assert.equal(result[0].first, '2026-12-21')
  assert.equal(result[0].lessons.length, 2)
  assert.deepEqual(result[0].examples, ['I called the bank.'])
})
test('sums same-day minutes, counts one streak day and resets only after a complete missed day', () => {
  const rows = [fixture('2026-12-21'), fixture('2026-12-22'), fixture('2026-12-22', { id: 'second' })]
  assert.deepEqual(activity(rows, 20).get('2026-12-22'), { date: '2026-12-22', minutes: 24, lessons: 2, goalMet: true })
  assert.equal(streak(rows, '2026-12-22', 20).current, 2)
  assert.equal(streak(rows, '2026-12-23', 20).current, 2)
  assert.equal(streak(rows, '2026-12-24', 20).current, 0)
  assert.equal(streak(rows, '2026-12-24', 20).longest, 2)
  assert.equal(streak(rows, '2026-12-24', 20).days, 2)
})
test('uses Jerusalem calendar boundaries, including daylight-saving changes', () => {
  assert.equal(localDay(new Date('2026-12-23T21:59:59Z'), 'Asia/Jerusalem'), '2026-12-23')
  assert.equal(localDay(new Date('2026-12-23T22:00:00Z'), 'Asia/Jerusalem'), '2026-12-24')
  assert.equal(localDay(new Date('2026-07-01T21:00:00Z'), 'Asia/Jerusalem'), '2026-07-02')
  assert.equal(new Date(nextMidnight('2026-07-01', 'Asia/Jerusalem')).toISOString(), '2026-07-01T21:00:00.000Z')
  assert.equal(monday('2026-12-27'), '2026-12-21')
  assert.equal(shiftDay('2024-02-29', 1), '2024-03-01')
  assert.equal(distance('2024-02-28', '2024-03-01'), 2)
  assert.equal(validDay('2026-02-29'), false)
})
test('awards thresholds on the correct lesson day and requires compatible personal-best scores', () => {
  const rows = practiceRows.filter(row => !row.test)
  const unlocked = awards(rows, new Map())
  assert.equal(unlocked.find(item => item.id === 'streak-3')?.earned, '2026-12-23')
  assert.equal(unlocked.find(item => item.id === 'time-1')?.earned, null)
  assert.equal(unlocked.find(item => item.id === 'best-grammar')?.earned, '2026-12-22')
  const otherRubric = fixture('2026-12-22', { rubric_version: 'different', grammar_score: 100 })
  assert.equal(awards([rows[0], otherRubric], new Map()).find(item => item.id === 'best-grammar')?.earned, null)
  assert.equal(awards([], new Map([['first-lesson', '2026-01-01']]))[0].earned, '2026-01-01')
})
test('weekly targets count distinct days and completed reviews only within the current week', () => {
  const rows = [...practiceRows.filter(row => !row.test), fixture('2026-12-24', { id: 'second' })]
  const review = { kind: 'vocabulary' as const, resource: 'word', day: '2026-12-24', status: 'learning' as const, recorded_at: '2026-12-24T12:00:00Z', completed: true }
  const week = challengeWeek(rows, [review, review, { ...review, resource: 'previous', day: '2026-12-20' }, { ...review, resource: 'status-only', completed: false }], '2026-12-24')
  assert.equal(week.from, '2026-12-21')
  assert.equal(week.to, '2026-12-27')
  assert.equal(week.challenges.find(item => item.id === 'lessons')?.progress, 5)
  assert.equal(week.challenges.find(item => item.id === 'days')?.progress, 4)
  assert.equal(week.challenges.find(item => item.id === 'vocabulary')?.progress, 1)
})
