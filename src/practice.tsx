import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Flame, Moon, Smartphone, Sun, Trophy } from 'lucide-react'
import { distance, monday, shiftDay, validDay } from '../shared/dates.js'
import type { Award, ChallengeWeek, Day, Settings, Streak } from '../shared/types.js'
import { api, useApi } from './api.js'
import { Button, Card, PageHeading, RequestState, SectionHeading, dayLabel, timeLabel } from './components.js'
import { AwardBadge, ChallengeProgress } from './overview.js'

type ActivityData = { today: string; goal: number; days: Day[]; streak: Streak }
const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
function intensity(minutes: number) {
  return minutes === 0 ? 0 : minutes <= 5 ? 1 : minutes <= 10 ? 2 : minutes <= 20 ? 3 : 4
}
function Calendar({ data }: { data: ActivityData }) {
  const [params, setParams] = useSearchParams()
  const requested = params.get('day') ?? ''
  const selected = validDay(requested) ? requested : data.today
  const [view, setView] = useState<'month' | 'year'>(() => matchMedia('(max-width: 640px)').matches ? 'month' : 'year')
  const [showStreaks, setShowStreaks] = useState(false)
  const [anchor, setAnchor] = useState(selected)
  const year = Number(anchor.slice(0, 4))
  const month = Number(anchor.slice(5, 7))
  const start = view === 'year' ? `${year}-01-01` : `${anchor.slice(0, 7)}-01`
  const end = view === 'year' ? `${year}-12-31` : shiftDay(new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10), -1)
  const first = monday(start)
  const count = Math.ceil((distance(first, end) + 1) / 7) * 7
  const days = new Map(data.days.map(day => [day.date, day]))
  const detail = days.get(selected)
  const period = data.days.filter(day => day.date >= start && day.date <= end)
  function step(direction: number) {
    setAnchor(new Date(Date.UTC(year + (view === 'year' ? direction : 0), month - 1 + (view === 'month' ? direction : 0), 1)).toISOString().slice(0, 10))
  }
  return <><PageHeading title="Activity calendar" copy="See the days you practiced, from one conversation to your longest streak." />
    <Card>
      <SectionHeading title={view === 'year' ? String(year) : dayLabel(start, { month: 'long', year: 'numeric' })} copy={`${period.length} practice days · ${timeLabel(period.reduce((sum, day) => sum + day.minutes, 0))}`}
        action={<div className="calendar-controls"><div className="segmented" aria-label="Calendar view"><button aria-pressed={view === 'month'} onClick={() => setView('month')}>Month</button><button aria-pressed={view === 'year'} onClick={() => setView('year')}>Year</button></div><Button className="icon-button" aria-label="Previous period" onClick={() => step(-1)}><ChevronLeft size={16} /></Button><Button className="icon-button" aria-label="Next period" onClick={() => step(1)}><ChevronRight size={16} /></Button></div>} />
      <div className={`calendar-scroll ${view}`}>
        {view === 'year' && <div className="month-labels" style={{ gridTemplateColumns: `repeat(${count / 7}, 1fr)` }}>{Array.from({ length: 12 }, (_, i) => {
          const day = `${year}-${String(i + 1).padStart(2, '0')}-01`
          return <span key={day} style={{ gridColumn: Math.floor(distance(first, day) / 7) + 1 }}>{dayLabel(day, { month: 'short' })}</span>
        })}</div>}
        {view === 'month' && <div className="month-day-names">{dayNames.map(day => <span key={day}>{day}</span>)}</div>}
        <div className={`heatmap ${view}`} style={view === 'year' ? { gridTemplateColumns: `repeat(${count / 7}, 1fr)` } : undefined}>
          {Array.from({ length: count }, (_, i) => {
            const date = shiftDay(first, i)
            if (date < start || date > end) return <span key={date} aria-hidden="true" />
            const day = days.get(date)
            const minutes = day?.minutes ?? 0
            const inStreak = !!day && (days.has(shiftDay(date, -1)) || days.has(shiftDay(date, 1)))
            const description = `${dayLabel(date, { month: 'long', day: 'numeric', year: 'numeric' })}: ${minutes} min, ${day?.lessons ?? 0} lessons${day?.goalMet ? ', goal reached' : ''}${inStreak ? ', part of a streak' : ''}`
            return <button className={`heat-day level-${intensity(minutes)} ${day?.goalMet ? 'met' : ''} ${showStreaks && inStreak ? 'streak-day' : ''}`} aria-pressed={date === selected} aria-label={description} title={description} key={date} onClick={() => setParams({ day: date }, { replace: true })}>{view === 'month' ? Number(date.slice(8)) : ''}</button>
          })}
        </div>
      </div>
      <div className="heat-legend"><span>Minutes</span>{['0', '1–5', '6–10', '11–20', '21+'].map((label, i) => <span key={label}><i className={`level-${i}`} />{label}</span>)}<Button aria-pressed={showStreaks} onClick={() => setShowStreaks(!showStreaks)}><Flame size={14} /> Highlight streaks</Button></div>
    </Card>
    <div className="page-grid"><Card><SectionHeading title={dayLabel(selected, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} /><p>{detail?.minutes ?? 0} minutes · {detail?.lessons ?? 0} lessons · {detail?.goalMet ? 'Goal reached' : `${data.goal} minute goal`}</p>{detail?.lessons ? <Link className="text-link" to={`/lessons?day=${selected}`}>See lessons <ArrowRight size={15} /></Link> : <p className="muted">No practice recorded for this day.</p>}</Card>
      <Card><SectionHeading title="Practice streaks" action={<span className="metric-icon streak-color"><Flame size={20} /></span>} /><p><strong>{data.streak.current}</strong> days current · <strong>{data.streak.longest}</strong> days longest</p><p className="muted">{data.streak.days} lifetime practice days</p></Card></div>
  </>
}
export function ActivityPage() {
  const result = useApi<ActivityData>('/activity')
  return <RequestState result={result}>{data => <Calendar data={data} />}</RequestState>
}
export function AchievementsPage() {
  const result = useApi<Award[]>('/achievements')
  return <><PageHeading title="Achievements" copy="Celebrate the time, effort and consistency you bring to learning English." />
    <RequestState result={result}>{items => {
      const earned = items.filter(item => item.earned)
      return <><Card className="achievement-summary"><span className="metric-icon award-color"><Trophy size={25} /></span><SectionHeading title={`${earned.length} of ${items.length} unlocked`} copy="Milestones are based on your lifetime practice." /></Card>
        {[
          { title: 'Practice streaks', groups: ['streak'] },
          { title: 'Lessons', groups: ['lessons'] },
          { title: 'Practice time', groups: ['time'] },
          { title: 'Learning progress', groups: ['vocabulary', 'grammar', 'pronunciation', 'fluency'] },
        ].map(section => <Card key={section.title}><SectionHeading title={section.title} /><div className="badges">{items.filter(item => section.groups.includes(item.group)).map(item => <AwardBadge award={item} key={item.id} />)}</div></Card>)}
      </>
    }}</RequestState>
  </>
}
export function ChallengesPage() {
  const result = useApi<{ today: string; current: ChallengeWeek; history: ChallengeWeek[] }>('/challenges')
  return <><PageHeading title="Weekly challenges" copy="Choose a few practice goals for the week. Weeks run Monday to Sunday." />
    <RequestState result={result}>{({ today, current, history }) => <>
      <Card><SectionHeading title={`${dayLabel(current.from)} – ${dayLabel(current.to)}`} copy={`${distance(today, current.to) ? `${distance(today, current.to)} full days plus today left` : 'Ends today'} · ${current.challenges.filter(item => item.progress >= item.target).length} completed`} />
        <div className="challenge-grid">{current.challenges.map(item => <ChallengeProgress item={item} key={item.id} />)}</div>
      </Card>
      <Card><SectionHeading title="Challenge history" />{history.length ? history.map(week => <details className="history-week" key={week.from}><summary>{dayLabel(week.from, { month: 'short', day: 'numeric', year: 'numeric' })} – {dayLabel(week.to)} · {week.challenges.filter(item => item.progress >= item.target).length} completed</summary><div className="challenge-grid">{week.challenges.map(item => <ChallengeProgress item={item} key={item.id} />)}</div></details>) : <p className="muted">Previous weeks with recorded practice or reviews will appear here.</p>}</Card>
    </>}</RequestState>
  </>
}
export function SettingsPage({ settings }: { settings: Settings }) {
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone
  const [draft, setDraft] = useState(settings)
  const [custom, setCustom] = useState(![5, 10, 15, 20, 30].includes(settings.dailyGoal))
  const client = useQueryClient()
  const update = useMutation({
    mutationFn: (patch: Settings) => api<Settings>('/settings', 'PATCH', patch),
    onSuccess: data => { client.setQueryData(['/settings'], data); void client.invalidateQueries({ predicate: query => query.queryKey[0] !== '/settings' }) },
  })
  const change = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft(prev => ({ ...prev, [key]: value }))
  const submit = (event: FormEvent) => { event.preventDefault(); update.mutate(draft) }
  return <><PageHeading title="Settings" copy="Set a practice goal and personalize your journal." />
    <form className="settings-form" onSubmit={submit}>
      <Card>
        <SectionHeading title="Appearance" />
        <fieldset className="appearance-options">
          <legend className="sr-only">Color mode</legend>
          <label className="appearance-option">
            <Sun size={17} aria-hidden="true" />
            <span>Light mode</span>
            <input type="radio" name="appearance" value="light" checked={draft.appearance === 'light'} onChange={() => change('appearance', 'light')} />
          </label>
          <label className="appearance-option">
            <Moon size={17} aria-hidden="true" />
            <span>Dark mode</span>
            <input type="radio" name="appearance" value="dark" checked={draft.appearance === 'dark'} onChange={() => change('appearance', 'dark')} />
          </label>
        </fieldset>
      </Card>
      <Card><SectionHeading title="Daily practice goal" copy="Set a target in minutes for each local calendar day." /><div className="goal-options">
        {[5, 10, 15, 20, 30].map(value => <Button type="button" aria-pressed={!custom && draft.dailyGoal === value} key={value} onClick={() => { setCustom(false); change('dailyGoal', value) }}>{value} min</Button>)}
        <Button type="button" aria-pressed={custom} onClick={() => setCustom(true)}>Custom</Button></div>
        {custom && <label className="custom-goal">Custom minutes<input type="number" required min={1} max={1440} value={draft.dailyGoal || ''} onChange={event => change('dailyGoal', Number(event.target.value))} /></label>}
      </Card>
      <Card><SectionHeading title="Dashboard preferences" /><div className="form-grid">
        <label>Display name<input required value={draft.displayName} maxLength={60} onChange={event => change('displayName', event.target.value)} /></label>
        <label>Timezone<input required value={draft.timezone} maxLength={80} list="timezones" onChange={event => change('timezone', event.target.value)} /><datalist id="timezones">{Intl.supportedValuesOf('timeZone').concat('UTC').map(zone => <option value={zone} key={zone} />)}</datalist></label>
        <label>Default chart range<select value={draft.range} onChange={event => change('range', event.target.value as Settings['range'])}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All time</option></select></label>
      </div></Card>
      <Card><SectionHeading title="Notifications and diagnostics" />
        <label className="check-line"><input type="checkbox" checked={draft.notifications} onChange={event => change('notifications', event.target.checked)} /><span>Show achievement notifications</span></label>
        <label className="check-line"><input type="checkbox" checked={draft.diagnostics} onChange={event => change('diagnostics', event.target.checked)} /><span>Show separate test sessions in Lesson History</span></label>
      </Card>
      <div className="save-row"><Button type="submit" className="primary" disabled={update.isPending}>Save settings</Button>{update.isSuccess && <span className="positive" role="status">Settings saved.</span>}{update.isError && <span className="negative" role="alert">{update.error.message}</span>}</div>
    </form>
    {!standalone && <Card className="home-screen-card">
      <details>
        <summary><Smartphone size={18} aria-hidden="true" /> Add to Home Screen <ChevronDown size={16} aria-hidden="true" /></summary>
        <ol>
          <li>Open the English Coach overview in Safari on your iPhone or iPad.</li>
          <li>Open Safari’s Share menu and choose <strong>Add to Home Screen</strong>.</li>
          <li>Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.</li>
        </ol>
      </details>
    </Card>}
  </>
}
