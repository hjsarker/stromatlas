import { writeFileSync } from 'node:fs'
import { collect } from '../api/grid.mjs'
import { parse, latest, windowFor, readable, quarter } from '../src/data.ts'
const data = parse(await collect())
if (
  !data ||
  Date.now() - latest(data).t > quarter * 32 ||
  windowFor(data).filter(readable).length < 80
) {
  throw Error('Insufficient fresh observations for an independent backup')
}
writeFileSync(process.argv[2] || 'public/archive.json', JSON.stringify(data))
console.log('Last interval starts at', new Date(latest(data).t).toISOString())
