import { resolve } from 'node:path'
import { z } from 'zod'
import { createApp } from './app.js'
import { supabaseStore } from './store.js'

const configuration = z.object({
  SUPABASE_URL: z.url().refine(url => url.startsWith('https://')),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).refine(key => !key.startsWith('replace-')),
  COACH_PASSWORD: z.string().min(16).max(1024).refine(value => !value.startsWith('replace-')),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  TZ: z.string().default('Asia/Jerusalem').refine(value => {
    try { new Intl.DateTimeFormat('en', { timeZone: value }); return true } catch { return false }
  }),
  BIND_HOST: z.string().default('127.0.0.1'),
  SECURE_COOKIE: z.enum(['true', 'false']).default('false'),
}).safeParse(process.env)
if (!configuration.success) {
  console.error('Check the backend configuration:', configuration.error.issues.map(issue => issue.path.join('.')).join(', '))
  process.exit(1)
}
const config = configuration.data
const store = supabaseStore(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, config.TZ)
const app = createApp(store, { password: config.COACH_PASSWORD, secure: config.SECURE_COOKIE === 'true', staticDir: resolve('dist/web') })
app.listen(config.PORT, config.BIND_HOST, () => console.log(`English Coach listening on port ${config.PORT}`))
