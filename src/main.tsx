import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useMutation, useQueryClient } from '@tanstack/react-query'
import { AudioLines, BookMarked, BookOpen, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Flag, GraduationCap, LayoutDashboard, Menu, Mic, RefreshCw, Settings2, Trophy, X } from 'lucide-react'
import type { Award, Overview, Preset, Settings } from '../shared/types.js'
import { api, query, useApi } from './api.js'
import type { Filter } from './api.js'
import { Button, Card, Empty, RequestState } from './components.js'
import { OverviewPage } from './overview.js'
import { LessonPage, LessonsPage, SkillPage, VocabularyPage } from './learning.js'
import { AchievementsPage, ActivityPage, ChallengesPage, SettingsPage } from './practice.js'
import './style.css'

const navigation = [
  { title: 'Overview', to: '/', icon: LayoutDashboard }, { title: 'Lesson History', to: '/lessons', icon: BookOpen },
  { title: 'Grammar', to: '/grammar', icon: GraduationCap }, { title: 'Pronunciation', to: '/pronunciation', icon: Mic },
  { title: 'Fluency', to: '/fluency', icon: AudioLines }, { title: 'Vocabulary', to: '/vocabulary', icon: BookMarked },
  { title: 'Activity Calendar', to: '/activity', icon: CalendarDays }, { title: 'Achievements', to: '/achievements', icon: Trophy },
  { title: 'Weekly Challenges', to: '/challenges', icon: Flag }, { title: 'Settings', to: '/settings', icon: Settings2 },
]
const mobileTabs = [
  { title: 'Overview', to: '/', icon: LayoutDashboard },
  { title: 'Lessons', to: '/lessons', icon: BookOpen },
  { title: 'Activity', to: '/activity', icon: CalendarDays },
  { title: 'Settings', to: '/settings', icon: Settings2 },
]
const presets: { value: Preset; label: string }[] = [
  { value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' },
  { value: 'all', label: 'All time' }, { value: 'custom', label: 'Custom range' },
]
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } })
const drawerViewport = '(max-width: 880px), (max-height: 500px) and (pointer: coarse) and (max-width: 960px)'

function Brand() {
  return <><img className="brand-icon" src="/icon-192.png" width={39} height={39} alt="" /><span className="brand-name">English Coach<small>Practice journal</small></span></>
}
function DateFilters({ filter, change }: { filter: Filter; change: (filter: Filter) => void }) {
  const [from, setFrom] = useState(filter.from ?? '')
  const [to, setTo] = useState(filter.to ?? '')
  const [editing, setEditing] = useState(false)
  return <div className="date-filters"><label className="date-select"><CalendarDays size={15} /><select aria-label="Analytics date range" value={editing ? 'custom' : filter.preset} onChange={event => {
    const preset = event.target.value as Preset
    setEditing(preset === 'custom')
    if (preset !== 'custom') change({ preset })
  }}>{presets.map(preset => <option value={preset.value} key={preset.value}>{preset.label}</option>)}</select><ChevronDown size={13} /></label>
    {filter.preset === 'custom' && !editing && <Button className="custom-edit" onClick={() => setEditing(true)}>{filter.from} – {filter.to}</Button>}
    {editing && <form className="custom-range" onSubmit={event => { event.preventDefault(); change({ preset: 'custom', from, to }); setEditing(false) }}><label>From<input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} required /></label><label>To<input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} required /></label><Button type="button" onClick={() => setEditing(false)}>Cancel</Button><Button type="submit">Apply</Button></form>}
  </div>
}
function Workspace({ settings }: { settings: Settings }) {
  const [override, setOverride] = useState<Filter>()
  const filter = override ?? { preset: settings.range }
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(false)
  const drawerClose = useRef<HTMLButtonElement>(null)
  const drawerTrigger = useRef<HTMLButtonElement>(null)
  const [notice, setNotice] = useState('')
  const [syncIssue, setSyncIssue] = useState(false)
  const location = useLocation()
  const cache = useQueryClient()
  const overview = useApi<Overview>(query('/dashboard/overview', filter))
  const refresh = useMutation({
    mutationFn: () => api('/refresh', 'POST'),
    onSuccess: () => cache.invalidateQueries(),
  })
  const syncTimestamp = overview.data?.syncedAt
  useLayoutEffect(() => {
    if (matchMedia(drawerViewport).matches) window.scrollTo(0, 0)
  }, [location.pathname])
  useEffect(() => {
    document.documentElement.dataset.theme = settings.appearance
    const theme = document.querySelector('meta[name="theme-color"]')
    theme?.setAttribute('content', settings.appearance === 'dark' ? '#121a16' : '#f6f7f2')
    return () => {
      delete document.documentElement.dataset.theme
      theme?.setAttribute('content', '#f6f7f2')
    }
  }, [settings.appearance])
  useEffect(() => {
    if (!syncTimestamp) return
    let active = true
    void api<Award[]>('/achievements/sync', 'POST').then(items => {
      if (!active) return
      setSyncIssue(false)
      if (items.length) {
        if (settings.notifications) setNotice(items.length === 1 ? `Achievement unlocked: ${items[0].title}!` : `${items.length} achievements unlocked!`)
        void cache.invalidateQueries({ queryKey: ['/achievements'] })
      }
    }).catch(() => { if (active) setSyncIssue(true) })
    return () => { active = false }
  }, [syncTimestamp, settings.notifications, cache])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 6500)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    if (!mobile) return
    const viewport = matchMedia(drawerViewport)
    const onResize = () => { if (!viewport.matches) setMobile(false) }
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMobile(false) }
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    drawerClose.current?.focus()
    viewport.addEventListener('change', onResize)
    window.addEventListener('keydown', close)
    return () => {
      document.body.style.overflow = overflow
      viewport.removeEventListener('change', onResize)
      window.removeEventListener('keydown', close)
      drawerTrigger.current?.focus()
    }
  }, [mobile])
  function openMenu(event: MouseEvent<HTMLButtonElement>) {
    drawerTrigger.current = event.currentTarget
    setMobile(true)
  }
  const page = navigation.find(item => item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to))
  const dated = ['/', '/lessons', '/grammar', '/pronunciation', '/fluency', '/vocabulary'].includes(location.pathname)
  const filterKey = JSON.stringify(filter)
  return <div className={`workspace ${collapsed ? 'collapsed' : ''} ${mobile ? 'mobile-open' : ''}`}>
    <a className="skip" href="#main" inert={mobile}>Skip to content</a>{mobile && <div className="nav-overlay" aria-hidden="true" onClick={() => setMobile(false)} />}
    <aside className="sidebar" id="sidebar">
      <div className="sidebar-header"><Link className="brand" to="/" onClick={() => setMobile(false)} title="English Coach"><Brand /></Link>
        <button type="button" ref={drawerClose} className="drawer-close button icon-button" aria-label="Close navigation" onClick={() => setMobile(false)}><X size={20} /></button></div>
      <nav aria-label="Primary navigation">{navigation.map(({ title, to, icon: Icon }, index) => <NavLink className={`nav-item ${[2, 6, 9].includes(index) ? 'nav-break' : ''}`} key={to} to={to} end={to === '/'} aria-label={title} title={title} onClick={() => setMobile(false)}><Icon size={18} /><span>{title}</span></NavLink>)}</nav>
      <div className="sidebar-bottom"><div className="profile"><div className="avatar">{settings.displayName.slice(0, 1).toUpperCase()}</div><span><strong>{settings.displayName}</strong><small>Personal workspace</small></span></div>
        <Button className="collapse-button" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <ChevronRight size={16} /> : <><ChevronLeft size={16} /> <span>Collapse sidebar</span></>}</Button>
      </div>
    </aside>
    <div className="workspace-content" inert={mobile}>
      <header className="topbar"><div className="topbar-title"><Button className="menu-button icon-button" aria-label="Toggle navigation" aria-expanded={mobile} aria-controls="sidebar" onClick={openMenu}><Menu size={20} /></Button><span>{page?.title ?? 'English Coach'}</span></div>
        <div className="toolbar"><span className={`connection ${overview.isError || refresh.isError ? 'offline' : ''}`} title={syncTimestamp ? `Last synced ${new Date(syncTimestamp).toLocaleString('en', { timeZone: settings.timezone })}` : undefined}><i />{overview.isError || refresh.isError ? 'Sync unavailable' : overview.isPending ? 'Connecting' : 'Synced'}</span>
          <Button className="icon-button refresh" aria-label="Refresh data" title="Refresh data" disabled={refresh.isPending} onClick={() => refresh.mutate()}><RefreshCw size={16} className={refresh.isPending ? 'spinning' : ''} /></Button>
          {dated && <DateFilters filter={filter} change={setOverride} />}
        </div>
      </header>
      <main id="main" className="main" tabIndex={-1}>
        {refresh.isError && <p className="notice-error" role="alert">{refresh.error.message}</p>}
        {syncIssue && <p className="notice-error" role="alert">Achievement synchronization is unavailable. Use Refresh to retry.</p>}
        <Routes>
          <Route path="/" element={<RequestState result={overview}>{data => <OverviewPage data={data} settings={settings} />}</RequestState>} />
          <Route path="/lessons" element={<LessonsPage key={filterKey} filter={filter} settings={settings} />} />
          <Route path="/lessons/:id" element={<LessonPage />} />
          <Route path="/grammar" element={<SkillPage key={`grammar${filterKey}`} skill="grammar" filter={filter} />} />
          <Route path="/pronunciation" element={<SkillPage key={`pronunciation${filterKey}`} skill="pronunciation" filter={filter} />} />
          <Route path="/fluency" element={<SkillPage key={`fluency${filterKey}`} skill="fluency" filter={filter} />} />
          <Route path="/vocabulary" element={<VocabularyPage key={filterKey} filter={filter} />} />
          <Route path="/activity" element={<ActivityPage />} /><Route path="/achievements" element={<AchievementsPage />} /><Route path="/challenges" element={<ChallengesPage />} />
          <Route path="/settings" element={<SettingsPage settings={settings} />} />
          <Route path="*" element={<Card><Empty title="Page not found"><Link className="text-link" to="/">Back to overview</Link></Empty></Card>} />
        </Routes>
        <footer>{syncTimestamp ? `Last synchronized ${new Date(syncTimestamp).toLocaleString('en', { timeZone: settings.timezone, dateStyle: 'medium', timeStyle: 'short' })}` : 'English Coach'} · {settings.timezone}</footer>
      </main>
      <nav className="mobile-tabs" aria-label="Quick navigation">
        {mobileTabs.map(({ title, to, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'}><Icon size={19} aria-hidden="true" /><span>{title}</span></NavLink>)}
        <button type="button" aria-label="Toggle navigation" aria-expanded={mobile} aria-controls="sidebar" onClick={openMenu}><Menu size={19} aria-hidden="true" /><span>More</span></button>
      </nav>
      {notice && <div className="toast" role="status"><Trophy size={18} />{notice}<button aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={16} /></button></div>}
    </div>
  </div>
}
function App() {
  const settings = useApi<Settings>('/settings')
  return <RequestState result={settings}>{data => <Workspace settings={data} />}</RequestState>
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><BrowserRouter><App /></BrowserRouter></QueryClientProvider>)
