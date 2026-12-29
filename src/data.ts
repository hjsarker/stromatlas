import { useEffect, useState } from 'react'
import { screenBorders } from './borders.mjs'
export type Metric = 'offshore' | 'onshore' | 'solar' | 'demand'
export type Row = {
  t: number
  m: (number | null)[]
  l: number | null
  r: [number, number] | null
  b: number[] | null
  borderPending?: true
  c: number | null
  price?: number | null
  offshore?: number | null
  onshore?: number | null
  solar?: number | null
  demand?: number | null
  ec?: Metric[]
}
export type Frequency = { at: number; hz: number; min: number; max: number; samples: number }
export type Snapshot = { version: 1; generated: number; rows: Row[]; frequency?: Frequency | null }
export type View = 'grid' | 'offshore' | 'borders' | 'market'
export type Lang = (english: string, german: string) => string
export const quarter = 900000
export const wind = (d: Row) => (d.m[0] != null && d.m[1] != null ? d.m[0] + d.m[1] : null)
export const total = (a: (number | null)[]) =>
  a.every((x) => x != null) ? a.reduce<number>((s, n) => s + (n ?? 0), 0) : null
export const net = (d: Row) => (d.b ? total(d.b) : null)
export const readable = (d: Row) => wind(d) != null && d.l != null && d.l > 0
const indices = { offshore: 0, onshore: 1, solar: 2 }
export function reading(row: Row, key: Metric) {
  const actual = key === 'demand' ? row.l : row.m[indices[key]]
  const source =
    actual != null
      ? row.ec?.includes(key)
        ? 'Energy-Charts'
        : 'SMARD'
      : row[key] != null
        ? 'Forecast'
        : null
  return { value: actual ?? row[key] ?? null, source }
}
export const displayedWind = (r: Row) =>
  total([reading(r, 'offshore').value, reading(r, 'onshore').value])
export const windForecast = (r: Row, view: View) =>
  view === 'offshore'
    ? reading(r, 'offshore').source === 'Forecast'
    : view === 'grid' && wind(r) == null && displayedWind(r) != null
export const displayField = (view: View, r: Row) =>
  view === 'grid'
    ? displayedWind(r)
    : view === 'offshore'
      ? reading(r, 'offshore').value
      : field(view, r)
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
  (r.borderPending == null || (r.borderPending === true && r.b === null)) &&
  (r.l === null || (number(r.l) && r.l > 0)) &&
  (r.r === null || (Array.isArray(r.r) && r.r.length === 2 && r.r.every(number))) &&
  (r.c === null || number(r.c)) &&
  (r.ec == null ||
    (Array.isArray(r.ec) &&
      r.ec.every((k) => ['offshore', 'onshore', 'solar', 'demand'].includes(k)))) &&
  (r.demand == null || (number(r.demand) && r.demand > 0)) &&
  (r.price == null || (number(r.price) && Math.abs(r.price) <= 20000)) &&
  [r.offshore, r.solar, r.onshore].every((n) => n == null || (number(n) && n >= 0))
const displayable = (r: Row) => displayedWind(r) != null && reading(r, 'demand').value != null
export function parse(s: Snapshot, allowForecast = false): Snapshot | null {
  if (s?.version !== 1 || !Number.isFinite(s.generated) || !Array.isArray(s.rows)) return null
  const rows = s.rows
    .filter((x) => valid(x) && x.t + quarter <= s.generated && x.t > s.generated - 9 * 86400000)
    .sort((a, b) => a.t - b.t)
  if (
    !rows.some(allowForecast ? displayable : readable) ||
    new Set(rows.map((r) => r.t)).size !== rows.length
  )
    return null
  const f = s.frequency
  const frequency =
    f &&
    Number.isSafeInteger(f.at) &&
    f.at <= s.generated &&
    [f.min, f.hz, f.max].every((n) => number(n) && n >= 45 && n <= 55) &&
    f.min <= f.hz &&
    f.hz <= f.max &&
    Number.isInteger(f.samples) &&
    f.samples > 0
      ? f
      : null
  // Apply the same check to older browser caches and offline snapshots.
  return { ...s, rows: screenBorders(rows), frequency }
}
export function latest(s: Snapshot) {
  const national = s.rows.filter(readable)
  const end = national.at(-1)!
  // A small lag keeps the map synchronized. A long border outage must not freeze generation.
  return national.findLast((r) => r.b && r.t >= end.t - 12 * quarter) ?? end
}
// The display can advance through a publication delay. Backup validation stays on latest().
export function displayEnd(s: Snapshot, view: View) {
  const newest = s.rows.findLast(displayable)!
  if (view === 'borders') return s.rows.findLast((r) => r.b)?.t ?? newest.t
  // Give reported wind an hour to arrive before showing a forecast in Latest.
  const observed = s.rows.findLast((r) => wind(r) != null && reading(r, 'demand').value != null)
  if (observed && newest.t - observed.t <= 4 * quarter) {
    // Older packaged replays predate the separate demand forecast.
    if (!('demand' in observed) && !observed.ec?.length) return latest(s).t
    return observed.t
  }
  return newest.t
}
export function windowFor(s: Snapshot, offset = 0, anchor = latest(s).t) {
  const end = anchor - offset * 96 * quarter
  const rows = new Map(s.rows.map((r) => [r.t, r]))
  return Array.from({ length: 96 }, (_, i): Row => {
    const t = end - (95 - i) * quarter
    return rows.get(t) ?? { t, m: Array(11).fill(null), b: null, r: null, l: null, c: null }
  })
}
export const field = (view: View, r: Row) =>
  view === 'market'
    ? (r.price ?? null)
    : view === 'borders'
      ? net(r)
      : view === 'offshore'
        ? r.m[0]
        : wind(r)
export const forecast = (r: Row, offshore: boolean) =>
  offshore
    ? (r.offshore ?? null)
    : r.offshore != null && r.onshore != null
      ? r.offshore + r.onshore
      : null
export function marketStats(rows: Row[]) {
  const prices = rows.flatMap((r) => (r.price != null ? [r.price] : []))
  const matched = rows.filter((r) => r.price != null && r.m[0] != null)
  const energy = matched.reduce((s, r) => s + r.m[0]! / 4, 0)
  const earned = matched.reduce((s, r) => s + (r.m[0]! * r.price!) / 4, 0)
  const negative = matched.reduce((s, r) => s + (r.price! < 0 ? r.m[0]! / 4 : 0), 0)
  return {
    low: prices.length ? Math.min(...prices) : null,
    high: prices.length ? Math.max(...prices) : null,
    average:
      prices.length === rows.length ? prices.reduce((s, p) => s + p, 0) / prices.length : null,
    negativeHours: prices.length === rows.length ? prices.filter((p) => p < 0).length / 4 : null,
    capture: matched.length === rows.length && energy > 0 ? earned / energy : null,
    negativeShare: matched.length === rows.length && energy > 0 ? (100 * negative) / energy : null,
    count: prices.length,
    paired: matched.length,
  }
}
export const api = 'https://stromatlas-hjsarker.vercel.app/api/grid'
const backup = 'https://raw.githubusercontent.com/hjsarker/stromatlas/snapshots/grid.json'
const cache = 'stromatlas:v2'
export function preferSnapshot(old: Snapshot | null, incoming: Snapshot) {
  if (!old) return incoming
  const a = old.rows.findLast(displayable)!.t
  const b = incoming.rows.findLast(displayable)!.t
  if (b !== a) return b > a ? incoming : old
  if (incoming.generated !== old.generated)
    return incoming.generated > old.generated ? incoming : old
  return (incoming.rows.findLast(readable)?.t ?? 0) >= (old.rows.findLast(readable)?.t ?? 0)
    ? incoming
    : old
}
function cached() {
  try {
    return parse(JSON.parse(localStorage.getItem(cache) ?? 'null'), true)
  } catch {
    return null
  }
}
// Keep map sources separate. A newer national forecast can arrive without either layer.
export type MapHistory = { borders?: Snapshot; regional?: Row }
export function rememberMap(history: MapHistory, incoming: Snapshot): MapHistory {
  const borders = incoming.rows.findLast((r) => r.b)
  const regional = incoming.rows.findLast((r) => r.r)
  const previous = history.borders?.rows.findLast((r) => r.b)
  return {
    borders:
      borders &&
      (!previous ||
        borders.t > previous.t ||
        (borders.t === previous.t && incoming.generated >= history.borders!.generated))
        ? incoming
        : history.borders,
    regional:
      regional && (!history.regional || regional.t >= history.regional.t)
        ? regional
        : history.regional,
  }
}

export function mapReadings(row: Row, history: MapHistory, replay: boolean) {
  // Replay never borrows from another interval. Reported zeros also take precedence.
  const borders = row.b || replay ? row : history.borders?.rows.findLast((r) => r.b && r.t < row.t)
  const regional =
    row.r || replay
      ? row
      : history.regional && history.regional.t < row.t
        ? history.regional
        : undefined
  return { borders, regional }
}

export function useSnapshot() {
  const [data, setData] = useState<Snapshot | null>(cached)
  const [history, setHistory] = useState<MapHistory>(() => (data ? rememberMap({}, data) : {}))
  const [status, setStatus] = useState<'updating' | 'ready' | 'saved'>('updating')
  const [refresh, request] = useState(0)
  const [time, tick] = useState(() => Date.now())
  useEffect(() => {
    let running = false,
      active = true
    const get = async (url: string) => {
      const r = await fetch(url, { signal: AbortSignal.timeout(24000), credentials: 'omit' })
      if (!r.ok) throw Error('Feed unavailable')
      const d = parse(await r.json(), url === api)
      if (!d) throw Error('Invalid snapshot')
      return d
    }
    const show = (incoming: Snapshot) => {
      if (!active) return
      setData((old) => preferSnapshot(old, incoming))
      setHistory((old) => rememberMap(old, incoming))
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
          if (Date.now() - displayEnd(d, 'grid') > 8 * 3600000) {
            const spare = await get(backup).catch(() => null)
            if (spare && active) setHistory((old) => rememberMap(old, spare))
            if (spare && preferSnapshot(d, spare) === spare) {
              d = spare
              recovery = true
            }
          } else if (!d.rows.some((r) => r.b) || !d.rows.some((r) => r.r)) {
            // A missing layer must not block current forecasts or change their timestamp.
            get(backup)
              .then((spare) => {
                if (active) setHistory((old) => rememberMap(old, spare))
              })
              .catch(() => {})
          }
        } catch {
          d = await get(backup)
          recovery = true
        }
        if (!active) return
        show(d)
        const old = cached()
        if (preferSnapshot(old, d) === d)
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
    const saved = cached()
    if (!saved || !saved.rows.some((r) => r.b) || !saved.rows.some((r) => r.r))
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
  return { data, history, status, time, retry: () => request((r) => r + 1) }
}
