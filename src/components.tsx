import { lazy, Suspense } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, BookOpen, CircleHelp, ChevronLeft, ChevronRight, RefreshCw, Speech } from 'lucide-react'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { cva } from 'class-variance-authority'
import { Slot } from '@radix-ui/react-slot'
import type { UseQueryResult } from '@tanstack/react-query'
import { skills } from '../shared/types.js'
import type { Feedback, LessonCard, Page, ScorePoint, Skill } from '../shared/types.js'

export const labels = { grammar: 'Grammar', pronunciation: 'Pronunciation', fluency: 'Fluency' }
export const colors = { grammar: 'var(--blue)', pronunciation: 'var(--purple)', fluency: 'var(--green)' }
export const dayLabel = (date: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
export const scoreLabel = (value: number | null) => value === null ? 'Not assessed' : String(value)
export const timeLabel = (value: number) => value < 60 ? `${value} min` : `${Math.floor(value / 60)}h${value % 60 ? ` ${value % 60}m` : ''}`
export const percent = (value: number, target: number) => Math.min(100, Math.round(value / target * 100))
export const cn = (...classes: Parameters<typeof clsx>) => twMerge(clsx(...classes))
const buttonVariants = cva('button', {
  variants: { variant: { outline: '', default: 'primary' }, size: { default: '', icon: 'icon-button' } },
  defaultVariants: { variant: 'outline', size: 'default' },
})
export function Button({ className, variant, size, asChild = false, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'outline'; size?: 'default' | 'icon'; asChild?: boolean
}) {
  const Component = asChild ? Slot : 'button'
  return <Component data-slot="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section data-slot="card" className={cn('card', className)}>{children}</section>
}
export function Empty({ title = 'No lessons in this view', children }: { title?: string; children?: ReactNode }) {
  return <div className="empty"><span className="empty-icon"><BookOpen size={18} /></span><strong>{title}</strong><p>{children ?? 'Complete a ChatGPT Live lesson and ask your coach to save the feedback to see it here.'}</p></div>
}
export function RequestState<T>({ result, children }: { result: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (result.isPending) return <div className="skeletons" aria-label="Loading" role="status"><div /><div /><div /></div>
  if (result.isError) return <Card><div role="alert" className="empty"><CircleHelp /><strong>Couldn’t load this view</strong><p>{result.error.message}</p><Button onClick={() => void result.refetch()}><RefreshCw size={15} /> Try again</Button></div></Card>
  return children(result.data)
}
export function PageHeading({ title, copy, action }: { title: string; copy: string; action?: ReactNode }) {
  return <header className="page-heading"><div><h1>{title}</h1><p>{copy}</p></div>{action}</header>
}
export function SectionHeading({ title, copy, action }: { title: string; copy?: string; action?: ReactNode }) {
  return <header className="section-heading"><div><h2>{title}</h2>{copy && <p>{copy}</p>}</div>{action}</header>
}
export function Scores({ lesson }: { lesson: LessonCard }) {
  return <div className="lesson-scores">{skills.map(skill => <span className={`score-pill ${skill}`} key={skill}><span>{labels[skill]}</span><b>{scoreLabel(lesson.scores[skill])}</b></span>)}</div>
}
export function LessonRow({ lesson }: { lesson: LessonCard }) {
  return <Link className="lesson-row" to={`/lessons/${lesson.id}`}><span className="lesson-icon"><Speech size={18} /></span><span className="lesson-name"><strong>{lesson.topic}</strong><small>{dayLabel(lesson.date, { month: 'short', day: 'numeric', year: 'numeric' })} · {lesson.minutes === null ? 'Duration unavailable' : timeLabel(lesson.minutes)}{lesson.test ? ' · Test' : ''}</small></span><Scores lesson={lesson} /><ChevronRight className="lesson-chevron" size={16} /></Link>
}
const ChartCanvas = lazy(() => import('./chart.js'))
export function ScoreChart({ points, rubric, bucket, only }: { points: ScorePoint[]; rubric: string | null; bucket: string; only?: Skill }) {
  const active = only ? [only] : skills
  return <>
    <div className="chart-meta"><div className="legend">{active.map(skill => <span key={skill}><i style={{ background: colors[skill] }} />{labels[skill]}</span>)}</div>{rubric && <span>{bucket} · {rubric}</span>}</div>
    {points.length ? <div className="chart" aria-label="Qualitative AI score history">
      <Suspense fallback={<div className="chart-grid-loading" role="status">Loading chart…</div>}><ChartCanvas points={points} bucket={bucket} active={active} /></Suspense>
    </div> : <div className="chart-empty"><div aria-hidden="true" className="chart-grid" /><Empty title="No assessments yet">Scores from saved lessons will appear here.</Empty></div>}
  </>
}
export function Delta({ value }: { value: number | null }) {
  if (value === null) return <small className="muted">No comparable period</small>
  const Icon = value < 0 ? ArrowDownRight : ArrowUpRight
  return <small className={value > 0 ? 'positive' : value < 0 ? 'negative' : 'muted'}><Icon size={14} /> {value > 0 ? '+' : ''}{value} pts vs. prior period</small>
}
export function FeedbackContent({ item }: { item: Feedback }) {
  return <>
    {(item.word || item.category) && <div className="feedback-label">{item.word && <strong>{item.word}</strong>}{item.category && <span className="tag">{item.category}</span>}</div>}
    {item.original && <p className="sentence original"><span>Original</span>{item.original}</p>}
    {item.corrected && <p className="sentence corrected"><span>Correction</span>{item.corrected}</p>}
    {item.observation && <p>{item.observation}</p>}
    {item.example && <blockquote>{item.example}</blockquote>}
    {item.count !== null && <p>Recorded count: {item.count}</p>}
    {item.practice && <p className="practice"><strong>Practice</strong> {item.practice}</p>}
  </>
}
export function Pagination<T>({ data, move }: { data: Page<T>; move: (page: number) => void }) {
  if (data.total <= data.size) return null
  const last = Math.ceil(data.total / data.size)
  return <div className="pagination"><Button className="icon-button" aria-label="Previous page" disabled={data.page <= 1} onClick={() => move(data.page - 1)}><ChevronLeft size={16} /></Button><span>Page {data.page} of {last}</span><Button className="icon-button" aria-label="Next page" disabled={data.page >= last} onClick={() => move(data.page + 1)}><ChevronRight size={16} /></Button></div>
}
