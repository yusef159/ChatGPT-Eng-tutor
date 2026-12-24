import { Link } from 'react-router-dom'
import { ArrowRight, AudioLines, BookOpen, Clock3, Flame, GraduationCap, Mic, Sparkles, Target, Trophy } from 'lucide-react'
import type { Award, Challenge, Overview, Settings } from '../shared/types.js'
import { skills } from '../shared/types.js'
import { nextMidnight } from '../shared/dates.js'
import { Button, Card, Delta, Empty, LessonRow, ScoreChart, SectionHeading, dayLabel, labels, percent, scoreLabel, timeLabel } from './components.js'

export const skillIcons = { grammar: GraduationCap, pronunciation: Mic, fluency: AudioLines }
export function ChallengeProgress({ item }: { item: Challenge }) {
  const complete = item.progress >= item.target
  return <div className="challenge-list-item"><div><strong>{item.title}</strong><span>{Math.min(item.progress, item.target)} / {item.target}</span></div><p>{item.description}</p><progress max={item.target} value={item.progress} /><small>{complete ? 'Completed' : `${item.target - item.progress} remaining`}</small></div>
}
export function AwardBadge({ award }: { award: Award }) {
  const Icon = award.group === 'streak' ? Flame : award.group === 'time' ? Clock3 : award.group === 'lessons' ? BookOpen : Trophy
  return <div className={`award-badge ${award.earned ? 'earned' : ''}`}><div className="award-icon"><Icon size={23} /></div><strong>{award.title}</strong>{award.earned ? <small>{dayLabel(award.earned, { month: 'short', day: 'numeric', year: 'numeric' })}</small> : <><small>{Math.min(award.target, award.progress)} / {award.target}</small><progress value={award.progress} max={award.target} /></>}</div>
}
export function OverviewPage({ data, settings }: { data: Overview; settings: Settings }) {
  const { streak, goal } = data
  const today = streak.week.find(day => day.date === streak.date)
  const practiced = today?.minutes ?? 0
  const progress = percent(practiced, goal)
  const remaining = Math.max(0, goal - practiced)
  const hours = Math.max(0, Math.ceil((nextMidnight(streak.date, settings.timezone) - Date.now()) / 3_600_000))
  const message = streak.current ? `You’re on a ${streak.current}-day streak. Keep it going with your next conversation.` : 'A little English goes a long way. Start with one conversation, then see how your practice adds up.'
  const maxMinutes = Math.max(...streak.week.map(day => day.minutes), 1)
  const additional = data.weeklyPractice.minutes - data.weeklyPractice.priorMinutes
  return <>
    <section className="hero">
      <div className="hero-ripples" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <div className="hero-copy"><div className="hero-date"><i /> {dayLabel(streak.date, { weekday: 'long', month: 'long', day: 'numeric' })}</div><h1>Let’s practice, <em>{settings.displayName}.</em></h1><p>{message}</p><Link className="hero-action" to="/lessons">View lesson history <ArrowRight size={15} /></Link></div>
      <div className={`hero-goal ${progress === 100 ? 'goal-met' : ''}`}>
        <div className="hero-goal-title"><Target size={16} /><span>Today’s goal</span></div>
        <Link className="goal-ring" to="/settings" aria-label={`Change daily goal, ${practiced} of ${goal} minutes completed`} title={`${progress}% of daily goal`}>
          <svg viewBox="0 0 110 110" aria-hidden="true"><circle className="ring-track" cx="55" cy="55" r="46" /><circle className="ring-value" cx="55" cy="55" r="46" pathLength="100" strokeDasharray={`${progress} 100`} opacity={progress ? 1 : 0} /></svg>
          <span><strong>{practiced}<small> / {goal}</small></strong><small>minutes</small></span>
        </Link>
        <small>{remaining ? `${remaining} min remaining · ${progress}%` : 'Goal reached!'}</small>
      </div>
    </section>
    <div className="metrics">
      <Card className="metric"><div><span className="metric-icon streak-color"><Flame size={18} /></span><span>Current streak</span></div><strong>{streak.current} <small>{streak.current === 1 ? 'day' : 'days'}</small></strong><p>Longest: {streak.longest} {streak.longest === 1 ? 'day' : 'days'}</p></Card>
      <Card className="metric"><div><span className="metric-icon grammar"><BookOpen size={18} /></span><span>Completed lessons</span></div><strong>{data.total}</strong><p>In selected period</p></Card>
      <Card className="metric"><div><span className="metric-icon fluency"><Clock3 size={18} /></span><span>Practice time</span></div><strong>{timeLabel(data.minutes)}</strong><p>In selected period</p></Card>
      <Card className="metric"><div><span className="metric-icon pronunciation"><Sparkles size={18} /></span><span>Speaking assessment</span></div><strong className={data.overall === null ? 'missing' : undefined}>{scoreLabel(data.overall)}{data.overall !== null && <small> / 100</small>}</strong><p>Qualitative AI assessment</p></Card>
    </div>
    <div className="dashboard-grid">
      <Card className="speaking"><SectionHeading title="Speaking progress" copy="Qualitative AI assessments across your practice." />
        <ScoreChart points={data.trend} rubric={data.rubric} bucket={data.bucket} />
        <div className="mini-scores">{skills.map(skill => {
          const Icon = skillIcons[skill]
          return <Link to={`/${skill}`} key={skill}><span className={`metric-icon ${skill}`}><Icon size={16} /></span><span><small>{labels[skill]}</small><strong>{scoreLabel(data.averages[skill])}</strong><Delta value={data.changes[skill]} /></span></Link>
        })}</div>
      </Card>
      <Card className="weekly"><SectionHeading title="This week" copy={`${timeLabel(data.weeklyPractice.minutes)} practiced`} action={<Button size="icon" asChild><Link to="/activity" aria-label="Open activity calendar"><ArrowRight size={16} /></Link></Button>} />
        <div className="week-bars">{streak.week.map(day => <Link title={`${dayLabel(day.date)}: ${day.minutes} min, ${day.lessons} lessons`} key={day.date} className={day.date === streak.date ? 'today' : ''} to={`/activity?day=${day.date}`}><span className="bar-track"><i style={{ height: `${day.minutes / maxMinutes * 100}%` }} /></span><small>{dayLabel(day.date, { weekday: 'short' })}</small></Link>)}</div>
        <div className="streak-note"><Flame size={18} /><div><strong>{streak.today ? 'Practice recorded today' : `${hours}h left to practice today`}</strong><p>{streak.milestone ? `Next milestone: ${streak.milestone} days in a row.` : 'Keep building on your longest streak.'} {streak.days} lifetime practice days.</p></div></div>
        {additional > 0 && data.weeklyPractice.priorMinutes > 0 && <p className="weekly-summary">{timeLabel(additional)} more practice than at this point last week.</p>}
      </Card>
      <Card><SectionHeading title="Recent lessons" action={<Link className="text-link" to="/lessons">All lessons <ArrowRight size={15} /></Link>} />
        {data.recent.length ? data.recent.map(lesson => <LessonRow key={lesson.id} lesson={lesson} />) : <Empty title="Your lesson journal is empty" />}
      </Card>
      <Card><SectionHeading title="Weekly challenges" action={<Link className="text-link" to="/challenges">View all <ArrowRight size={15} /></Link>} />{data.week.challenges.slice(0, 2).map(item => <ChallengeProgress item={item} key={item.id} />)}</Card>
      <Card><SectionHeading title="Recommended focus" />{data.focus.length ? <ul className="focus-list">{data.focus.map(item => <li key={item}>{item}</li>)}</ul> : <Empty title="No focus areas recorded">Recommendations saved by your coach will appear here.</Empty>}</Card>
      <Card><SectionHeading title="Recent achievements" action={<Link className="text-link" to="/achievements">Badges <ArrowRight size={15} /></Link>} />{data.awards.length ? <div className="badges compact">{data.awards.map(award => <AwardBadge award={award} key={award.id} />)}</div> : <Empty title="Your first badge awaits">Save your first practice lesson to unlock it.</Empty>}</Card>
    </div>
  </>
}
