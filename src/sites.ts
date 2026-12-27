export type Point = [number, number]
type Source = 'sea' | 'hydro' | 'coal' | 'gas' | 'solar' | 'wind'
export type Site = {
  name: string
  pt: Point
  kind: Source
  mw: number
  count?: number
  ref: string
}
const offshore = 'https://de.wikipedia.org/wiki/Liste_der_deutschen_Offshore-Windparks'
const farms: [string, number, number, number, number, string?][] = [
  [
    'Nordergründe',
    8.167,
    53.833,
    110.7,
    18,
    'https://www.skybornrenewables.com/articles/newsroom/skyborn-incommodities-nordergruende-ppa',
  ],
  ['Amrumbank West', 7.8, 54.5, 302.4, 80],
  [
    'He Dreiht',
    6.186,
    54.365,
    960,
    64,
    'https://www.enbw.com/unternehmen/themen/windkraft/offshore-windpark-he-dreiht/',
  ],
  ['Borkum Riffgrund 3', 6.234, 54.047, 913, 83],
  ['Arkona', 14.121, 54.782, 384, 60],
  ['Baltic 1', 12.651, 54.609, 48.3, 21],
  ['Baltic 2', 13.162, 54.982, 288, 80],
  ['Baltic Eagle', 13.855, 54.83, 476.25, 50],
  ['Wikinger', 14.068, 54.834, 353.5, 70],
  ['Arcadis Ost 1', 13.643, 54.823, 257.2, 27],
  ['DanTysk', 7.175, 55.15, 302.4, 80],
  ['Sandbank', 6.85, 55.183, 288, 72],
  ['Butendiek', 7.75, 54.9, 288, 80],
  ['BARD Offshore 1', 5.975, 54.358, 400, 80],
  ['Riffgat', 6.48, 53.69, 113.4, 30],
  ['Borkum Riffgrund 1', 6.55, 53.967, 312, 78],
  ['Borkum Riffgrund 2', 6.496, 53.956, 464.8, 56],
  ['Global Tech I', 6.358, 54.5, 400, 80],
  ['Meerwind Süd/Ost', 7.683, 54.383, 288, 80],
  ['Nordsee Ost', 7.683, 54.433, 295.2, 48],
  ['Gode Wind 1', 7.033, 54.067, 346, 55],
  ['Gode Wind 2', 7.017, 54.05, 264, 42],
  ['Gode Wind 3', 7.11, 54.037, 242, 23],
  ['Nordsee One', 6.8, 53.967, 332.1, 54],
  ['Veja Mate', 5.871, 54.317, 402, 67],
  ['Deutsche Bucht', 5.799, 54.305, 260.4, 31],
  ['Merkur Offshore', 6.55, 54.033, 396, 66],
  ['Hohe See', 6.317, 54.433, 521.85, 71],
  ['Albatros', 6.4, 54.5, 117.6, 16],
  ['Kaskasi', 7.695, 54.489, 342, 38],
]
export const sites: Site[] = [
  ...farms.map(([name, x, y, mw, count, ref]): Site => ({
    name,
    pt: [x, y],
    kind: 'sea',
    mw,
    count,
    ref: ref || offshore,
  })),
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
