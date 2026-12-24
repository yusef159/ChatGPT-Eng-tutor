import { createHash } from 'node:crypto'
import { distance, monday, shiftDay } from '../shared/dates.js'
import { skills } from '../shared/types.js'
import type { Analytics, Award, ChallengeWeek, DateRange, Day, Lesson, LessonCard, LessonRef, Review, ScorePoint, Skill, Streak, Vocabulary } from '../shared/types.js'

export const official = (rows: Lesson[], today: string) => rows.filter(row => !row.test && row.date <= today)
export const within = (day: string, { from, to }: DateRange) => (!from || day >= from) && (!to || day <= to)
export const textKey = (text: string) => text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en')
export const ref = ({ id, date, topic }: Lesson): LessonRef => ({ id, date, topic })
export const card = (row: Lesson): LessonCard => ({ ...ref(row), minutes: row.minutes, scores: row.scores, rubric: row.rubric, test: row.test })
export const minutes = (rows: Lesson[]) => rows.reduce((total, row) => total + (row.minutes ?? 0), 0)
export const mean = (values: (number | null)[]) => {
  const actual = values.filter(value => value !== null)
  return actual.length ? Math.round(actual.reduce((sum, value) => sum + value, 0) / actual.length * 10) / 10 : null
}
export function newestRubric(rows: Lesson[], skill?: Skill): string | null {
  return ordered(rows).reverse().find(row => row.rubric && (skill ? row.scores[skill] !== null : skills.some(key => row.scores[key] !== null)))?.rubric ?? null
}
export function scores(rows: Lesson[], rubric: string | null): Record<Skill, number | null> {
  const compatible = rubric === null ? [] : rows.filter(row => row.rubric === rubric)
  return { grammar: mean(compatible.map(row => row.scores.grammar)), pronunciation: mean(compatible.map(row => row.scores.pronunciation)), fluency: mean(compatible.map(row => row.scores.fluency)) }
}
export function trend(rows: Lesson[], rubric: string | null, range: DateRange, skill?: Skill): { trend: ScorePoint[]; bucket: string } {
  const orderedRows = ordered(rows)
  const from = range.from ?? orderedRows[0]?.date
  const to = range.to ?? orderedRows.at(-1)?.date
  const span = from && to ? distance(from, to) : 0
  const bucket = span <= 35 ? 'Daily' : span <= 120 ? 'Weekly' : 'Monthly'
  const bucketDate = (date: string) => bucket === 'Daily' ? date : bucket === 'Weekly' ? monday(date) : `${date.slice(0, 7)}-01`
  const groups = new Map<string, Lesson[]>()
  if (from && to && span <= 3660) {
    for (let day = from; day <= to; day = shiftDay(day, 1)) groups.set(bucketDate(day), [])
  }
  for (const row of orderedRows) {
    const key = bucketDate(row.date)
    const group = groups.get(key) ?? []
    group.push(row)
    groups.set(key, group)
  }
  const points = Array.from(groups, ([date, group]) => ({ date, ...scores(group, rubric) }))
  return { trend: points.some(point => (skill ? [skill] : skills).some(key => point[key] !== null)) ? points : [], bucket }
}
export function previous(range: DateRange): DateRange | null {
  if (!range.from || !range.to) return null
  const length = distance(range.from, range.to) + 1
  return { from: shiftDay(range.from, -length), to: shiftDay(range.from, -1) }
}
export function ordered(rows: Lesson[]): Lesson[] {
  return rows.toSorted((a, b) => a.date.localeCompare(b.date) || a.created.localeCompare(b.created) || a.id.localeCompare(b.id))
}
export function activity(rows: Lesson[], goal: number): Map<string, Day> {
  const days = new Map<string, Day>()
  for (const row of rows) {
    const day = days.get(row.date) ?? { date: row.date, minutes: 0, lessons: 0, goalMet: false }
    day.minutes += row.minutes ?? 0
    day.lessons++
    day.goalMet = day.minutes >= goal
    days.set(row.date, day)
  }
  return days
}
export function streak(rows: Lesson[], today: string, goal: number): Streak {
  const days = activity(rows, goal)
  const dates = Array.from(days.keys()).sort()
  let run = 0
  let longest = 0
  let last = ''
  for (const date of dates) {
    run = last && shiftDay(last, 1) === date ? run + 1 : 1
    longest = Math.max(longest, run)
    last = date
  }
  const current = last === today || last === shiftDay(today, -1) ? run : 0
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = shiftDay(monday(today), i)
    return days.get(date) ?? { date, minutes: 0, lessons: 0, goalMet: false }
  })
  return { current, longest, days: dates.length, today: days.has(today), milestone: [3, 7, 14, 30, 60, 100, 365].find(n => n > current) ?? null, week, date: today }
}
export const vocabularyKey = (term: string, meaning: string | null) => createHash('sha256').update(JSON.stringify([textKey(term), textKey(meaning ?? '')])).digest('hex')
export function words(rows: Lesson[], reviews: Review[]): Vocabulary[] {
  const items = new Map<string, Vocabulary>()
  const statuses = new Map<string, Review>()
  for (const review of reviews) {
    const previous = statuses.get(review.resource)
    if (review.status && (!previous || review.recorded_at >= previous.recorded_at)) statuses.set(review.resource, review)
  }
  for (const row of ordered(rows)) {
    for (const entry of row.vocabulary) {
      const key = vocabularyKey(entry.term, entry.meaning)
      const item = items.get(key) ?? { ...entry, key, examples: [], first: row.date, lessons: [], occurrences: 0, status: statuses.get(key)?.status ?? 'new' }
      if (entry.example && !item.examples.includes(entry.example)) item.examples.push(entry.example)
      if (!item.lessons.some(lesson => lesson.id === row.id)) item.lessons.push(ref(row))
      item.occurrences++
      items.set(key, item)
    }
  }
  return Array.from(items.values())
}
export function skillAnalytics(rows: Lesson[], skill: Skill, range: DateRange): Analytics {
  const rubric = newestRubric(rows, skill)
  const items = ordered(rows).reverse().flatMap(row => row.feedback[skill].map(item => ({ ...item, lesson: ref(row) })))
  type Group = { label: string; count: number; dates: Map<string, number>; lessons: Set<string> }
  const groups = new Map<string, Group>()
  const recurring = new Map<string, Group>()
  function add(target: typeof groups, label: string, item: typeof items[number]) {
    const key = textKey(label)
    const group = target.get(key) ?? { label, count: 0, dates: new Map(), lessons: new Set() }
    group.count++
    group.dates.set(item.lesson.date, (group.dates.get(item.lesson.date) ?? 0) + 1)
    group.lessons.add(item.lesson.id)
    target.set(key, group)
  }
  for (const item of items) {
    add(groups, item.category ?? 'Uncategorized', item)
    const label = skill === 'grammar' ? item.original ?? item.category : item.word ?? item.category
    if (label) add(recurring, label, item)
  }
  const byCount = (a: { count: number }, b: { count: number }) => b.count - a.count
  return {
    ...trend(rows, rubric, range, skill), rubric, items,
    categories: [...groups.values()].map(({ label, count }) => ({ label, count })).sort(byCount),
    recurring: [...recurring.values()].filter(group => group.lessons.size > 1).map(({ label, count, dates }) => ({
      label, count, days: [...dates].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count })),
    })).sort(byCount),
  }
}
export function awards(rows: Lesson[], persisted: Map<string, string>): Award[] {
  const result: Award[] = []
  const add = (id: string, title: string, group: Award['group'], target: number, progress: number, date: string | null) => {
    result.push({ id, title, group, target, progress, earned: persisted.get(id) ?? date })
  }
  const sorted = ordered(rows)
  const dates = [...new Set(sorted.map(row => row.date))]
  let run = 0
  let last = ''
  const streakDates = new Map<number, string>()
  for (const date of dates) {
    run = last && shiftDay(last, 1) === date ? run + 1 : 1
    if (!streakDates.has(run)) streakDates.set(run, date)
    last = date
  }
  add('first-lesson', 'First lesson', 'lessons', 1, sorted.length, sorted[0]?.date ?? null)
  for (const target of [3, 7, 14, 30, 60, 100, 365]) add(`streak-${target}`, `${target}-day streak`, 'streak', target, streakDates.size, streakDates.get(target) ?? null)
  for (const target of [10, 25, 50, 100, 250]) add(`lessons-${target}`, `${target} lessons`, 'lessons', target, sorted.length, sorted[target - 1]?.date ?? null)
  let cumulative = 0
  const unique = new Map<string, string>()
  const totals = sorted.map(row => {
    cumulative += row.minutes ?? 0
    for (const item of row.vocabulary) {
      const key = textKey(item.term)
      if (!unique.has(key)) unique.set(key, row.date)
    }
    return { date: row.date, cumulative }
  })
  for (const hours of [1, 5, 10, 25, 50, 100]) add(`time-${hours}`, hours === 1 ? 'First hour' : `${hours} practice hours`, 'time', hours * 60, cumulative, totals.find(row => row.cumulative >= hours * 60)?.date ?? null)
  for (const target of [25, 50, 100]) add(`words-${target}`, `${target} unique expressions`, 'vocabulary', target, unique.size, [...unique.values()][target - 1] ?? null)
  for (const skill of skills) {
    const byRubric = new Map<string, number>()
    let date: string | null = null
    for (const row of sorted) {
      const score = row.scores[skill]
      if (!row.rubric || score === null) continue
      const best = byRubric.get(row.rubric)
      if (best !== undefined && score > best) date ??= row.date
      byRubric.set(row.rubric, Math.max(best ?? score, score))
    }
    add(`best-${skill}`, `${skill[0].toUpperCase()}${skill.slice(1)} personal best`, skill, 1, date ? 1 : 0, date)
  }
  return result
}
export function challengeWeek(rows: Lesson[], reviews: Review[], day: string): ChallengeWeek {
  const from = monday(day)
  const to = shiftDay(from, 6)
  const lessons = rows.filter(row => within(row.date, { from, to }))
  const count = (kind: Review['kind']) => new Set(reviews.filter(review => review.completed && review.kind === kind && within(review.day, { from, to })).map(review => review.resource)).size
  return {
    from, to, challenges: [
      { id: 'lessons', title: 'Conversation builder', description: 'Complete 5 English lessons.', target: 5, progress: lessons.length },
      { id: 'minutes', title: 'The practice hour', description: 'Practice English for 60 minutes.', target: 60, progress: minutes(lessons) },
      { id: 'days', title: 'Show up five times', description: 'Practice on 5 separate days.', target: 5, progress: new Set(lessons.map(row => row.date)).size },
      { id: 'vocabulary', title: 'Words in rotation', description: 'Explicitly review 10 vocabulary entries.', target: 10, progress: count('vocabulary') },
      { id: 'grammar', title: 'Practice your grammar', description: 'Record practice for 3 grammar observations.', target: 3, progress: count('grammar') },
      { id: 'pronunciation', title: 'Say it with confidence', description: 'Record practice for 3 pronunciation observations.', target: 3, progress: count('pronunciation') },
    ],
  }
}
