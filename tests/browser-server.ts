import { resolve } from 'node:path'
import { createApp } from '../server/app.js'
import { memoryStore, practiceRows, testingPassword } from './fixtures.js'

const options = { password: testingPassword, now: () => new Date('2026-12-24T14:00:00Z'), staticDir: resolve('dist/web') }
createApp(memoryStore(practiceRows, { displayName: 'Alex' }), options).listen(4173, '127.0.0.1')
createApp(memoryStore(practiceRows.filter(row => row.test)), options).listen(4174, '127.0.0.1')
