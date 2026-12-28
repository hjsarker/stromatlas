import { screenBorders } from '../src/borders.mjs'

// All dates represent interval starts. Keep distinct series independently nullable.
export const sources = [
  [1225, 'DE'],
  [4067, 'DE'],
  [4068, 'DE'],
  [4066, 'DE'],
  [1226, 'DE'],
  [1228, 'DE'],
  [1223, 'DE'],
  [4069, 'DE'],
  [4071, 'DE'],
  [4070, 'DE'],
  [1227, 'DE'],
  [410, 'DE'],
  [1225, 'TenneT'],
  [1225, '50Hertz'],
]
export const neighbours = [
  'austria',
  'belgium',
  'czech_republic',
  'denmark',
  'france',
  'luxembourg',
  'netherlands',
  'norway',
  'poland',
  'sweden',
  'switzerland',
]
const STEP = 900000
const root = 'https://www.smard.de/app/chart_data/'
const isoDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' })
const memo = new Map()
let last, pending
const fresh = (n, limit = 150000) => Number.isFinite(n) && Math.abs(n) <= limit
const round = (n) => Math.round(n * 100) / 100

async function request(url, ttl = 240000) {
  const cached = memo.get(url)
  if (cached?.expires > Date.now()) return cached.json
  for (let n = 0; n < 2; n++) {
    try {
      const r = await fetch(url, {
        signal: AbortSignal.timeout(5200),
        headers: { Accept: 'application/json' },
      })
      if (!r.ok) throw Error(String(r.status))
      const json = await r.json()
      if (!json || ![json.series, json.timestamps, json.data].some(Array.isArray))
        throw Error('format')
      if (memo.size > 100) memo.delete(memo.keys().next().value)
      memo.set(url, { json, expires: Date.now() + ttl, seen: Date.now() })
      return json
    } catch (e) {
      if (n === 0) await new Promise((resolve) => setTimeout(resolve, 300))
      else if (cached && Date.now() - cached.seen < 86400000) return cached.json
      else throw e
    }
  }
}

export function smard(blocks, price = false) {
  const points = new Map()
  for (const block of blocks) {
    for (const entry of block?.series ?? []) {
      if (!Array.isArray(entry)) continue
      const [t, value] = entry
      if (
        Number.isSafeInteger(t) &&
        t % STEP === 0 &&
        fresh(value, price ? 20000 : 37500) &&
        (price || value >= 0)
      )
        points.set(t, price ? value : round(value * 4)) // MWh for a quarter hour -> mean MW
    }
  }
  return points
}

export function exchanges(feed) {
  const points = new Map()
  if (
    feed?.unit !== 'GW' ||
    feed.country !== 'de' ||
    feed.endpoint !== 'cbpf' ||
    feed.interval_minutes !== 15
  )
    return points
  for (const item of feed.data ?? []) {
    const t = Date.parse(item.timestamp),
      v = item.values ?? {}
    const numbers = neighbours.map((k) => v[k])
    if (t % STEP || !Number.isFinite(t) || !numbers.every((x) => fresh(x, 25)) || !fresh(v.sum, 60))
      continue
    // Reject partial or inconsistent foreign totals, allowing for rounding to MW.
    if (Math.abs(numbers.reduce((a, b) => a + b, 0) - v.sum) > 0.012) continue
    points.set(
      t,
      numbers.map((x) => Math.round(x * 1000)),
    )
  }
  return points
}

// Frequency is a separate, timestamped observation. Never bind it to a replay row.
export function frequencyAt(feed, now) {
  if (
    feed?.endpoint !== 'frequency' ||
    feed.unit !== 'Hz' ||
    feed.country !== 'de' ||
    !Array.isArray(feed.data)
  )
    return null
  const samples = new Map()
  for (const point of feed.data) {
    const t = Date.parse(point?.timestamp),
      hz = point?.values?.frequency
    if (t <= now && t > now - 3600000 && fresh(hz, 55) && hz >= 45) samples.set(t, hz)
  }
  const times = [...samples.keys()].sort((a, b) => a - b)
  const at = times.at(-1)
  if (!at || now - at > 20 * 60000) return null
  const window = times.filter((t) => t > at - 900000).map((t) => samples.get(t))
  return {
    at,
    hz: samples.get(at),
    min: Math.min(...window),
    max: Math.max(...window),
    samples: window.length,
  }
}

const metrics = ['offshore', 'onshore', 'solar', 'demand']

function publicPower(feed) {
  const points = new Map()
  if (
    feed?.endpoint !== 'public_power' ||
    feed.unit !== 'MW' ||
    feed.country !== 'de' ||
    feed.interval_minutes !== 15 ||
    !Array.isArray(feed.data)
  )
    return points
  for (const p of feed.data) {
    const t = Date.parse(p?.timestamp)
    if (!Number.isSafeInteger(t) || t % STEP) continue
    const v = p?.values ?? {}
    const numbers = [v.wind_offshore, v.wind_onshore, v.solar, v.load]
    points.set(
      t,
      numbers.map((n, i) =>
        fresh(n, i === 0 ? 30000 : 150000) && (i === 3 ? n > 0 : n >= 0) ? n : null,
      ),
    )
  }
  return points
}

export function assemble(fields, cbpf, check, now, options = {}) {
  const flow = exchanges(cbpf)
  const secondary = publicPower(check)
  const end = Math.floor(now / STEP) * STEP
  const rows = []
  for (let t = end - STEP * 720; t < end; t += STEP) {
    const values = fields.map((f) => f?.get(t) ?? null)
    const alt = secondary.get(t)
    const ec = []
    if (values[11] === 0) values[11] = null
    for (const [i, index] of [0, 1, 2, 11].entries()) {
      if (values[index] == null && alt?.[i] != null) {
        values[index] = alt[i]
        ec.push(metrics[i])
      }
    }
    const mix = values.slice(0, 11)
    const parts = values.slice(12)
    if (
      values.every((v) => v == null) &&
      !flow.has(t) &&
      !options.price?.has(t) &&
      !metrics.some((key) => options[key]?.has(t))
    )
      continue
    const regional =
      parts.every((n) => n != null) &&
      values[0] != null &&
      Math.abs(parts[0] + parts[1] - values[0]) < 0.2
    rows.push({
      t,
      m: mix,
      l: values[11],
      r: regional ? parts : null,
      b: flow.get(t) ?? null,
      c: alt?.[0] ?? null,
      ...(ec.length ? { ec } : {}),
      demand: options.demand?.get(t) || null,
      price: options.price?.get(t) ?? null,
      offshore: options.offshore?.get(t) ?? null,
      solar: options.solar?.get(t) ?? null,
      onshore: options.onshore?.get(t) ?? null,
    })
  }
  return {
    version: 1,
    generated: now,
    rows: screenBorders(rows),
    frequency: options.frequency ?? null,
  }
}

// SMARD publishes weekly blocks independently, including at the Monday rollover.
async function seriesFor([id, area], start, now, read, report) {
  const base = root + id + '/' + area + '/'
  const index = await read(base + 'index_quarterhour.json', 240000)
  if (!Array.isArray(index?.timestamps)) throw Error('missing weekly index')
  const weeks = [
    ...new Set(index.timestamps.filter((x) => Number.isSafeInteger(x) && x <= now)),
  ].sort((a, b) => a - b)
  const blocks = weeks.slice(
    Math.max(
      0,
      weeks.findLastIndex((x) => x <= start),
    ),
  )
  if (!blocks.length || blocks.length > 3) throw Error('invalid weekly index')
  const prefix = base + id + '_' + area + '_quarterhour_'
  const data = await Promise.all(
    blocks.map(async (stamp) => {
      try {
        const block = await read(
          prefix + stamp + '.json',
          stamp === weeks.at(-1) ? 240000 : 3600000,
        )
        if (!Array.isArray(block?.series)) throw Error('missing series')
        return block
      } catch (error) {
        report(id, area, 'block ' + stamp + ': ' + error.message)
        return null
      }
    }),
  )
  return smard(data, id === 4169)
}

export async function collect(now = Date.now(), read = request, report = () => {}) {
  const start = now - 180 * 3600000
  const ec = async (path) =>
    read(
      'https://api.energy-charts.info/v2/' +
        path +
        '?country=de&start=' +
        isoDay.format(start) +
        '&end=' +
        isoDay.format(now),
    ).catch(() => null)
  const until = Math.floor(now / 60000) * 60
  const frequency = read(
    'https://api.energy-charts.info/v2/frequency?region=DE-Freiburg&start=' +
      (until - 2100) +
      '&end=' +
      until,
  )
    .then((d) => frequencyAt(d, now))
    .catch(() => null)
  const borders = ec('cbpf'),
    check = ec('public_power')
  const fields = await Promise.all(
    [...sources, [4169, 'DE-LU'], [3791, 'DE'], [125, 'DE'], [123, 'DE'], [411, 'DE']].map(
      ([id, area]) =>
        seriesFor([id, area], start, now, read, report).catch((error) => {
          report(id, area, 'index: ' + error.message)
          return new Map()
        }),
    ),
  )
  return assemble(fields.slice(0, 14), await borders, await check, now, {
    price: fields[14],
    offshore: fields[15],
    solar: fields[16],
    onshore: fields[17],
    demand: fields[18],
    frequency: await frequency,
  })
}

export function merge(prior, incoming) {
  const old = new Map(prior?.rows?.map((row) => [row.t, row]))
  for (const row of incoming.rows) {
    const before = old.get(row.t)
    if (before) {
      // Never downgrade a previously reported SMARD value during a partial outage.
      const ec = new Set(row.ec)
      const retain = (key, value, priorValue) => {
        if (priorValue == null || (value != null && (!ec.has(key) || before.ec?.includes(key))))
          return value
        if (before.ec?.includes(key)) ec.add(key)
        else ec.delete(key)
        return priorValue
      }
      const offshore = row.m[0]
      row.m = row.m.map((n, i) => (i < 3 ? retain(metrics[i], n, before.m[i]) : (n ?? before.m[i])))
      row.l = retain('demand', row.l, before.l)
      if (ec.size) row.ec = [...ec]
      else delete row.ec
      if (offshore !== row.m[0]) row.r = null
      if (row.m[0] === before.m[0]) row.r ??= before.r
      if (!row.b && !row.borderPending) {
        row.b = before.b
        if (before.borderPending) row.borderPending = true
      }
      row.c ??= before.c
      for (const field of ['price', ...metrics])
        if (before[field] != null) row[field] ??= before[field]
    }
    old.set(row.t, row)
  }
  return {
    ...incoming,
    rows: screenBorders(
      [...old.values()]
        .filter((r) => r.t >= incoming.generated - 181 * 3600000)
        .sort((a, b) => a.t - b.t),
    ),
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end()
  try {
    if (!last || Date.now() - last.generated > 240000) {
      pending ??= collect()
        .then((newData) => {
          const combined = merge(last, newData)
          if (
            !combined.rows.some(
              (r) =>
                (r.m[0] ?? r.offshore) != null &&
                (r.m[1] ?? r.onshore) != null &&
                (r.l ?? r.demand) > 0,
            )
          )
            throw Error('Missing wind or demand')
          last = combined
        })
        .finally(() => {
          pending = null
        })
      await pending
    }
  } catch (e) {
    console.warn('StromAtlas feed unavailable:', e.message)
  }
  if (!last) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(503).json({ error: 'Data temporarily unavailable' })
  }
  res.setHeader('Cache-Control', 'public, max-age=60')
  res.setHeader(
    'Vercel-CDN-Cache-Control',
    'public, s-maxage=300, stale-while-revalidate=900, stale-if-error=86400',
  )
  return res.status(200).json(last)
}
