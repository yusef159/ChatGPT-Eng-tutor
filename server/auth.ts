import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import type { Request, Response } from 'express'

const ttl = 12 * 60 * 60 * 1000
export function localAuth(password: string, secure: boolean) {
  const salt = randomBytes(32)
  const expected = scryptSync(password, salt, 32)
  const sessions = new Map<string, number>()
  const name = secure ? '__Host-coach' : 'coach'
  const cookie = { httpOnly: true, secure, sameSite: 'strict' as const, path: '/' }
  const token = (req: Request) => req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith(`${name}=`))?.slice(name.length + 1) ?? ''
  return {
    active(req: Request) {
      const id = token(req)
      const expires = sessions.get(id)
      if (expires === undefined || expires <= Date.now()) {
        sessions.delete(id)
        return false
      }
      return true
    },
    login(req: Request, res: Response, attempt: string) {
      if (!timingSafeEqual(scryptSync(attempt, salt, 32), expected)) return false
      sessions.delete(token(req))
      for (const [id, expires] of sessions) if (expires <= Date.now()) sessions.delete(id)
      const id = randomBytes(32).toString('base64url')
      sessions.set(id, Date.now() + ttl)
      if (sessions.size > 100) sessions.delete(sessions.keys().next().value!)
      res.cookie(name, id, { ...cookie, maxAge: ttl })
      return true
    },
    logout(req: Request, res: Response) {
      sessions.delete(token(req))
      res.clearCookie(name, cookie)
    },
  }
}
