import { useQuery } from '@tanstack/react-query'
import type { DateRange, Preset } from '../shared/types.js'

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}
export async function api<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method, credentials: 'same-origin',
    headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json', 'X-Coach-Request': '1' },
    body: data === undefined ? undefined : JSON.stringify(data),
  })
  if (response.status === 204) return undefined as T
  const result = await response.json().catch(() => null)
  if (result === null) throw new ApiError(response.status, 'The dashboard backend is unavailable.')
  if (!response.ok) throw new ApiError(response.status, result.error ?? 'Try again.')
  return result as T
}
export function useApi<T>(path: string) {
  return useQuery({ queryKey: [path], queryFn: () => api<T>(path) })
}
export interface Filter extends DateRange { preset: Preset }
export function query(path: string, filter?: Filter, parameters: Record<string, string | number | undefined> = {}) {
  const qs = new URLSearchParams()
  if (filter && filter.preset !== 'custom') qs.set('range', filter.preset)
  if (filter?.preset === 'custom' && filter.from && filter.to) {
    qs.set('range', 'custom'); qs.set('from', filter.from); qs.set('to', filter.to)
  }
  for (const [key, value] of Object.entries(parameters)) if (value !== undefined && value !== '') qs.set(key, String(value))
  return qs.size ? `${path}?${qs}` : path
}
