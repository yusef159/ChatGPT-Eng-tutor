import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, BookMarked, Check, RotateCcw, Search } from 'lucide-react'
import type { Analytics, Lesson, LessonCard, Page, ReviewStatus, Settings, Skill, Vocabulary } from '../shared/types.js'
import { skills } from '../shared/types.js'
import { api, query, useApi } from './api.js'
import type { Filter } from './api.js'
import { Button, Card, Empty, FeedbackContent, LessonRow, PageHeading, Pagination, RequestState, ScoreChart, Scores, SectionHeading, dayLabel, labels, timeLabel } from './components.js'

function SearchField({ value, change, label }: { value: string; change: (value: string) => void; label: string }) {
  return <label className="search"><Search size={16} /><input value={value} onChange={event => change(event.target.value)} placeholder={label} aria-label={label} maxLength={250} /></label>
}
export function LessonsPage({ filter, settings }: { filter: Filter; settings: Settings }) {
  const [params] = useSearchParams()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('newest')
  const [skill, setSkill] = useState<Skill>('grammar')
  const [min, setMin] = useState('')
  const [max, setMax] = useState('')
  const [test, setTest] = useState(false)
  const [page, setPage] = useState(1)
  const day = params.get('day') ?? undefined
  const mode = test && settings.diagnostics
  const result = useApi<Page<LessonCard>>(query('/sessions', day ? undefined : filter, { q: search, sort, skill, min, max, page, test: String(mode), from: day, to: day }))
  return <>
    <PageHeading title={mode ? 'Test lesson history' : 'Lesson history'} copy={day ? `Lessons recorded on ${dayLabel(day, { month: 'long', day: 'numeric', year: 'numeric' })}.` : 'Revisit conversations and the feedback saved by your coach.'}
      action={day ? <Link className="button" to="/lessons">Clear day filter</Link> : settings.diagnostics ? <Button onClick={() => { setTest(!test); setPage(1) }}>{mode ? 'Show official lessons' : 'Show test sessions'}</Button> : undefined} />
    <Card><div className="filters">
      <SearchField value={search} change={value => { setSearch(value); setPage(1) }} label="Search by topic" />
      <label>Sort<select value={sort} onChange={event => { setSort(event.target.value); setPage(1) }}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="topic">By topic</option><option value="score">Highest score</option><option value="duration">Longest duration</option></select></label>
      <label>Score type<select value={skill} onChange={event => { setSkill(event.target.value as Skill); setPage(1) }}>{skills.map(key => <option value={key} key={key}>{labels[key]}</option>)}</select></label>
      <label>Min. score<input type="number" min={0} max={100} value={min} onChange={event => { setMin(event.target.value); setPage(1) }} /></label>
      <label>Max. score<input type="number" min={0} max={100} value={max} onChange={event => { setMax(event.target.value); setPage(1) }} /></label>
    </div><RequestState result={result}>{data => data.items.length ? <>{data.items.map(lesson => <LessonRow lesson={lesson} key={lesson.id} />)}<Pagination data={data} move={setPage} /></> : <Empty title={mode ? 'No test sessions match' : undefined} />}</RequestState></Card>
  </>
}
export function LessonPage() {
  const { id } = useParams()
  const result = useApi<Lesson>(`/sessions/${encodeURIComponent(id ?? '')}`)
  return <><Link className="text-link back" to="/lessons"><ArrowLeft size={16} /> Lesson history</Link><RequestState result={result}>{lesson => <>
    <PageHeading title={lesson.topic} copy={`${dayLabel(lesson.date, { month: 'long', day: 'numeric', year: 'numeric' })} · ${lesson.minutes === null ? 'Duration unavailable' : timeLabel(lesson.minutes)}${lesson.test ? ' · Test session' : ''}`} />
    <Card><SectionHeading title="Lesson report" copy="Qualitative AI assessment" /><Scores lesson={lesson} />
      <p className="body-copy">{lesson.summary ?? 'No summary was recorded.'}</p>
      <dl className="details"><div><dt>Evidence source</dt><dd>{lesson.evidence ?? 'Unavailable'}</dd></div><div><dt>Rubric version</dt><dd>{lesson.rubric ?? 'Unavailable'}</dd></div><div><dt>Assessment notes</dt><dd>{lesson.notes ?? 'None recorded'}</dd></div></dl>
    </Card>
    <div className="page-grid">{skills.map(skill => <Card key={skill}><SectionHeading title={labels[skill]} />{lesson.feedback[skill].length ? lesson.feedback[skill].map(item => <div className="feedback" key={item.id}><FeedbackContent item={item} /></div>) : <p className="muted">No feedback recorded.</p>}</Card>)}
      <Card><SectionHeading title="Vocabulary" />{lesson.vocabulary.length ? lesson.vocabulary.map((item, i) => <div className="feedback" key={i}><strong>{item.term}</strong>{item.meaning && <p>{item.meaning}</p>}{item.example && <blockquote>{item.example}</blockquote>}</div>) : <p className="muted">No vocabulary recorded.</p>}</Card>
      <Card><SectionHeading title="Next lesson focus" />{lesson.focus.length ? <ul className="focus-list">{lesson.focus.map((item, i) => <li key={i}>{item}</li>)}</ul> : <p className="muted">No focus areas recorded.</p>}</Card>
    </div>
  </>}</RequestState></>
}
const skillCopy = {
  grammar: 'See your corrections, track recurring patterns and revisit recorded exercises.',
  pronunciation: 'Explore difficult words, stress and intonation through qualitative AI observations.',
  fluency: 'Review what your coach recorded about fillers, repetition, hesitations, false starts, flow and clarity.',
}
export function SkillPage({ skill, filter }: { skill: Skill; filter: Filter }) {
  const [category, setCategory] = useState('')
  const [lesson, setLesson] = useState('')
  const [success, setSuccess] = useState('')
  const client = useQueryClient()
  const result = useApi<Analytics>(query(`/analytics/${skill}`, filter))
  const review = useMutation({
    mutationFn: (resource: string) => api('/reviews', 'POST', { kind: skill, resource }),
    onSuccess: (_, resource) => { setSuccess(resource); void client.invalidateQueries({ queryKey: ['/challenges'] }) },
  })
  return <><PageHeading title={labels[skill]} copy={skillCopy[skill]} />
    <RequestState result={result}>{data => {
      const lessonOptions = [...new Map(data.items.map(item => [item.lesson.id, item.lesson])).values()]
      const displayed = data.items.filter(item => (!category || (item.category ?? 'Uncategorized') === category) && (!lesson || item.lesson.id === lesson))
      return <>
        <Card><SectionHeading title={`${labels[skill]} score history`} copy={skill === 'pronunciation' ? 'AI observations based on the recorded lesson evidence.' : 'Qualitative AI assessments on a 0–100 scale.'} /><ScoreChart points={data.trend} rubric={data.rubric} bucket={data.bucket} only={skill} /></Card>
        <div className="page-grid">
          <Card><SectionHeading title={skill === 'grammar' ? 'Mistakes by category' : 'Recorded categories'} copy={`${data.items.length} recorded ${skill === 'grammar' ? 'corrections or observations' : 'observations'}`} />
            {data.categories.length ? data.categories.map(item => <button className="category-row" key={item.label} type="button" onClick={() => setCategory(category === item.label ? '' : item.label)}><span>{item.label}</span><b>{item.count}</b></button>) : <Empty title="No categories recorded">Categories appear when supplied in saved feedback.</Empty>}
          </Card>
          <Card><SectionHeading title="Recurring observations" copy="Items recorded in more than one lesson." />
            {data.recurring.length ? data.recurring.map(item => <div className="category-row recurring" key={item.label}><span>{item.label}<small>{item.days.map(day => `${dayLabel(day.date)} (${day.count})`).join(' · ')}</small></span><b>{item.count}</b></div>) : <Empty title="No recurring items">Repeated patterns will be listed as they’re recorded.</Empty>}
          </Card>
        </div>
        <Card><SectionHeading title={skill === 'grammar' ? 'Corrections and exercises' : 'Observations and practice'} />
          <div className="filters"><label>Category<select value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{data.categories.map(item => <option key={item.label}>{item.label}</option>)}</select></label><label>Lesson<select value={lesson} onChange={event => setLesson(event.target.value)}><option value="">All lessons</option>{lessonOptions.map(item => <option key={item.id} value={item.id}>{dayLabel(item.date)} · {item.topic}</option>)}</select></label></div>
          {review.isError && <p className="negative" role="alert">{review.error.message}</p>}
          {displayed.length ? displayed.map(item => <article className="feedback" key={item.id}><FeedbackContent item={item} /><div className="feedback-actions">
            <Link className="text-link" to={`/lessons/${item.lesson.id}`}>{item.lesson.topic} · {dayLabel(item.lesson.date)} <ArrowRight size={14} /></Link>
            {skill !== 'fluency' && <Button onClick={() => review.mutate(item.id)} disabled={review.isPending || success === item.id}>{success === item.id ? <><Check size={14} /> Practice recorded</> : 'Mark practice complete'}</Button>}
          </div></article>) : <Empty title="No feedback matches this view" />}
        </Card>
      </>
    }}</RequestState>
  </>
}
export function VocabularyPage({ filter }: { filter: Filter }) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [index, setIndex] = useState<number | null>(null)
  const [revealed, setRevealed] = useState(false)
  const client = useQueryClient()
  const result = useApi<Page<Vocabulary>>(query('/vocabulary', filter, { q: search, status, sort, page }))
  const review = useMutation({
    mutationFn: ({ resource, status, completed }: { resource: string; status: ReviewStatus; completed: boolean }) => api('/reviews', 'POST', { resource, status, completed, kind: 'vocabulary' }),
    onSuccess: () => void client.invalidateQueries(),
  })
  function move(value: number) { setPage(value); setIndex(null); setRevealed(false) }
  return <><PageHeading title="Vocabulary" copy="Collect expressions from your conversations and return to them for review." />
    <Card><div className="filters">
      <SearchField value={search} change={value => { setSearch(value); move(1) }} label="Search words or meanings" />
      <label>Status<select value={status} onChange={event => { setStatus(event.target.value); move(1) }}><option value="all">All statuses</option><option value="new">New</option><option value="learning">Learning</option><option value="mastered">Mastered</option></select></label>
      <label>Sort<select value={sort} onChange={event => { setSort(event.target.value); move(1) }}><option value="newest">Newest first</option><option value="alphabetical">Alphabetical</option><option value="repeated">Most repeated</option></select></label>
      <Button disabled={!result.data?.items.length} onClick={() => { setIndex(index === null ? 0 : null); setRevealed(false) }}><BookMarked size={16} />{index === null ? 'Flashcards' : 'Word list'}</Button>
    </div>
    {review.isError && <p className="negative" role="alert">{review.error.message}</p>}
    {review.isSuccess && <p className="positive" role="status">Review recorded.</p>}
    <RequestState result={result}>{data => {
      const current = index === null ? undefined : data.items[index % (data.items.length || 1)]
      return data.items.length ? <>
        {current ? <div className="flashcard"><small>Card {(index ?? 0) % data.items.length + 1} of {data.items.length} on this page</small><h2>{current.term}</h2>
          {revealed && <><p>{current.meaning ?? 'No definition recorded'}</p>{current.examples.map(example => <blockquote key={example}>{example}</blockquote>)}</>}
          <div><Button onClick={() => setRevealed(!revealed)}><RotateCcw size={16} />{revealed ? 'Hide meaning' : 'Reveal meaning'}</Button><Button onClick={() => { setIndex((index ?? 0) + 1); setRevealed(false) }}>Next <ArrowRight size={16} /></Button>{revealed && <Button className="primary" disabled={review.isPending} onClick={() => review.mutate({ resource: current.key, status: current.status === 'new' ? 'learning' : current.status, completed: true })}>Record review</Button>}</div>
        </div> : data.items.map(item => <article className="vocab-row" key={item.key}><div><h2>{item.term}</h2>{item.meaning && <p>{item.meaning}</p>}{item.examples.map(example => <blockquote key={example}>{example}</blockquote>)}
          <small>First seen {dayLabel(item.first, { day: 'numeric', month: 'short', year: 'numeric' })} · {item.occurrences} recorded {item.occurrences === 1 ? 'occurrence' : 'occurrences'}</small>
          <div className="associated">{item.lessons.map(lesson => <Link className="text-link" to={`/lessons/${lesson.id}`} key={lesson.id}>{lesson.topic}</Link>)}</div>
        </div><label>Review status<select value={item.status} disabled={review.isPending} onChange={event => review.mutate({ resource: item.key, status: event.target.value as ReviewStatus, completed: false })}><option value="new">New</option><option value="learning">Learning</option><option value="mastered">Mastered</option></select></label></article>)}
        <Pagination data={data} move={move} />
      </> : <Empty title="No vocabulary in this view">Words and expressions saved with lessons will appear here.</Empty>
    }}</RequestState></Card>
  </>
}
