export type Skill = 'grammar' | 'pronunciation' | 'fluency'
export const skills = ['grammar', 'pronunciation', 'fluency'] as const
export type DateRange = { from?: string; to?: string }
export type Preset = '7' | '30' | '90' | 'all' | 'custom'
export type ReviewStatus = 'new' | 'learning' | 'mastered'
export interface Settings {
  displayName: string
  dailyGoal: number
  timezone: string
  appearance: 'light' | 'dark'
  range: Exclude<Preset, 'custom'>
  notifications: boolean
  diagnostics: boolean
}
export const defaults: Settings = {
  displayName: 'Learner', dailyGoal: 15, timezone: 'Asia/Jerusalem',
  appearance: 'light', range: '30', notifications: true, diagnostics: false,
}
export interface LessonRef { id: string; date: string; topic: string }
export interface LessonCard extends LessonRef {
  minutes: number | null
  scores: Record<Skill, number | null>
  rubric: string | null
  test: boolean
}
export interface Feedback {
  id: string
  category: string | null
  original: string | null
  corrected: string | null
  observation: string | null
  practice: string | null
  word: string | null
  example: string | null
  count: number | null
}
export interface VocabularyEntry { term: string; meaning: string | null; example: string | null }
export interface Lesson extends LessonCard {
  created: string
  feedback: Record<Skill, Feedback[]>
  vocabulary: VocabularyEntry[]
  focus: string[]
  summary: string | null
  evidence: string | null
  notes: string | null
}
export interface Day { date: string; minutes: number; lessons: number; goalMet: boolean }
export interface Streak { current: number; longest: number; days: number; today: boolean; milestone: number | null; week: Day[]; date: string }
export interface Award { id: string; title: string; group: 'streak' | 'lessons' | 'time' | 'vocabulary' | Skill; target: number; progress: number; earned: string | null }
export interface Challenge { id: string; title: string; description: string; target: number; progress: number }
export interface ChallengeWeek { from: string; to: string; challenges: Challenge[] }
export interface Review { resource: string; day: string; status: ReviewStatus | null; kind: 'vocabulary' | 'grammar' | 'pronunciation'; recorded_at: string; completed: boolean }
export interface Vocabulary extends VocabularyEntry { key: string; examples: string[]; first: string; lessons: LessonRef[]; occurrences: number; status: ReviewStatus }
export interface ScorePoint { date: string; grammar: number | null; pronunciation: number | null; fluency: number | null }
export interface Overview {
  total: number; minutes: number; averages: Record<Skill, number | null>; changes: Record<Skill, number | null>
  overall: number | null; rubric: string | null; trend: ScorePoint[]; bucket: string
  recent: LessonCard[]; focus: string[]; streak: Streak; goal: number; week: ChallengeWeek; awards: Award[]; syncedAt: string
  weeklyPractice: { minutes: number; priorMinutes: number }
}
export interface Analytics {
  trend: ScorePoint[]; rubric: string | null; bucket: string
  items: (Feedback & { lesson: LessonRef })[]
  categories: { label: string; count: number }[]
  recurring: { label: string; count: number; days: { date: string; count: number }[] }[]
}
export interface Page<T> { items: T[]; total: number; page: number; size: number }
