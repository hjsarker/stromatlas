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
