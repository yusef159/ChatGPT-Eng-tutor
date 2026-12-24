import express from 'express'
import type { ErrorRequestHandler, Request, Response } from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { localDay, monday, shiftDay, validDay } from '../shared/dates.js'
import { skills } from '../shared/types.js'
import type { DateRange, Overview, Page, Skill } from '../shared/types.js'
import { activity, awards, card, challengeWeek, mean, minutes, newestRubric, official, ordered, previous, scores, skillAnalytics, streak, textKey, trend, within, words } from './analytics.js'
import { localAuth } from './auth.js'
import type { Store } from './store.js'

const settingsPatch = z.strictObject({
  displayName: z.string().trim().min(1).max(60), dailyGoal: z.number().int().min(1).max(1440),
  timezone: z.string().min(1).max(80).refine(value => {
    try { new Intl.DateTimeFormat('en', { timeZone: value }); return !/^[+-]/.test(value) } catch { return false }
  }),
  appearance: z.enum(['light', 'dark']), range: z.enum(['7', '30', '90', 'all']),
  notifications: z.boolean(), diagnostics: z.boolean(),
}).partial()
const reviewInput = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('vocabulary'), resource: z.string().regex(/^[a-f0-9]{64}$/), status: z.enum(['new', 'learning', 'mastered']), completed: z.boolean() }),
  z.strictObject({ kind: z.enum(['grammar', 'pronunciation']), resource: z.string().min(1).max(140) }),
])
class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}
function parameter(req: Request, key: string): string | undefined {
  const value = req.query[key]
  if (value === undefined) return value
  if (typeof value !== 'string' || value.length > 300) throw new HttpError(400, 'Invalid query parameter.')
  return value
}
function choice<T extends string>(req: Request, key: string, values: readonly T[], fallback: T): T {
  const value = parameter(req, key) ?? fallback
  if (!values.includes(value as T)) throw new HttpError(400, `Invalid ${key}.`)
  return value as T
}
function integer(req: Request, key: string, fallback: number, min: number, max: number) {
  const value = parameter(req, key)
  if (value === undefined) return fallback
  const numeric = Number(value)
  if (!/^\d+$/.test(value) || !Number.isInteger(numeric) || numeric < min || numeric > max) throw new HttpError(400, `Invalid ${key}.`)
  return numeric
}
function range(req: Request, today: string): DateRange {
  const from = parameter(req, 'from')
  const to = parameter(req, 'to')
  const preset = choice(req, 'range', ['7', '30', '90', 'all', 'custom'], 'all')
  if ((from && !validDay(from)) || (to && !validDay(to)) || (from && to && from > to) || (preset === 'custom' && (!from || !to))) {
    throw new HttpError(400, 'Choose a valid date range.')
  }
  if (from || to) return { from, to }
  return preset === 'all' ? {} : { from: shiftDay(today, 1 - Number(preset)), to: today }
}
function paginate<T>(rows: T[], req: Request): Page<T> {
  const page = integer(req, 'page', 1, 1, 1_000_000)
  const size = integer(req, 'size', 12, 1, 100)
  return { items: rows.slice((page - 1) * size, page * size), total: rows.length, page, size }
}
export function createApp(store: Store, options: { password: string; secure?: boolean; staticDir?: string; now?: () => Date }) {
  const app = express()
  const auth = localAuth(options.password, options.secure ?? false)
  const now = options.now ?? (() => new Date())
  app.disable('x-powered-by')
  app.use(helmet({ strictTransportSecurity: options.secure ? undefined : false, contentSecurityPolicy: {
    directives: { upgradeInsecureRequests: options.secure ? [] : null, styleSrc: ["'self'", "'unsafe-inline'"] },
  } }))
  app.get('/healthz', (_req, res) => res.json({ status: 'ok' }))
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (!['GET', 'HEAD'].includes(req.method) && (req.get('X-Coach-Request') !== '1' || req.get('Sec-Fetch-Site') === 'cross-site')) {
      return res.status(403).json({ error: 'Request origin is forbidden.' })
    }
    next()
  })
  app.use('/api', express.json({ limit: '16kb' }))
  app.post('/api/auth/login', rateLimit({ windowMs: 15 * 60_000, limit: 8, skipSuccessfulRequests: true, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many attempts. Try again later.' } }), (req, res) => {
    const { password } = z.strictObject({ password: z.string().min(1).max(1024) }).parse(req.body)
    if (!auth.login(req, res, password)) return res.status(401).json({ error: 'Incorrect password.' })
    res.json({ authenticated: true })
  })
  app.use('/api', (req, res, next) => {
    if (!auth.active(req)) return res.status(401).json({ error: 'Sign in to continue.' })
    next()
  })
  app.get('/api/auth/session', (_req, res) => res.json({ authenticated: true }))
  app.post('/api/auth/logout', (req, res) => { auth.logout(req, res); res.sendStatus(204) })
  app.post('/api/refresh', async (_req, res) => { await store.refresh(); res.sendStatus(204) })
  app.get('/api/settings', async (_req, res) => res.json(await store.settings()))
  app.patch('/api/settings', async (req, res) => res.json(await store.updateSettings(settingsPatch.parse(req.body))))
  async function context(req: Request) {
    const [settings, snapshot] = await Promise.all([store.settings(), store.lessons(false)])
    const today = localDay(now(), settings.timezone)
    const dateRange = range(req, today)
    const all = official(snapshot.rows, today)
    return { settings, today, dateRange, all, selected: all.filter(row => within(row.date, dateRange)), syncedAt: snapshot.syncedAt }
  }
  app.get('/api/dashboard/overview', async (req, res) => {
    const [{ all, selected, settings, today, dateRange, syncedAt }, review, earned] = await Promise.all([context(req), store.reviews(), store.earned()])
    const rubric = newestRubric(selected)
    const averages = scores(selected, rubric)
    const prior = previous(dateRange)
    const baseline = scores(prior ? all.filter(row => within(row.date, prior)) : [], rubric)
    const delta = (skill: Skill) => {
      const a = averages[skill]
      const b = baseline[skill]
      return a === null || b === null ? null : Math.round((a - b) * 10) / 10
    }
    const recent = ordered(selected).reverse()
    const weekStart = monday(today)
    const thisWeek = all.filter(row => within(row.date, { from: weekStart, to: today }))
    const lastWeek = all.filter(row => within(row.date, { from: shiftDay(weekStart, -7), to: shiftDay(today, -7) }))
    const result: Overview = {
      total: selected.length, minutes: minutes(selected), averages, overall: mean(Object.values(averages)),
      changes: { grammar: delta('grammar'), pronunciation: delta('pronunciation'), fluency: delta('fluency') },
      rubric, ...trend(selected, rubric, dateRange), recent: recent.slice(0, 4).map(card),
      focus: [...new Set(recent.flatMap(row => row.focus))].slice(0, 4),
      streak: streak(all, today, settings.dailyGoal), goal: settings.dailyGoal, week: challengeWeek(all, review, today),
      awards: awards(all, earned).filter(item => item.earned).sort((a, b) => b.earned!.localeCompare(a.earned!)).slice(0, 3),
      weeklyPractice: { minutes: minutes(thisWeek), priorMinutes: minutes(lastWeek) },
      syncedAt,
    }
    res.json(result)
  })
  app.get('/api/sessions', async (req, res) => {
    const { selected, settings, dateRange } = await context(req)
    const test = choice(req, 'test', ['true', 'false'], 'false') === 'true'
    if (test && !settings.diagnostics) throw new HttpError(403, 'Enable diagnostics in Settings.')
    const source = test ? (await store.lessons(true)).rows.filter(row => within(row.date, dateRange)) : selected
    const search = textKey(parameter(req, 'q') ?? '')
    const skill = choice(req, 'skill', skills, 'grammar')
    const hasScoreFilter = parameter(req, 'min') !== undefined || parameter(req, 'max') !== undefined
    const minimum = integer(req, 'min', -1, 0, 100)
    const maximum = integer(req, 'max', 100, 0, 100)
    if (minimum > maximum) throw new HttpError(400, 'Minimum score exceeds maximum.')
    const filtered = ordered(source.filter(row => textKey(row.topic).includes(search) && (
      !hasScoreFilter || row.scores[skill] !== null && row.scores[skill] >= minimum && row.scores[skill] <= maximum
    )))
    const sort = choice(req, 'sort', ['newest', 'oldest', 'topic', 'score', 'duration'], 'newest')
    if (sort === 'newest') filtered.reverse()
    if (sort === 'topic') filtered.sort((a, b) => a.topic.localeCompare(b.topic))
    if (sort === 'score') filtered.sort((a, b) => (b.scores[skill] ?? -1) - (a.scores[skill] ?? -1))
    if (sort === 'duration') filtered.sort((a, b) => (b.minutes ?? -1) - (a.minutes ?? -1))
    res.json(paginate(filtered.map(card), req))
  })
  app.get('/api/sessions/:id', async (req, res) => {
    const { all, settings } = await context(req)
    const result = all.find(row => row.id === req.params.id) ?? (settings.diagnostics ? (await store.lessons(true)).rows.find(row => row.id === req.params.id) : undefined)
    if (!result) throw new HttpError(404, 'Lesson not found.')
    res.json(result)
  })
  for (const skill of skills) app.get(`/api/analytics/${skill}`, async (req, res) => {
    const { selected, dateRange } = await context(req)
    res.json(skillAnalytics(selected, skill, dateRange))
  })
  app.get('/api/vocabulary', async (req, res) => {
    const [{ all, dateRange }, reviews] = await Promise.all([context(req), store.reviews()])
    const search = textKey(parameter(req, 'q') ?? '')
    const status = choice(req, 'status', ['all', 'new', 'learning', 'mastered'], 'all')
    const sort = choice(req, 'sort', ['newest', 'alphabetical', 'repeated'], 'newest')
    const matches = words(all, reviews).filter(item => item.lessons.some(row => within(row.date, dateRange)) &&
      (status === 'all' || item.status === status) && textKey(`${item.term} ${item.meaning ?? ''}`).includes(search))
    matches.sort((a, b) => sort === 'alphabetical' ? a.term.localeCompare(b.term) : sort === 'repeated' ? b.occurrences - a.occurrences : b.first.localeCompare(a.first))
    res.json(paginate(matches, req))
  })
  app.get('/api/streaks', async (req, res) => {
    const { all, today, settings } = await context(req)
    res.json(streak(all, today, settings.dailyGoal))
  })
  app.get('/api/achievements', async (req, res) => {
    const [{ all }, earned] = await Promise.all([context(req), store.earned()])
    res.json(awards(all, earned))
  })
  app.post('/api/achievements/sync', async (req, res) => {
    const [{ all }, earned] = await Promise.all([context(req), store.earned()])
    const candidates = awards(all, earned).filter(award => award.earned && !earned.has(award.id))
    const created = await store.saveAwards(candidates)
    res.json(candidates.filter(item => created.includes(item.id)))
  })
  app.get('/api/challenges', async (req, res) => {
    const [{ all, today }, reviews] = await Promise.all([context(req), store.reviews()])
    const dates = [...new Set([...all.map(row => monday(row.date)), ...reviews.filter(row => row.day <= today).map(row => monday(row.day))])]
    res.json({ today, current: challengeWeek(all, reviews, today), history: dates.filter(day => day < monday(today)).sort().reverse().map(day => challengeWeek(all, reviews, day)) })
  })
  app.post('/api/reviews', async (req, res) => {
    const input = reviewInput.parse(req.body)
    const { all, today } = await context(req)
    const valid = input.kind === 'vocabulary'
      ? words(all, []).some(word => word.key === input.resource)
      : all.some(row => row.feedback[input.kind as 'grammar' | 'pronunciation'].some(item => item.id === input.resource))
    if (!valid) throw new HttpError(404, 'Review item not found.')
    await store.recordReview({ ...input, status: input.kind === 'vocabulary' ? input.status : null,
      completed: input.kind === 'vocabulary' ? input.completed : true, day: today, recorded_at: now().toISOString() })
    res.sendStatus(204)
  })
  app.get('/api/activity', async (req, res) => {
    const { all, today, settings } = await context(req)
    res.json({ today, goal: settings.dailyGoal, days: [...activity(all, settings.dailyGoal).values()].sort((a, b) => a.date.localeCompare(b.date)), streak: streak(all, today, settings.dailyGoal) })
  })
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }))
  if (options.staticDir) {
    app.use(express.static(options.staticDir, { index: false, dotfiles: 'deny' }))
    app.get(/.*/, (_req, res) => res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: options.staticDir }))
  }
  const errors: ErrorRequestHandler = (error, _req, res: Response, _next) => {
    if (error instanceof HttpError) { res.status(error.status).json({ error: error.message }); return }
    if (error instanceof z.ZodError || error.type === 'entity.parse.failed') { res.status(400).json({ error: 'Check the submitted values.' }); return }
    if (error.type === 'entity.too.large') { res.status(413).json({ error: 'Request is too large.' }); return }
    res.status(503).json({ error: 'Data is temporarily unavailable. Check the backend configuration and try again.' })
  }
  app.use(errors)
  return app
}
