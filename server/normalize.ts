import type { Feedback, Lesson, VocabularyEntry } from '../shared/types.js'
import { skills } from '../shared/types.js'

type RecordData = Record<string, unknown>
const object = (value: unknown): RecordData => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RecordData : {}
const clean = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null
function pick(row: RecordData, ...names: string[]) {
  for (const name of names) {
    const text = clean(row[name])
    if (text !== null) return text
  }
  return null
}
function entries(value: unknown, wrappers: string[]): unknown[] {
  if (value == null) return []
  if (Array.isArray(value)) return value.flatMap(item => entries(item, wrappers))
  const record = object(value)
  const nested = wrappers.find(key => Array.isArray(record[key]))
  return nested ? entries(record[nested], wrappers) : [value]
}
const feedbackGroups: Record<string, string> = {
  filler_words: 'Filler words', fillers: 'Fillers', repetitions: 'Repetition', hesitations: 'Hesitation',
  false_starts: 'False starts', sentence_flow: 'Sentence flow', clarity: 'Clarity', stress: 'Stress',
  intonation: 'Intonation', difficult_words: 'Difficult words', improvements: 'Improvement',
}
export function feedback(value: unknown, prefix: string): Feedback[] {
  const items = entries(value, ['items', 'mistakes', 'feedback', 'observations', 'entries']).flatMap(item => {
    const row = object(item)
    const grouped = Object.keys(row).filter(key => Object.hasOwn(feedbackGroups, key))
    if (!grouped.length) return [item]
    const ungrouped = Object.fromEntries(Object.entries(row).filter(([key]) => !grouped.includes(key)))
    return [ungrouped, ...grouped.flatMap(key => entries(row[key], []).map(value => ({
      category: feedbackGroups[key], ...(typeof value === 'string'
        ? key === 'filler_words' || key === 'difficult_words' ? { word: value } : { observation: value }
        : object(value)),
    })).filter(value => Object.keys(value).length > 1))]
  })
  return items.flatMap((item, index) => {
    const row = object(item)
    const result: Feedback = {
      id: `${prefix}:${index}`,
      category: pick(row, 'category', 'type', 'issue_type', 'issueType', 'pattern'),
      original: pick(row, 'original', 'incorrect', 'original_sentence', 'incorrect_sentence', 'originalSentence', 'error'),
      corrected: pick(row, 'corrected', 'correction', 'correct', 'corrected_sentence', 'correctedSentence'),
      observation: clean(item) ?? pick(row, 'observation', 'explanation', 'feedback', 'note', 'description', 'issue', 'comment', 'text'),
      practice: pick(row, 'practice', 'exercise', 'suggestion', 'recommendation', 'tip'),
      word: pick(row, 'word', 'term', 'expression', 'filler'),
      example: pick(row, 'example', 'example_sentence'),
      count: typeof row.count === 'number' && Number.isInteger(row.count) && row.count >= 0 ? row.count : null,
    }
    return Object.values(result).slice(1).some(field => field !== null) ? [result] : []
  })
}
export function vocabulary(value: unknown): VocabularyEntry[] {
  return entries(value, ['items', 'vocabulary', 'words', 'entries']).flatMap(item => {
    const row = object(item)
    const term = clean(item) ?? pick(row, 'expression', 'word', 'term', 'phrase')
    return term ? [{ term, meaning: pick(row, 'meaning', 'definition', 'translation'), example: pick(row, 'example', 'example_sentence', 'exampleSentence', 'sentence') }] : []
  })
}
const score = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100 ? value : null
export function lesson(row: RecordData): Lesson {
  const id = String(row.id)
  return {
    id, date: String(row.lesson_date), created: String(row.created_at), topic: clean(row.topic) ?? 'Untitled lesson',
    minutes: typeof row.duration_minutes === 'number' && row.duration_minutes >= 0 ? row.duration_minutes : null,
    scores: { grammar: score(row.grammar_score), pronunciation: score(row.pronunciation_score), fluency: score(row.fluency_score) },
    rubric: clean(row.rubric_version), test: row.is_test === true,
    feedback: Object.fromEntries(skills.map(skill => [skill, feedback(row[skill === 'grammar' ? 'grammar_mistakes' : `${skill}_feedback`], `${id}:${skill}`)])) as Lesson['feedback'],
    vocabulary: vocabulary(row.new_vocabulary),
    focus: entries(row.next_lesson_focus, ['items', 'focus', 'recommendations']).flatMap(item => {
      const value = clean(item) ?? pick(object(item), 'focus', 'text', 'recommendation', 'practice', 'title')
      return value ? [value] : []
    }),
    summary: clean(row.summary), evidence: clean(row.evidence_source), notes: clean(row.assessment_notes),
  }
}
