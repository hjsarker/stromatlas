import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { collect } from '../api/grid.mjs'
import { parse, latest, windowFor, readable, quarter } from '../src/data.ts'

const hour = 4 * quarter
const iso = (t) => (t == null ? 'missing' : new Date(t).toISOString())
const coverage = (data) => windowFor(data).filter(readable).length
class ReportingDelay extends Error {}

export function validateBackup(raw, now, previous = null, afterRetry = false) {
  const data = parse(raw)
  if (!data || data.generated > now) throw Error('Invalid snapshot or no aligned wind and demand')
  const count = coverage(data)
  if (count < 80) throw Error(`Only ${count}/96 readable intervals, need at least 80`)
  const end = latest(data).t
  const priorEnd = previous && latest(previous).t
  if (priorEnd != null && end < priorEnd) throw Error('Refusing to replace newer backup ' + iso(priorEnd))
  if (now - end <= 8 * hour) return data
  // A delay can only be deferred when the recovery branch still has usable history.
  if (!previous || previous.generated > now || coverage(previous) < 80)
    throw Error('Readings exceed the 8 hour freshness limit and no valid backup is available')
  if (!afterRetry)
    throw new ReportingDelay('Latest aligned interval ' + iso(end) + ' exceeds the 8 hour freshness limit')
  return null
}

export function delayNotice(raw, previous, now) {
  const saved = latest(previous).t
  const prolonged = now - saved > 36 * hour
  const age = Math.floor((now - saved) / hour)
  const title = prolonged ? 'Prolonged reporting delay' : 'Reporting delay'
  const message =
    'No snapshot published after retry. Latest aligned interval: ' + iso(latest(parse(raw)).t) +
    '. Retained backup: ' + iso(saved) + ' (' + age + ' hours old).'
  return { title, message }
}

async function main() {
  const [, , target = 'public/archive.json', priorPath, retry] = process.argv
  const previous = priorPath ? parse(JSON.parse(readFileSync(priorPath, 'utf8'))) : null
  const failures = []
  const raw = await collect(Date.now(), undefined, (id, area, message) => {
    console.warn(`SMARD ${id}/${area} ${message}`)
    if (area === 'DE' && [1225, 4067, 410].includes(id)) failures.push(id)
  })
  for (const [label, has] of [
    ['Offshore wind', (r) => r.m[0] != null],
    ['Onshore wind', (r) => r.m[1] != null],
    ['Grid demand', (r) => r.l > 0],
    ['Aligned wind and demand', readable],
  ]) console.log(label, iso(raw.rows.findLast(has)?.t))
  if (failures.length) throw Error('Required SMARD downloads failed: ' + failures.join(', '))
  const now = Date.now()
  const data = validateBackup(raw, now, previous, retry === '--after-retry')
  if (data) {
    writeFileSync(target, JSON.stringify(data))
    console.log('Last interval starts at', iso(latest(data).t), coverage(data) + '/96 readable')
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'publish=true\n')
  } else {
    const { title, message } = delayNotice(raw, previous, now)
    console.warn('::warning title=' + title + '::' + message)
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'publish=false\n')
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### ' + title + '\n\n' + message + '\n')
  }
}

if (import.meta.main) {
  try {
    await main()
  } catch (error) {
    if (!(error instanceof ReportingDelay)) throw error
    console.warn(error.message)
    process.exitCode = 75
  }
}
