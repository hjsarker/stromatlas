import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { smard, exchanges, merge, assemble, neighbours, collect, sources } from '../api/grid.mjs'
import { windowFor, wind, parse, latest, quarter as step, total, stamp, zone } from '../src/data.ts'
const ts = Date.parse('2026-10-25T00:00:00Z')
const mix = Array(11).fill(2000)
const row = (t) => ({ t, m: mix, l: 35000, b: Array(11).fill(0), r: [1500, 500], c: null })
const foreign = { endpoint: 'cbpf', country: 'de', unit: 'GW', interval_minutes: 15 }
const border = (values = {}) => ({
  ...foreign,
  data: [
    {
      timestamp: new Date(ts).toISOString(),
      values: {
        ...Object.fromEntries(neighbours.map((k) => [k, 0])),
        poland: -0.87,
        france: 2.1,
        sum: 1.23,
        ...values,
      },
    },
  ],
})
const archive = JSON.parse(readFileSync('public/archive.json'))
test('convert MWh to average MW, reject malformed intervals, retain zero', () => {
  const m = smard([
    {
      series: [
        [ts, 20.23],
        [ts + 1, 333],
        [ts + step, 0],
        [ts + 2 * step, null],
        [ts + 3 * step, -1],
        [ts + 4 * step, '0'],
      ],
    },
  ])
  assert.deepEqual(
    [...m],
    [
      [ts, 80.92],
      [ts + step, 0],
    ],
  )
})
test('imports are positive, exports negative, definition and totals checked', () => {
  const all = exchanges(border()).get(ts)
  assert.equal(all[neighbours.indexOf('poland')], -870)
  assert.equal(all[neighbours.indexOf('france')], 2100)
  for (const x of [
    border({ france: null }),
    border({ sum: 0 }),
    { ...border(), unit: 'MW' },
    { ...border(), endpoint: 'cbet' },
  ])
    assert.equal(exchanges(x).size, 0)
})
test('regional measurements must add to national offshore, do not impute missing solar', () => {
  const fields = sources.map(
    (_, i) => new Map([[ts, i === 2 ? null : i === 12 ? 1300 : i === 13 ? 700 : 2000]]),
  )
  const result = () => assemble(fields, border(), null, ts + step).rows[0]
  assert.equal(total(result().m), null)
  assert.equal(wind(result()), 4000)
  assert.deepEqual(result().r, [1300, 700])
  fields[12].set(ts, 1420)
  assert.equal(result().r, null)
  assert.equal(assemble(fields, border(), null, ts + step - 1).rows.length, 0)
})
test('a late source cannot erase a complete earlier release for that interval', () => {
  const current = row(ts),
    partial = { ...current, m: [null, ...mix.slice(1)], r: null, b: null }
  assert.deepEqual(
    merge({ rows: [current] }, { generated: ts + step, rows: [partial] }).rows[0],
    current,
  )
})
test('short border lag synchronizes readings, prolonged outage releases national data', () => {
  const s = { rows: [row(ts), { ...row(ts + 8 * step), b: null }] }
  assert.equal(latest(s).t, ts)
  s.rows.push({ ...row(ts + 13 * step), b: null })
  assert.equal(latest(s).t, ts + 13 * step)
  const a = windowFor(s)
  assert.equal(a.length, 96)
  assert.equal(wind(a.at(-2)), null)
})
test('repeated local time during autumn clock change stays distinct', () => {
  assert.equal(stamp(ts), stamp(ts + 4 * step))
  assert.notEqual(zone(ts), zone(ts + 4 * step))
})
test('ship a real offline replay and exclude duplicate or implausible readings', () => {
  const d = parse(archive)
  assert.ok(d)
  assert.equal(windowFor(d).length, 96)
  assert.equal(parse({ ...d, rows: [...d.rows, d.rows[0]] }), null)
  assert.equal(parse({ ...d, rows: [{ ...row(ts), l: Infinity }] }), null)
  const overlap = d.rows.filter((r) => r.c != null && r.m[0] != null)
  assert.ok(overlap.length >= 32)
  assert.ok(overlap.some((r) => Math.abs(r.c - r.m[0]) < 0.1))
})
test('SMARD rollover includes preceding week and tolerates a failed individual series', async () => {
  const monday = Date.parse('2026-12-20T23:00Z'),
    requests = []
  async function read(url) {
    requests.push(url)
    if (url.includes('energy-charts') || url.includes('/4068/')) throw Error('outage')
    if (url.endsWith('index_quarterhour.json'))
      return { timestamps: [monday - 7 * 86400000, monday] }
    return { series: [[url.endsWith('_' + monday + '.json') ? monday : monday - step, 10]] }
  }
  const snapshot = await collect(monday + step, read)
  assert.equal(snapshot.rows.length, 2)
  assert.equal(snapshot.rows[0].m[2], null)
  assert.equal(snapshot.rows[0].b, null)
  assert.equal(requests.filter((s) => s.includes('1225/DE/1225')).length, 2)
})
test('network coordinates and transfer factors are finite', () => {
  const lines = JSON.parse(readFileSync('public/grid.json'))
  assert.ok(lines.length > 900)
  for (const [v, coords, n, b] of lines) {
    assert.ok(v >= 200 && coords.length > 1 && Number.isFinite(n) && Number.isFinite(b))
    assert.ok(coords.every(([x, y]) => x >= 5 && x < 16 && y >= 47 && y < 56))
  }
})

import { marketStats, forecast, field } from '../src/data.ts'
import { frequencyAt } from '../api/grid.mjs'
import { alignWind, weatherLocations } from '../api/wind.mjs'
test('day-ahead prices keep their units, zero and negative intervals', () => {
  const values = smard(
    [
      {
        series: [
          [ts, -64.85],
          [ts + step, 0],
          [ts + 2 * step, 90.01],
          [ts + 3 * step, null],
        ],
      },
    ],
    true,
  )
  assert.deepEqual([...values.values()], [-64.85, 0, 90.01])
  const fields = sources.map((_, i) => new Map([[ts, i === 2 ? null : 2100]]))
  const first = assemble(fields, border(), null, ts + step, {
    price: values,
    onshore: new Map([[ts, 1100]]),
    offshore: new Map([[ts, 1200]]),
    solar: new Map([[ts, 50]]),
  }).rows[0]
  assert.equal(field('market', first), -64.85)
  assert.equal(forecast(first, false), 2300)
  assert.equal(forecast(first, true), 1200)
  assert.equal(first.solar, 50)
  assert.equal(first.m[2], null)
  assert.equal(total(first.m), null)
})
test('capture price uses generation weights, refuses incomplete observations or zero denominator', () => {
  const rows = Array.from({ length: 96 }, (_, i) => ({
    ...row(ts + i * step),
    m: [i < 48 ? 300 : 100, ...mix.slice(1)],
    price: i < 48 ? -20 : 60,
  }))
  const stats = marketStats(rows)
  assert.equal(stats.average, 20)
  assert.equal(stats.capture, 0)
  assert.equal(stats.negativeHours, 12)
  assert.equal(stats.negativeShare, 75)
  assert.equal(marketStats(rows.map((r) => ({ ...r, m: [0] }))).capture, null)
  rows[6].price = null
  assert.equal(marketStats(rows).average, null)
  assert.equal(marketStats(rows).capture, null)
})
test('rolling windows have no overlap or timezone-dependent drift', () => {
  const s = parse(archive)
  assert.ok(s)
  const windows = Array.from({ length: 7 }, (_, i) => windowFor(s, i))
  assert.equal(new Set(windows.flat().map((r) => r.t)).size, 672)
  for (const window of windows) {
    assert.equal(window.length, 96)
    assert.equal(window[95].t - window[0].t, 95 * step)
    assert.ok(window.filter((r) => r.price != null).length >= 90)
  }
})
test('frequency excludes future, stale and implausible samples', () => {
  const sample = (ms, x) => ({ timestamp: new Date(ms).toISOString(), values: { frequency: x } })
  const feed = {
    endpoint: 'frequency',
    country: 'de',
    unit: 'Hz',
    data: [
      sample(ts - 3600000, 49),
      sample(ts - 1000, 49.97),
      sample(ts, 50.02),
      sample(ts, 77),
      sample(ts + 30000, 51),
    ],
  }
  assert.deepEqual(frequencyAt(feed, ts), { at: ts, hz: 50.02, min: 49.97, max: 50.02, samples: 2 })
  assert.equal(frequencyAt(feed, ts + 40 * 60000), null)
  assert.equal(frequencyAt({ ...feed, unit: 'mHz' }, ts), null)
})
test('offshore weather must match site, unit and hour, retaining calm conditions', () => {
  const weather = {
    latitude: 54,
    longitude: 7,
    utc_offset_seconds: 0,
    hourly_units: { wind_speed_100m: 'm/s', wind_direction_100m: '°', time: 'unixtime' },
    hourly: {
      time: [ts / 1000, ts / 1000 + 3600],
      wind_speed_100m: [0, null],
      wind_direction_100m: [0, 80],
    },
  }
  assert.deepEqual(alignWind(['test', 7, 54], weather).series, [[ts, 0, 0]])
  assert.equal(alignWind(['test', 12, 54], weather), null)
  assert.equal(alignWind(['test', 7, 54], { ...weather, hourly_units: {} }), null)
})
test('weather picks up new offshore locations and falls back on invalid or unavailable register data', async () => {
  const d = JSON.parse(readFileSync('public/fleet.json'))
  const next = { ...d, date: '20991231', sea: [...d.sea, ['New location', 7.5, 54.2]] }
  const read = async () => ({ ok: true, json: async () => next })
  assert.equal((await weatherLocations(read)).at(-1)[0], 'New location')
  next.sea.at(-1)[2] = 0
  assert.deepEqual(await weatherLocations(read), d.sea)
  assert.deepEqual(
    await weatherLocations(async () => {
      throw Error('unavailable')
    }),
    d.sea,
  )
})
test('registry has attributed aggregates and individual offshore coordinates', () => {
  const data = JSON.parse(readFileSync('public/fleet.json'))
  const n = data.sea.find((x) => x[0] === 'Nordergründe')
  assert.equal(n[3], 18)
  assert.equal(n[4], 110.7)
  assert.ok(data.land.length > 200)
  for (const r of data.sea) {
    assert.equal(r[3], r[7].length)
    assert.ok(r[7].every(([x, y]) => Math.abs(x - r[1]) < 0.7 && Math.abs(y - r[2]) < 0.7))
  }
})

import { delayNotice, validateBackup } from '../scripts/snapshot.mjs'

test('Monday demand and prices advance even when offshore wind is still on Sunday', async () => {
  const monday = Date.parse('2026-12-27T23:00Z')
  const sunday = monday - step
  const prior = monday - 7 * 86400000
  const errors = []
  async function read(url) {
    if (url.includes('energy-charts')) throw Error('unavailable')
    if (url.endsWith('index_quarterhour.json')) {
      if (url.includes('/4068/')) return { timestamps: [] }
      return { timestamps: url.includes('/1225/DE/') ? [prior] : [prior, monday] }
    }
    const current = url.endsWith('_' + monday + '.json')
    if (current && url.includes('/1225/DE/')) throw Error('unpublished')
    return { series: [[current ? monday : sunday, 12]] }
  }
  const d = await collect(monday + step, read, (...args) => errors.push(args))
  assert.deepEqual(errors, [[4068, 'DE', 'index: invalid weekly index']])
  assert.equal(latest(d).t, sunday)
  const next = d.rows.at(-1)
  assert.equal(next.t, monday)
  assert.equal(next.m[0], null)
  assert.equal(next.m[1], 48)
  assert.equal(next.l, 48)
  assert.equal(next.price, 12)
})

const backupAt = (end, n = 96) => ({
  version: 1,
  generated: end + step,
  rows: Array.from({ length: n }, (_, i) => row(end - (n - 1 - i) * step)),
})
test('delay requires retry, good coverage and a valid existing backup', () => {
  const now = ts + 72 * step
  const prior = backupAt(ts - step)
  const delayed = backupAt(ts)
  assert.throws(() => validateBackup(delayed, now, prior), /freshness/)
  assert.equal(validateBackup(delayed, now, prior, true), null)
  for (const bad of [null, { ...prior, generated: now + 1 }, backupAt(ts, 79)])
    assert.throws(() => validateBackup(delayed, now, bad, true), /freshness/)
  assert.throws(() => validateBackup(backupAt(ts, 79), now, prior, true), /79\/96/)
  assert.throws(() => validateBackup(null, now, prior, true), /Invalid/)
  assert.throws(() => validateBackup(backupAt(ts - 2 * step), now, prior, true), /newer/)
})
test('a prolonged reporting delay keeps the backup and escalates the warning after retry', () => {
  const end = Date.parse('2026-12-27T17:45:00Z')
  const now = Date.parse('2026-12-29T09:44:00Z')
  const prior = backupAt(end - 4 * step)
  const delayed = backupAt(end)
  delayed.generated = now
  assert.throws(() => validateBackup(delayed, now, prior), /freshness/)
  assert.equal(validateBackup(delayed, now, prior, true), null)
  const notice = delayNotice(delayed, prior, now)
  assert.equal(notice.title, 'Prolonged reporting delay')
  assert.match(notice.message, /17:45:00.*16:45:00.*40 hours old/)
  assert.equal(delayNotice(delayed, prior, end + 140 * step).title, 'Reporting delay')
  assert.throws(() => validateBackup(backupAt(end, 79), now, prior, true), /79\/96/)
  assert.throws(() => validateBackup(backupAt(end - 5 * step), now, prior, true), /newer/)
  assert.throws(() => validateBackup(delayed, now, null, true), /no valid backup/)
  const recovered = Date.parse('2026-12-29T09:15:00Z')
  assert.equal(latest(validateBackup(backupAt(recovered), now, prior, true)).t, recovered)
})
test('retry may publish fresh data without relaxing the age or coverage checks', () => {
  const now = ts + 32 * step
  const fresh = backupAt(ts, 80)
  assert.equal(latest(validateBackup(fresh, now)).t, ts)
  assert.throws(() => validateBackup(fresh, now + 1), /freshness/)
  assert.equal(latest(validateBackup(fresh, now, backupAt(ts - step), true)).t, ts)
  assert.throws(() => validateBackup(backupAt(ts, 79), now), /79\/96/)
})

import { displayEnd, displayField, reading, windForecast, preferSnapshot } from '../src/data.ts'
const ecPower = (values) => ({
  endpoint: 'public_power',
  unit: 'MW',
  country: 'de',
  interval_minutes: 15,
  data: [{ timestamp: new Date(ts).toISOString(), values }],
})
const standby = ecPower({ wind_offshore: 2500, wind_onshore: 10000, solar: 1200, load: 40200 })
const emptyFields = () => sources.map(() => new Map())
test('use Energy-Charts per missing metric, keep reported zero, prefer SMARD on return', () => {
  const fields = emptyFields()
  fields[2].set(ts, 0)
  fields[1].set(ts, 6000)
  const first = assemble(fields, null, standby, ts + step)
  assert.deepEqual(first.rows[0].ec, ['offshore', 'demand'])
  assert.equal(first.rows[0].m[2], 0)
  assert.equal(displayField('grid', first.rows[0]), 8500)
  assert.equal(reading(first.rows[0], 'demand').source, 'Energy-Charts')
  assert.equal(reading(first.rows[0], 'solar').source, 'SMARD')
  fields[0].set(ts, 2600)
  fields[11].set(ts, 41200)
  const restored = merge(first, assemble(fields, null, standby, ts + step))
  assert.equal(restored.rows[0].ec, undefined)
  assert.equal(restored.rows[0].c, 2500)
  assert.equal(wind(restored.rows[0]), 8600)
  const outage = merge(restored, assemble(emptyFields(), null, standby, ts + step))
  assert.equal(outage.rows[0].l, 41200)
  assert.equal(outage.rows[0].m[0], 2600)
  assert.equal(outage.rows[0].ec, undefined)
})
test('reject invalid secondary values and feeds without importing forecasts as measurements', () => {
  for (const bad of [
    { country: 'at' },
    { interval_minutes: 60 },
    { unit: 'GW' },
    { endpoint: 'forecast' },
    { data: [] },
    { data: [{ ...standby.data[0], timestamp: new Date(ts + 1).toISOString() }] },
  ])
    assert.equal(assemble(emptyFields(), null, { ...standby, ...bad }, ts + step).rows.length, 0)
  const corrupt = ecPower({ wind_onshore: -2, wind_offshore: 999999, load: 0, solar: '10' })
  assert.equal(assemble(emptyFields(), null, corrupt, ts + step).rows.length, 0)
})
test('forecast-only display remains distinct from actuals, backup and market calculations', async () => {
  const d = await collect(ts + step, async (url) => {
    if (url.includes('energy-charts')) throw Error('unavailable')
    if (url.includes('index_quarterhour')) return { timestamps: [ts] }
    const id = url.split('/chart_data/')[1].split('/')[0]
    const mw = { 3791: 2000, 123: 12000, 125: 0, 411: 52000 }[id]
    return { series: mw == null ? [] : [[ts, mw / 4]] }
  })
  assert.equal(parse(d), null)
  assert.ok(parse(d, true))
  assert.equal(displayEnd(d, 'grid'), ts)
  assert.equal(displayField('grid', d.rows[0]), 14000)
  assert.equal(windForecast(d.rows[0], 'grid'), true)
  assert.equal(reading(d.rows[0], 'demand').value, 52000)
  assert.equal(reading(d.rows[0], 'solar').value, 0)
  assert.equal(wind(d.rows[0]), null)
  assert.equal(d.rows[0].l, null)
  assert.equal(marketStats([{ ...d.rows[0], price: 42 }]).capture, null)
  assert.throws(() => validateBackup(d, ts + step), /Invalid/)
})
test('advance after reporting delay, keep border time separate, replace forecasts on refresh', () => {
  const t = ts + step * 6
  const projected = {
    ...row(t),
    m: [null, 5000, ...mix.slice(2)],
    offshore: 2200,
    demand: 47000,
    l: null,
    b: null,
  }
  const a = { version: 1, generated: t + step, rows: [row(ts), projected] }
  assert.equal(latest(a).t, ts)
  assert.equal(displayEnd(a, 'grid'), t)
  assert.equal(displayEnd(a, 'borders'), ts)
  assert.equal(displayField('grid', projected), 7200)
  assert.equal(windowFor(a, 0, displayEnd(a, 'grid')).at(-1).t, t)
  const b = {
    ...a,
    generated: a.generated + 1,
    rows: [row(ts), { ...row(t), demand: 47000, b: null }],
  }
  assert.equal(preferSnapshot(a, b), b)
  assert.equal(preferSnapshot(b, a), b)
  assert.equal(windForecast(b.rows[1], 'grid'), false)
  assert.equal(displayEnd(b, 'grid'), t)
})

const previousFlows = [-810, -994, -2206, 447, 1314, -314, -403, -1170, -2175, 227, -1875]
const zeroFlows = [-538, -997, -2194, 0, 787, -327, -309, -1171, 0, 0, -364]

test('28 December: flag DK, PL and SE despite a matching total and preserve national data', () => {
  const start = Date.parse('2026-12-28T12:30:00+01:00')
  const data = [previousFlows, zeroFlows].map((flows, i) => ({
    timestamp: new Date(start + i * step).toISOString(),
    values: {
      ...Object.fromEntries(neighbours.map((key, j) => [key, flows[j] / 1000])),
      sum: i ? -5.111 : total(flows) / 1000,
    },
  }))
  const cbpf = { ...foreign, data }
  assert.deepEqual(exchanges(cbpf).get(start + step), zeroFlows)
  const fields = Array.from(
    { length: 14 },
    (_, i) => new Map([start, start + step].map((t) => [t, i === 11 ? 35000 : 2000])),
  )
  const d = parse(assemble(fields, cbpf, null, start + 2 * step))
  assert.equal(displayEnd(d, 'grid'), start + step)
  assert.equal(displayEnd(d, 'borders'), start)
  assert.deepEqual(d.rows[0].b, previousFlows)
  assert.equal(d.rows[1].b, null)
  assert.equal(d.rows[1].borderPending, true)
  assert.equal(wind(d.rows[1]), 4000)
  assert.equal(d.rows[1].l, 35000)
})

test('screen cached rows, keep repeated drops pending and accept corrections on refresh', () => {
  const snapshot = (...flows) => ({
    version: 1,
    generated: ts + 4 * step,
    rows: flows.map((b, i) => ({ ...row(ts + i * step), b })),
  })
  const raw = snapshot(previousFlows, zeroFlows, zeroFlows)
  const pending = parse(raw)
  assert.equal(displayEnd(pending, 'borders'), ts)
  assert.deepEqual(
    pending.rows.map((r) => r.b),
    [previousFlows, null, null],
  )
  assert.deepEqual(
    merge(raw, pending).rows.map((r) => r.b),
    [previousFlows, null, null],
  )
  const outage = merge(pending, snapshot(null, null, null))
  assert.equal(outage.rows[2].borderPending, true)
  const corrected = merge(outage, snapshot(previousFlows, previousFlows, previousFlows))
  assert.equal(displayEnd(corrected, 'borders'), ts + 2 * step)
  assert.equal(corrected.rows[2].borderPending, undefined)
  const resumed = parse(snapshot(previousFlows, zeroFlows, previousFlows))
  assert.equal(resumed.rows[1].b, null)
  assert.equal(displayEnd(resumed, 'borders'), ts + 2 * step)
})

test('keep single and double zeros, small flows, existing zeros and readings after a gap', () => {
  for (const prior of [
    zeroFlows,
    null,
    ...[0, 1, 99].map((n) => previousFlows.with(9, n)),
    previousFlows.with(3, 0).with(8, 0),
  ]) {
    const d = parse({
      version: 1,
      generated: ts + 2 * step,
      rows: [
        { ...row(ts), b: prior },
        { ...row(ts + step), b: zeroFlows },
      ],
    })
    assert.deepEqual(d.rows[1].b, zeroFlows)
  }
  const gap = parse({
    version: 1,
    generated: ts + 3 * step,
    rows: [
      { ...row(ts), b: previousFlows },
      { ...row(ts + 2 * step), b: zeroFlows },
    ],
  })
  assert.deepEqual(gap.rows[1].b, zeroFlows)
})

import { mapReadings, rememberMap } from '../src/data.ts'
test('map layers use independently dated reports without changing the displayed quarter', () => {
  const prior = { ...row(ts), b: previousFlows }
  const regional = { ...row(ts + step), b: null, r: [1700, 300] }
  const current = { ...row(ts + 2 * step), b: null, r: null, borderPending: true }
  const d = { version: 1, generated: ts + 3 * step, rows: [regional, current] }
  const saved = rememberMap(rememberMap({}, d), { ...d, generated: ts + step, rows: [prior] })
  assert.deepEqual(mapReadings(current, saved, false), { borders: prior, regional })
  assert.deepEqual(mapReadings(current, saved, true), { borders: current, regional: current })
  assert.equal(current.b, null)
  assert.equal(current.r, null)
  const zero = { ...row(current.t), r: [0, 0] }
  assert.deepEqual(mapReadings(zero, saved, false), { borders: zero, regional: zero })
  const older = { ...current, t: ts - step }
  assert.deepEqual(mapReadings(older, saved, false), { borders: undefined, regional: undefined })
  assert.deepEqual(mapReadings(current, {}, false), { borders: undefined, regional: undefined })
})
