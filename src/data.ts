import { useEffect, useState } from 'react'
export type Row = {
  t: number
  m: (number | null)[]
  l: number | null
  r: [number, number] | null
  b: number[] | null
  c: number | null
}
export type Snapshot = { version: 1; generated: number; rows: Row[] }
export type View = 'grid' | 'offshore' | 'borders'
export type Lang = (english: string, german: string) => string
export const quarter = 900000
export const wind = (d: Row) => (d.m[0] != null && d.m[1] != null ? d.m[0] + d.m[1] : null)
export const total = (a: (number | null)[]) =>
  a.every((x) => x != null) ? a.reduce<number>((s, n) => s + (n ?? 0), 0) : null
export const net = (d: Row) => (d.b ? total(d.b) : null)
export const readable = (d: Row) => wind(d) != null && d.l != null && d.l > 0
export const stamp = (time: number, long = false, de = false) =>
  new Intl.DateTimeFormat(de ? 'de-DE' : 'en-GB', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(long ? { day: 'numeric', month: 'short' } : {}),
  }).format(time)
export const zone = (t: number) =>
  new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', timeZoneName: 'short' })
    .formatToParts(t)
    .find((x) => x.type === 'timeZoneName')?.value === 'MESZ'
    ? 'CEST'
    : 'CET'
export const mw = (x: number | null, de = false, decimals = 0) =>
  x == null
    ? '…'
    : x.toLocaleString(de ? 'de-DE' : 'en-GB', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
export const gw = (x: number | null, de = false, digits = 1) =>
  x == null ? '…' : mw(x / 1000, de, digits)
const number = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 200000
const valid = (r: Row) =>
  r &&
  Number.isSafeInteger(r.t) &&
  r.t % quarter === 0 &&
  Array.isArray(r.m) &&
  r.m.length === 11 &&
  r.m.every((n) => n === null || (number(n) && n >= 0)) &&
  (r.b === null || (Array.isArray(r.b) && r.b.length === 11 && r.b.every(number))) &&
  (r.l === null || (number(r.l) && r.l > 0)) &&
  (r.r === null || (Array.isArray(r.r) && r.r.length === 2 && r.r.every(number))) &&
  (r.c === null || number(r.c))
export function parse(s: Snapshot): Snapshot | null {
  if (s?.version !== 1 || !Number.isFinite(s.generated) || !Array.isArray(s.rows)) return null
  const rows = s.rows
    .filter((x) => valid(x) && x.t + quarter <= s.generated && x.t > s.generated - 3 * 86400000)
    .sort((a, b) => a.t - b.t)
  if (!rows.some(readable) || new Set(rows.map((r) => r.t)).size !== rows.length) return null
  return { ...s, rows }
}
export function latest(s: Snapshot) {
  const national = s.rows.filter(readable)
  const end = national.at(-1)!
  // A small lag keeps the map synchronized. A long border outage must not freeze generation.
  return national.findLast((r) => r.b && r.t >= end.t - 12 * quarter) ?? end
}
export function windowFor(s: Snapshot) {
  const end = latest(s).t
  const rows = new Map(s.rows.map((r) => [r.t, r]))
  return Array.from({ length: 96 }, (_, i): Row => {
    const t = end - (95 - i) * quarter
    return rows.get(t) ?? { t, m: Array(11).fill(null), b: null, r: null, l: null, c: null }
  })
}
const api = 'https://stromatlas-hjsarker.vercel.app/api/grid'
const backup = 'https://raw.githubusercontent.com/hjsarker/stromatlas/snapshots/grid.json'
const cache = 'stromatlas:v1'
function cached() {
  try {
    return parse(JSON.parse(localStorage.getItem(cache) ?? 'null'))
  } catch {
    return null
  }
}
export function useSnapshot() {
  const [data, setData] = useState<Snapshot | null>(cached)
  const [status, setStatus] = useState<'updating' | 'ready' | 'saved'>('updating')
  const [refresh, request] = useState(0)
  const [time, tick] = useState(() => Date.now())
  useEffect(() => {
    let running = false,
      active = true
    const get = async (url: string) => {
      const r = await fetch(url, { signal: AbortSignal.timeout(24000), credentials: 'omit' })
      if (!r.ok) throw Error('Feed unavailable')
      const d = parse(await r.json())
      if (!d) throw Error('Invalid snapshot')
      return d
    }
    const show = (incoming: Snapshot) => {
      if (!active) return
      setData((old) =>
        old &&
        (latest(old).t > latest(incoming).t ||
          (latest(old).t === latest(incoming).t && old.generated > incoming.generated))
          ? old
          : incoming,
      )
    }
    const update = async () => {
      if (running || !active || document.hidden) return
      running = true
      setStatus('updating')
      try {
        let d: Snapshot
        let recovery = false
        try {
          d = await get(api)
          if (Date.now() - latest(d).t > 8 * 3600000) {
            const spare = await get(backup).catch(() => null)
            if (spare && latest(spare).t > latest(d).t) {
              d = spare
              recovery = true
            }
          }
        } catch {
          d = await get(backup)
          recovery = true
        }
        if (!active) return
        show(d)
        const old = cached()
        if (
          !old ||
          latest(d).t > latest(old).t ||
          (latest(d).t === latest(old).t && d.generated >= old.generated)
        )
          try {
            localStorage.setItem(cache, JSON.stringify(d))
          } catch {}
        setStatus(recovery ? 'saved' : 'ready')
      } catch {
        if (active) setStatus('saved')
      } finally {
        running = false
        if (active) tick(Date.now())
      }
    }
    if (!cached())
      get('./archive.json')
        .then(show)
        .catch(() => {})
    update()
    const poll = window.setInterval(update, 300000)
    const timer = window.setInterval(() => tick(Date.now()), 30000)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('online', update)
    return () => {
      active = false
      clearInterval(poll)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('online', update)
    }
  }, [refresh])
  return { data, status, time, retry: () => request((r) => r + 1) }
}
