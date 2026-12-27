import { readFileSync } from 'node:fs'
const bundled = JSON.parse(readFileSync(new URL('../public/fleet.json', import.meta.url), 'utf8'))
const registerURL = 'https://raw.githubusercontent.com/hjsarker/stromatlas/snapshots/fleet.json'
// Newly registered wind farms get weather without a code release.
export async function weatherLocations(read = fetch) {
  try {
    const response = await read(registerURL, { signal: AbortSignal.timeout(2400) })
    if (!response.ok) return bundled.sea
    const d = await response.json()
    if (
      d?.version === 1 &&
      /^20\d{6}$/.test(d.date) &&
      d.date > bundled.date &&
      Array.isArray(d.sea) &&
      d.sea.length >= 28 &&
      d.sea.length < 200 &&
      d.sea.every(
        (row) =>
          Array.isArray(row) &&
          typeof row[0] === 'string' &&
          row[0].length > 0 &&
          row[0].length < 120 &&
          Number.isFinite(row[1]) &&
          row[1] > 4.8 &&
          row[1] < 15.5 &&
          Number.isFinite(row[2]) &&
          row[2] > 53.25 &&
          row[2] < 56.4,
      ) &&
      new Set(d.sea.map((row) => row[0])).size === d.sea.length
    )
      return d.sea
  } catch {}
  return bundled.sea
}
const HOUR = 3600000
let last, pending
export function alignWind(farm, loc) {
  const hour = loc?.hourly,
    units = loc?.hourly_units
  if (
    !Array.isArray(hour?.time) ||
    units?.wind_speed_100m !== 'm/s' ||
    units?.wind_direction_100m !== '°' ||
    units.time !== 'unixtime' ||
    loc.utc_offset_seconds !== 0
  )
    return null
  const dx = (loc.longitude - farm[1]) * 0.6,
    dy = loc.latitude - farm[2]
  if (!(Math.hypot(dx, dy) < 0.22)) return null
  const series = []
  for (const [i, t] of hour.time.entries()) {
    const s = hour.wind_speed_100m?.[i],
      d = hour.wind_direction_100m?.[i]
    if (
      Number.isSafeInteger(t) &&
      t % 3600 === 0 &&
      Number.isFinite(s) &&
      s >= 0 &&
      s < 100 &&
      Number.isFinite(d) &&
      d >= 0 &&
      d <= 360
    )
      series.push([t * 1000, s, d])
  }
  if (!series.length) return null
  return { name: farm[0], lat: loc.latitude, lon: loc.longitude, series }
}
export async function collectWind(read = fetch) {
  const farms = await weatherLocations(read)
  const groups = []
  for (let i = 0; i < farms.length; i += 9) groups.push(farms.slice(i, i + 9))
  const batches = await Promise.allSettled(
    groups.map(async (batch) => {
      const params = new URLSearchParams({
        latitude: batch.map((r) => r[2]).join(','),
        longitude: batch.map((r) => r[1]).join(','),
        hourly: 'wind_speed_100m,wind_direction_100m',
        wind_speed_unit: 'ms',
        cell_selection: 'sea',
        timeformat: 'unixtime',
        past_days: '8',
        forecast_days: '1',
      })
      const r = await read('https://api.open-meteo.com/v1/forecast?' + params, {
        signal: AbortSignal.timeout(8500),
      })
      if (!r.ok) throw Error('Weather source unavailable')
      let values = await r.json()
      if (!Array.isArray(values)) values = [values]
      return batch.map((f, i) => alignWind(f, values[i])).filter(Boolean)
    }),
  )
  const data = batches.flatMap((b) => (b.status === 'fulfilled' ? b.value : []))
  if (!data.length) throw Error('Wind data unavailable')
  return { generated: Date.now(), data }
}
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (!['GET', 'HEAD'].includes(req.method)) return res.status(405).end()
  if (!last || Date.now() - last.generated > 2 * HOUR) {
    pending ??= collectWind()
      .then((s) => (last = s))
      .finally(() => {
        pending = null
      })
    await pending.catch(() => null)
  }
  if (!last || Date.now() - last.generated > 12 * HOUR) {
    res.setHeader('Cache-Control', 'public, max-age=300')
    return res.status(503).json({ error: 'Weather unavailable' })
  }
  res.setHeader('Cache-Control', 'public, max-age=1800')
  res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=7200, stale-while-revalidate=1800')
  return res.status(200).json(last)
}
