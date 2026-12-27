// Render a static map for link unfurls. Keep time-sensitive data off the card.
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
const { land, de } = JSON.parse(readFileSync('public/terrain.json'))
const lines = JSON.parse(readFileSync('public/grid.json'))
const xy = ([x, y]) => [Math.round(851 + (x - 10.45) * 41.1), Math.round(309 + (51.27 - y) * 64.7)]
const path = (p) => 'M' + p.map((point) => xy(point).join(',')).join('L')
const polygons = (ps, fill, edge) =>
  ps.map((p) => '<path fill="' + fill + '" stroke="' + edge + '" d="' + path(p) + 'Z"/>').join('')
const network = lines
  .map(([kv, pts, n, b], i) => {
    const s = Math.abs(0.7 * n + 0.3 * b)
    const [x, y] = xy(pts[0])
    return (
      '<path fill="none" stroke="' +
      (s > 0.02 ? '#4ef3cd' : kv > 300 ? '#308f94' : '#326277') +
      '" stroke-width="' +
      (s > 0.02 ? 1.8 : 1.05) +
      '" d="' +
      path(pts) +
      '"/>' +
      (i % 2 === 0 ? '<circle cx="' + x + '" cy="' + y + '" r="1.45" fill="#adffe6"/>' : '')
    )
  })
  .join('')
const marks = [
  [6, 54.24],
  [6.85, 54.15],
  [7.9, 54.33],
  [6.97, 55.06],
  [13.2, 54.88],
  [14.05, 54.67],
]
  .map((p, i) => {
    const [x, y] = xy(p)
    return (
      '<g transform="translate(' +
      x +
      ' ' +
      y +
      ')" fill="#62f5d6"><path d="M-1 0h2l1 20h-4z"/><circle r="3"/><g transform="rotate(' +
      i * 19 +
      ')">' +
      [0, 120, 240]
        .map((a) => '<path transform="rotate(' + a + ')" d="M-1 -2L-2 -8 0 -18 1 -2Z"/>')
        .join('') +
      '</g></g>'
    )
  })
  .join('')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<defs><linearGradient id="wash" x1="0" x2="1"><stop offset="0" stop-color="#081622"/><stop offset=".35" stop-color="#081622"/><stop offset=".57" stop-color="#081622" stop-opacity="0"/></linearGradient>
<pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".65" fill="#78afbd" opacity=".22"/></pattern></defs>
<rect width="1200" height="630" fill="#0b2739"/>
${polygons(land, '#102232', '#304553')}${polygons(de, '#193946', '#668999')}
<rect width="1200" height="630" fill="url(#dots)"/>
${network}${marks}
<rect width="1200" height="630" fill="url(#wash)"/>
<g transform="translate(66 99) scale(1.48)" stroke="#57ebcc" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="M4 23 14 6h12L15 25h10l-6 10"/><path d="m32 7-6 10h11L26 36H9l4-7"/></g>
<g fill="#f3f8fc" font-family="Helvetica Neue,Helvetica,Arial,sans-serif">
<text x="66" y="268" font-weight="700" font-size="89" letter-spacing="-4">Strom<tspan fill="#52eacc">Atlas</tspan></text>
<text x="71" y="350" font-weight="500" font-size="42" letter-spacing="-1">Germany’s electricity</text>
<text x="71" y="402" font-weight="500" font-size="42" letter-spacing="-1">grid in motion</text>
<text x="71" y="521" font-size="24" fill="#a2c3d4">Hillol Sarker Jogesh</text>
<text x="1168" y="610" font-size="13" text-anchor="end" fill="#9ab2c2">© OpenStreetMap contributors · PyPSA-Eur · Natural Earth</text>
</g></svg>`
await sharp(Buffer.from(svg))
  .jpeg({ quality: 93, chromaSubsampling: '4:4:4' })
  .toFile('public/share.jpg')
