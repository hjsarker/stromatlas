export type Point = [number, number]
import fleetJSON from '../public/fleet.json'
import { createContext, useEffect, useState } from 'react'

type Source = 'sea' | 'hydro' | 'coal' | 'gas' | 'solar' | 'wind'
export type Site = {
  name: string
  pt: Point
  kind: Source
  mw: number
  count?: number
  ref: string
  hub?: number | null
  rotor?: number | null
  units?: Point[]
  register?: string
}
type District = [string, number, number, number, number]
type Park = [...District, number | null, number | null, Point[]]
export type Register = { version: number; date: string; sea: Park[]; land: District[] }
const registerURL = 'https://www.marktstammdatenregister.de/MaStR/Datendownload'
const inland: Site[] = [
  {
    name: 'Niederaußem K',
    pt: [6.67, 50.99],
    kind: 'coal',
    mw: 1000,
    ref: 'https://www.rwe.com/der-konzern/laender-und-standorte/kraftwerk-niederaussem/',
  },
  {
    name: 'Goldisthal',
    pt: [11.0, 50.51],
    kind: 'hydro',
    mw: 1060,
    ref: 'https://powerplants.vattenfall.com/goldisthal/',
  },
  {
    name: 'Irsching 4',
    pt: [11.58, 48.77],
    kind: 'gas',
    mw: 561,
    ref: 'https://www.uniper.energy/de/deutschland/kraftwerke-deutschland/irsching',
  },
  {
    name: 'Weesow-Willmersdorf',
    pt: [13.71, 52.66],
    kind: 'solar',
    mw: 187,
    ref: 'https://www.enbw.com/unternehmen/themen/solarenergie/solarpark-weesow-willmersdorf/',
  },
  {
    name: 'Karlsruhe RDK 8',
    pt: [8.31, 49.01],
    kind: 'coal',
    mw: 912,
    ref: 'https://www.enbw.com/media/downloadcenter-konzern/geschaeftsberichte/enbw-geschaeftsbericht-2008.pdf#page=22',
  },
]
function locations(d: Register) {
  const sea = d.sea.map(([name, x, y, count, mw, hub, rotor, units]): Site => ({
    name,
    kind: 'sea',
    pt: [x, y],
    count,
    mw,
    hub,
    rotor,
    units,
    ref: registerURL,
    register: d.date,
  }))
  const land = d.land
    .map(([name, x, y, count, mw]): Site => ({
      name,
      kind: 'wind',
      pt: [x, y],
      count,
      mw,
      ref: registerURL,
      register: d.date,
    }))
    .sort((a, b) => b.mw - a.mw)
  return [...sea, ...inland, ...land]
}
const seed = fleetJSON as unknown as Register
export const sites = locations(seed)
export const Sites = createContext(sites)
const finite = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && v >= min && v <= max
export function validRegister(d: Register) {
  const nameOK = (n: string) => typeof n === 'string' && n.length > 0 && n.length < 120
  const pointOK = ([x, y]: Point) => finite(x, 4.8, 15.5) && finite(y, 47, 56.5)
  const valid = (r: District | Park) =>
    Array.isArray(r) &&
    nameOK(r[0]) &&
    pointOK([r[1], r[2]]) &&
    Number.isInteger(r[3]) &&
    finite(r[3], 2, 5000) &&
    finite(r[4], 0, 20000)
  return (
    d?.version === 1 &&
    /^20\d{6}$/.test(d.date) &&
    Array.isArray(d.sea) &&
    Array.isArray(d.land) &&
    d.sea.length >= 28 &&
    d.sea.length < 200 &&
    d.land.length >= 200 &&
    d.land.length < 600 &&
    d.land.every(valid) &&
    d.sea.every(
      (r) =>
        valid(r) &&
        r.slice(5, 7).every((n) => n == null || finite(n, 1, 400)) &&
        r[7]?.length === r[3] &&
        r[7].every(pointOK),
    ) &&
    new Set([...d.sea, ...d.land].map((r) => r[0])).size === d.sea.length + d.land.length
  )
}
export function useRegister() {
  const [all, update] = useState(sites)
  useEffect(() => {
    let active = true
    const check = async () => {
      try {
        const response = await fetch(
          'https://raw.githubusercontent.com/hjsarker/stromatlas/snapshots/fleet.json',
          { credentials: 'omit', signal: AbortSignal.timeout(11000) },
        )
        if (!response.ok) return
        const d = await response.json()
        if (active && validRegister(d) && d.date > seed.date)
          update((prev) => (d.date > (prev[0]?.register ?? '') ? locations(d) : prev))
      } catch {}
    }
    check()
    const timer = window.setInterval(check, 86400000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [])
  return all
}
export const code = ['AT', 'BE', 'CZ', 'DK', 'FR', 'LU', 'NL', 'NO', 'PL', 'SE', 'CH']
export const countries = [
  'Austria',
  'Belgium',
  'Czechia',
  'Denmark',
  'France',
  'Luxembourg',
  'Netherlands',
  'Norway',
  'Poland',
  'Sweden',
  'Switzerland',
]
export const laender = [
  'Österreich',
  'Belgien',
  'Tschechien',
  'Dänemark',
  'Frankreich',
  'Luxemburg',
  'Niederlande',
  'Norwegen',
  'Polen',
  'Schweden',
  'Schweiz',
]
// Illustrative cross-border paths. The endpoint labels stand for country totals.
export const links: [Point, Point][] = [
  [
    [12.2, 48.35],
    [13.93, 47.48],
  ],
  [
    [6.52, 50.79],
    [4.32, 50.59],
  ],
  [
    [12.24, 49.68],
    [15.67, 49.43],
  ],
  [
    [9.52, 54.52],
    [9.85, 55.84],
  ],
  [
    [7.94, 48.81],
    [5.49, 48.48],
  ],
  [
    [6.84, 49.74],
    [4.93, 49.68],
  ],
  [
    [7.35, 52.32],
    [4.14, 52.45],
  ],
  [
    [9.18, 53.92],
    [5.34, 55.98],
  ],
  [
    [14.16, 52.27],
    [16.78, 52.58],
  ],
  [
    [10.8, 53.94],
    [14.8, 55.78],
  ],
  [
    [8.28, 47.72],
    [8.52, 46.56],
  ],
]
export const places: [string, number, number, number, string?][] = [
  ['Berlin', 13.405, 52.52, 0],
  ['Hamburg', 9.99, 53.55, 0],
  ['Munich', 11.58, 48.14, 0, 'München'],
  ['Frankfurt', 8.68, 50.11, 0],
  ['Cologne', 6.96, 50.94, 0, 'Köln'],
  ['Leipzig', 12.37, 51.34, 0],
  ['Stuttgart', 9.18, 48.78, 0],
  ['Hanover', 9.73, 52.38, 0, 'Hannover'],
  ['Bremen', 8.8, 53.08, 1],
  ['Dresden', 13.74, 51.05, 1],
  ['Dortmund', 7.46, 51.51, 1],
  ['Nuremberg', 11.08, 49.45, 0, 'Nürnberg'],
  ['Rostock', 12.14, 54.09, 0],
  ['Kiel', 10.12, 54.32, 1],
  ['Regensburg', 12.1, 49.02, 2],
  ['Düsseldorf', 6.78, 51.23, 2],
  ['Würzburg', 9.93, 49.79, 1],
  ['Magdeburg', 11.63, 52.13, 1],
  ['Kassel', 9.48, 51.31, 1],
  ['Erfurt', 11.03, 50.98, 2],
  ['Mannheim', 8.46, 49.49, 1],
  ['Karlsruhe', 8.4, 49.01, 2],
  ['Freiburg', 7.85, 47.99, 1],
  ['Bielefeld', 8.53, 52.02, 2],
  ['Aachen', 6.08, 50.78, 2],
  ['Münster', 7.63, 51.96, 2],
  ['Cuxhaven', 8.69, 53.86, 2],
  ['Emden', 7.2, 53.37, 2],
  ['Wilhelmshaven', 8.11, 53.53, 2],
  ['Bremerhaven', 8.58, 53.54, 2],
  ['Stralsund', 13.09, 54.31, 2],
  ['Lübeck', 10.69, 53.87, 2],
  ['Flensburg', 9.43, 54.78, 2],
  ['Wismar', 11.46, 53.89, 2],
]
