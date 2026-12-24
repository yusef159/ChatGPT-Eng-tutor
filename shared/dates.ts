export function localDay(now: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const get = (name: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === name)?.value
  return `${get('year')}-${get('month')}-${get('day')}`
}
export function shiftDay(day: string, amount: number): string {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}
export function validDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && shiftDay(value, 0) === value
}
export function distance(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000
}
export function monday(day: string): string {
  return shiftDay(day, -((new Date(day).getUTCDay() + 6) % 7))
}
export function nextMidnight(day: string, timezone: string): number {
  let low = Date.parse(day) - 86_400_000
  let high = Date.parse(day) + 172_800_000
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2)
    if (localDay(new Date(middle), timezone) > day) high = middle
    else low = middle
  }
  return high
}
