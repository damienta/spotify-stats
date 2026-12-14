// The web app's formatting, unchanged, so numbers read the same on both.

import type { TimeUnit } from './settings'

export function duration(minutes: number): string {
  const total = Math.round(minutes)
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m}m`
  return m === 0 ? `${h.toLocaleString()}h` : `${h.toLocaleString()}h ${m}m`
}

/** "1,766 minutes": time is always shown in minutes first. */
export function minutes(m: number): string {
  return `${count(m)} ${Math.round(m) === 1 ? 'minute' : 'minutes'}`
}

// The unit is passed in (from useSettings in the component) rather than read here, so the
// React Compiler sees it as an input and redraws when it changes in Settings.

/** Time listened in the unit chosen in Settings: "1,766 minutes" or "29h 26m". */
export function listened(m: number, unit: TimeUnit): string {
  return unit === 'hours' ? duration(m) : minutes(m)
}

/** The same time in the other unit, for brackets, or null when it would say nothing new. */
export function listenedOther(m: number, unit: TimeUnit): string | null {
  if (m < 60) return null
  return unit === 'hours' ? minutes(m) : duration(m)
}

/** A tile's label and value for time listened: "Minutes" and "342", or "Time" and "5h 42m". */
export function timeTile(m: number, unit: TimeUnit): { label: string; value: string } {
  return unit === 'hours'
    ? { label: 'Time', value: duration(m) }
    : { label: 'Minutes', value: count(m) }
}

export function count(n: number): string {
  return Math.round(n).toLocaleString()
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function ago(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000))
  if (minutes < 1) return '<1m'
  if (minutes < 60) return `${minutes}m`
  const hours = Math.round(minutes / 60)
  return hours < 24 ? `${hours}h` : `${Math.round(hours / 24)}d`
}

export function percent(rate: number | null): string {
  return rate === null ? '–' : `${Math.round(rate * 100)}%`
}

export function greeting(date = new Date()): string {
  const h = date.getHours()
  if (h < 5) return 'Up late'
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

/** "Sat 29 Nov", with the year only when it isn't this year: "Mon 17 May 2027". */
/** "Fri 30 Oct, 10:00": when tickets go on sale, in UK time. */
export function saleTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/London',
  })
}

export function gigDate(isoDate: string): string {
  const day = new Date(`${isoDate}T12:00:00`)
  const sameYear = day.getFullYear() === new Date().getFullYear()
  return day.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}
