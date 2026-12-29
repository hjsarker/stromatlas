import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Plus, Minus, Maximize2, Layers3, Search, Check, X, Pause, Play } from 'lucide-react'
import { gw, mw, stamp, zone, type Row, type View, type Lang } from './data'
import { places, Sites, links, code, countries, laender, type Point, type Site } from './sites'

type Terrain = { de: Point[][]; land: Point[][]; rivers: Point[][] }
type Cable = [number, Point[], number, number]
type Cam = { x: number; y: number; z: number }
type Shape = { pts: Point[]; lengths: number[]; length: number; amount: number }
type Layers = {
  network: boolean
  high: boolean
  medium: boolean
  nodes: boolean
  districts: boolean
  model: boolean
  sites: boolean
  flows: boolean
  cities: boolean
}
type Projection = (p: Point) => Point
type Props = {
  row: Row
  borders?: Row
  regional?: Row
  savedBorders: boolean
  view: View
  t: Lang
  de: boolean
  plant: Site | null
  pick: (s: Site) => void
  border: number | null
  select: (i: number) => void
  search: () => void
  animate: boolean
  toggle: () => void
}
const origin: Cam = { x: 10.47, y: 51.23, z: 1 }
const coast: Cam = { x: 10.05, y: 54.21, z: 1 }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi))
function path(ctx: CanvasRenderingContext2D, points: Point[], closed = false) {
  ctx.beginPath()
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  if (closed) ctx.closePath()
}
function shape(pts: Point[], amount: number) {
  let length = 0
  const lengths = pts.map(([x, y], i) => {
    if (i) length += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1])
    return length
  })
  return { pts, lengths, length, amount }
}
function along(s: Shape, d: number): Point {
  let i = 1
  while (i < s.lengths.length - 1 && s.lengths[i] < d) i++
  const a = s.pts[i - 1],
    b = s.pts[i]
  const f = (d - s.lengths[i - 1]) / (s.lengths[i] - s.lengths[i - 1] || 1)
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
}
function borderLine(p: Projection, i: number, n: number) {
  const [a, b] = links[i].map(p)
  const points: Point[] = []
  for (let j = 0; j <= 32; j++) {
    const f = j / 32,
      bend = (i % 2 ? 0.115 : -0.115) * Math.sin(f * Math.PI)
    points.push([
      a[0] + f * (b[0] - a[0]) - bend * (b[1] - a[1]),
      a[1] + f * (b[1] - a[1]) + bend * (b[0] - a[0]),
    ])
  }
  return shape(n < 0 ? points : points.reverse(), n)
}
function canvasSize(el: HTMLCanvasElement, w: number, h: number) {
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  el.width = Math.round(w * ratio)
  el.height = Math.round(h * ratio)
  const ctx = el.getContext('2d')!
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  return ctx
}
const flowColor = (n: number) => (n > 0 ? '#64e0ff' : n < 0 ? '#ffb468' : '#a3b8c5')
function drawBase(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  w: number,
  h: number,
  level: number,
  terrain: Terrain,
  grid: Cable[],
  regional: Row['r'],
  borders: Row['b'],
  layers: Layers,
  view: View,
  de: boolean,
  compact: boolean,
) {
  const lines: Shape[] = [],
    arcs: Shape[] = []
  const sea = ctx.createRadialGradient(w * 0.45, 0, 0, w * 0.5, h * 0.4, w * 0.9)
  sea.addColorStop(0, '#0b2739')
  sea.addColorStop(0.6, '#081b2a')
  sea.addColorStop(1, '#07131d')
  ctx.fillStyle = sea
  ctx.fillRect(0, 0, w, h)
  for (const poly of terrain.land) {
    path(ctx, poly.map(p), true)
    ctx.fillStyle = '#101e2b'
    ctx.fill()
    ctx.strokeStyle = '#263746'
    ctx.lineWidth = 0.85
    ctx.stroke()
  }
  for (const poly of terrain.de) {
    path(ctx, poly.map(p), true)
    ctx.fillStyle = '#152e3a'
    ctx.strokeStyle = '#587a89'
    ctx.lineWidth = 1.2
    ctx.shadowBlur = 17
    ctx.shadowColor = '#24799188'
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.stroke()
  }
  // Print-style screen texture and the major river network give scale without web tiles.
  ctx.fillStyle = 'rgba(137,182,204,.109)'
  for (let y = 2; y < h; y += 5) for (let x = 2; x < w; x += 5) ctx.fillRect(x, y, 0.9, 0.9)
  ctx.strokeStyle = '#264355'
  ctx.lineWidth = 0.8
  for (const river of terrain.rivers) {
    path(ctx, river.map(p))
    ctx.stroke()
  }
  ctx.fillStyle = '#8cbed119'
  for (let i = -12; i <= 36; i += 2)
    for (let j = 39; j <= 66; j += 2) {
      const [x, y] = p([i, j])
      ctx.fillRect(x - 2, y, 5, 1)
      ctx.fillRect(x, y - 2, 1, 5)
    }
  if (layers.network) {
    const nodes = new Set<string>()
    for (const [kv, coords, north, baltic] of grid) {
      if (kv > 300 ? !layers.high : !layers.medium) continue
      const pts = coords.map(p)
      if (
        pts.every((v) => v[0] < 0) ||
        pts.every((v) => v[0] > w) ||
        pts.every((v) => v[1] < 0) ||
        pts.every((v) => v[1] > h)
      )
        continue
      const signal = layers.model && regional ? north * regional[0] + baltic * regional[1] : 0
      const size = clamp(Math.abs(signal) / 340, 0, 1)
      path(ctx, pts)
      ctx.lineWidth = (kv > 300 ? 0.83 : 0.55) + size * 0.72 + Math.min(1, level / 9)
      ctx.strokeStyle = kv > 300 ? '#488494' : '#645f92'
      ctx.globalAlpha = view === 'borders' ? 0.38 : 0.73
      ctx.stroke()
      ctx.globalAlpha = 1
      if (Math.abs(signal) > 12 && view !== 'borders') {
        ctx.strokeStyle = 'rgba(63,223,203,' + (0.16 + size * 0.7) + ')'
        ctx.stroke()
        lines.push(shape(signal < 0 ? [...pts].reverse() : pts, signal))
      }
      if (layers.nodes) {
        nodes.add(pts[0].join(','))
        nodes.add(pts.at(-1)!.join(','))
      }
    }
    ctx.fillStyle = view === 'borders' ? '#345468' : '#6894a2'
    for (const item of nodes) {
      const [x, y] = item.split(',').map(Number)
      ctx.beginPath()
      ctx.arc(x, y, level > 2 ? 2.45 : 0.94, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  if (layers.flows && borders && view !== 'offshore') {
    borders.forEach((value, i) => {
      const arc = borderLine(p, i, value)
      const color = flowColor(value)
      path(ctx, arc.pts)
      ctx.strokeStyle = color
      ctx.globalAlpha = 0.13
      ctx.lineWidth = 6 + Math.min(8, Math.abs(value) / 520)
      ctx.stroke()
      ctx.lineWidth = 1.15 + Math.min(3, Math.abs(value) / 1100)
      ctx.globalAlpha = 0.83
      ctx.stroke()
      ctx.globalAlpha = 1
      if (value) arcs.push(arc)
    })
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  function label(str: string, at: Point, size: number, col: string, gap = 0, weight = 550) {
    const [x, y] = p(at)
    if (x < 50 || x > w - 50 || y < 12 || y > h - 12) return
    ctx.font = weight + ' ' + size + 'px Inter,system-ui,sans-serif'
    ctx.letterSpacing = gap + 'px'
    ctx.fillStyle = col
    ctx.lineWidth = 3.5
    ctx.strokeStyle = '#0a1a27d9'
    ctx.strokeText(str, x, y)
    ctx.fillText(str, x, y)
  }
  if (!compact) {
    const areas: [string, number, number][] = [
      [de ? 'FRANKREICH' : 'FRANCE', 3.3, 47.3],
      [de ? 'POLEN' : 'POLAND', 18.9, 51.57],
      [de ? 'TSCHECHIEN' : 'CZECHIA', 15.74, 50.28],
      [de ? 'ÖSTERREICH' : 'AUSTRIA', 15.7, 47.94],
      [de ? 'NIEDERLANDE' : 'NETHERLANDS', 3.53, 51.76],
      [de ? 'BELGIEN' : 'BELGIUM', 3.1, 50],
      [de ? 'DÄNEMARK' : 'DENMARK', 9.21, 56.84],
      [de ? 'SCHWEIZ' : 'SWITZERLAND', 7.29, 46.13],
      [
        de ? 'NORDSEE' : 'NORTH SEA',
        view === 'offshore' ? 6.89 : 4.54,
        view === 'offshore' ? 55.82 : 54.73,
      ],
      [
        de ? 'OSTSEE' : 'BALTIC SEA',
        view === 'offshore' ? 13.51 : 15.77,
        view === 'offshore' ? 55.61 : 54.55,
      ],
    ]
    for (const [name, x, y] of areas) label(name, [x, y], 10.5, '#638094', 2, 530)
  }
  if (layers.cities) {
    const zone = view === 'offshore' ? 2 : level < 1.23 ? 0 : level < 1.7 ? 1 : 2
    for (const [name, x, y, tier, local] of places) {
      if (
        tier > zone ||
        (compact &&
          view === 'offshore' &&
          level < 1.6 &&
          !['Hamburg', 'Rostock', 'Kiel'].includes(name)) ||
        (compact && level < 1.2 && ['Rostock', 'Nuremberg', 'Leipzig', 'Hanover'].includes(name))
      )
        continue
      const [a, b] = p([x, y])
      if (a < 0 || a > w || b < 0 || b > h) continue
      ctx.letterSpacing = '0px'
      ctx.fillStyle = '#e3eef6'
      ctx.strokeStyle = '#071522'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(a, b, name === 'Berlin' ? 3.2 : 2, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fill()
      const size = (tier > 0 ? 10.5 : name === 'Berlin' ? 14 : 12) - (compact ? 1 : 0)
      ctx.font = '550 ' + size + 'px Inter,system-ui,sans-serif'
      const str = de && local ? local : name
      const dir = ['Berlin', 'Kiel', 'Rostock', 'Munich', 'Wilhelmshaven'].includes(name) ? -1 : 1
      const offset = (ctx.measureText(str).width / 2 + 6) * dir
      ctx.fillStyle = tier > 0 ? '#b6cad2' : '#eef7fa'
      ctx.strokeStyle = '#0a1a27ee'
      ctx.lineWidth = 3.5
      ctx.strokeText(str, a + offset, b - 0.5)
      ctx.fillText(str, a + offset, b - 0.5)
    }
  }
  return { lines, arcs }
}
function particles(
  ctx: CanvasRenderingContext2D,
  model: Shape[],
  arcs: Shape[],
  sec: number,
  w: number,
  h: number,
) {
  ctx.clearRect(0, 0, w, h)
  model.forEach((s, i) => {
    if (s.length < 4) return
    const a = clamp(Math.abs(s.amount) / 360, 0, 1)
    ctx.fillStyle = 'rgba(124,255,225,' + (0.35 + a * 0.65) + ')'
    const spacing = clamp(47 - a * 25, 22, 47)
    for (let d = (sec * (12 + a * 22) + i * 13) % spacing; d < s.length; d += spacing) {
      const [x, y] = along(s, d)
      ctx.beginPath()
      ctx.arc(x, y, 0.78 + a * 0.9, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  for (const s of arcs) {
    if (s.length < 5) continue
    ctx.strokeStyle = flowColor(s.amount)
    ctx.lineWidth = 2.1
    ctx.shadowColor = ctx.strokeStyle
    ctx.shadowBlur = 5
    for (let d = (sec * 35) % 39; d < s.length; d += 39) {
      const [x, y] = along(s, d),
        [u, v] = along(s, Math.max(d - 4, 0))
      const a = Math.atan2(y - v, x - u)
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(a)
      ctx.beginPath()
      ctx.moveTo(-4, -3.6)
      ctx.lineTo(0, 0)
      ctx.lineTo(-4, 3.6)
      ctx.stroke()
      ctx.restore()
    }
    ctx.shadowBlur = 0
  }
}
export function Rotor({ active = true }: { active?: boolean }) {
  return (
    <svg width="26" height="30" viewBox="0 0 30 34" fill="currentColor" aria-hidden="true">
      <path d="M14.4 13h1.2l1.2 18h-3.6z" />
      <circle cx="15" cy="13" r="2.1" />
      <g className={active ? 'rotor' : ''}>
        {[0, 120, 240].map((a) => (
          <path key={a} transform={'rotate(' + a + ' 15 13)'} d="M14.5 11 13 6 14.7.4 15.9 11Z" />
        ))}
      </g>
    </svg>
  )
}
export function AtlasMap({
  row,
  borders,
  regional,
  savedBorders,
  view,
  t,
  de,
  plant,
  pick,
  border,
  select,
  search,
  animate,
  toggle,
}: Props) {
  const sites = useContext(Sites)
  const frame = useRef<HTMLDivElement>(null),
    base = useRef<HTMLCanvasElement>(null),
    fx = useRef<HTMLCanvasElement>(null)
  const [size, resize] = useState([0, 0])
  const [layers, set] = useState<Layers>({
    network: true,
    high: true,
    medium: true,
    nodes: true,
    districts: false,
    model: true,
    flows: true,
    cities: true,
    sites: true,
  })
  const [menu, open] = useState(false)
  const ocean = view === 'offshore'
  const date = (r: Row) => stamp(r.t, true, de) + ' ' + zone(r.t)
  const borderTime =
    !ocean && layers.flows && borders?.b && (savedBorders || borders.t !== row.t)
      ? date(borders)
      : ''
  const modelVisible =
    layers.network &&
    (layers.high || layers.medium) &&
    layers.model &&
    view !== 'borders' &&
    regional?.r
  const modelTime = modelVisible && regional && regional.t !== row.t ? date(regional) : ''
  const home = ocean ? coast : origin
  const [cam, move] = useState<Cam>(home)
  const pointer = useRef(new Map<number, Point>())
  const [w, h] = size
  const mobile = w <= 740
  const left = mobile ? 0 : Math.min(372, Math.max(282, w * 0.29))
  const right = mobile ? 0 : 55
  const x0 = left + (w - left - right) / 2,
    y0 = h / 2
  const factor = Math.max(
    1,
    ocean
      ? Math.min((w - left - right - 44) / 5.99, (h - 40) / 2.95)
      : Math.min((h - (mobile ? 48 : 53)) / 9.58, (w - left - right - (mobile ? 83 : 132)) / 8.1),
  )
  const park = plant?.kind === 'sea' && plant.units ? plant : null
  // Match the local east-west scale to latitude in close-ups.
  const longitudeFactor = park ? Math.cos((park.pt[1] * Math.PI) / 180) : 0.635
  const spreadX = park
    ? Math.max(0.009, ...park.units!.map(([x]) => Math.abs(x - park.pt[0]) * longitudeFactor))
    : 0.5
  const spreadY = park
    ? Math.max(0.009, ...park.units!.map(([, y]) => Math.abs(y - park.pt[1])))
    : 0.5
  const fit = park
    ? clamp(
        Math.min(
          ((w - left - right) * (mobile ? 0.33 : 0.31)) / spreadX,
          (h * (mobile ? 0.255 : 0.31)) / spreadY,
        ) / factor,
        1.3,
        96,
      )
    : 3.3
  const scale = factor * cam.z
  const project: Projection = ([x, y]) => [
    x0 + (x - cam.x) * scale * longitudeFactor,
    y0 + (cam.y - y) * scale,
  ]
  const projectRef = useRef({ scale, x0, y0, longitudeFactor })
  projectRef.current = { scale, x0, y0, longitudeFactor }
  const [art, assets] = useState<[Terrain, Cable[]] | null>(null)
  const [error, failed] = useState(false)
  useLayoutEffect(() => {
    const el = frame.current!
    const ob = new ResizeObserver(() => resize([el.clientWidth, el.clientHeight]))
    ob.observe(el)
    resize([el.clientWidth, el.clientHeight])
    return () => ob.disconnect()
  }, [])
  useEffect(() => {
    Promise.all([
      fetch('./terrain.json').then((r) => r.json()),
      fetch('./grid.json').then((r) => r.json()),
      document.fonts.ready,
    ])
      .then(([a, b]) => assets([a, b]))
      .catch(() => failed(true))
  }, [])
  useLayoutEffect(() => {
    move(home)
    open(false)
    set((x) => ({ ...x, sites: true, flows: true }))
  }, [view])
  useLayoutEffect(() => {
    if (plant) {
      move({ x: plant.pt[0], y: plant.pt[1], z: fit })
      set((x) => ({ ...x, sites: true }))
    } else move(home)
  }, [plant, view, fit])
  useEffect(() => {
    if (!art || !w || !h) return
    const c = canvasSize(base.current!, w, h),
      top = canvasSize(fx.current!, w, h)
    const { lines, arcs } = drawBase(
      c,
      project,
      w,
      h,
      cam.z,
      art[0],
      art[1],
      regional?.r ?? null,
      borders?.b ?? null,
      layers,
      view,
      de,
      mobile,
    )
    let id = 0,
      then = 0
    const loop = (now: number) => {
      if (now - then >= 32) {
        particles(top, lines, arcs, now / 1000, w, h)
        then = now
      }
      id = requestAnimationFrame(loop)
    }
    if (animate) id = requestAnimationFrame(loop)
    else particles(top, [], arcs, 0, w, h)
    return () => cancelAnimationFrame(id)
  }, [cam, w, h, art, regional, borders, layers, animate, view, de])
  function zoom(by: number, x?: number, y?: number) {
    const { x0, y0, scale, longitudeFactor } = projectRef.current
    move((c) => {
      const z = clamp(c.z * by, 0.8, park ? 115 : 14),
        f = (1 - c.z / z) / scale
      return {
        z,
        x: clamp(c.x + (((x ?? x0) - x0) * f) / longitudeFactor, 2, 19),
        y: clamp(c.y - ((y ?? y0) - y0) * f, 45, 59),
      }
    })
  }
  useEffect(() => {
    function wheel(e: WheelEvent) {
      if ((e.target as Element).closest('.layer-menu')) return
      e.preventDefault()
      const box = frame.current!.getBoundingClientRect()
      zoom(Math.exp(-clamp(e.deltaY, -150, 150) * 0.002), e.clientX - box.x, e.clientY - box.y)
    }
    const el = frame.current!
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [!!park])
  const clear = (e: React.PointerEvent) => pointer.current.delete(e.pointerId)
  const taken: Point[] = []
  const closePark = park && cam.z >= fit * 0.47
  const visible = sites.filter((s) =>
    ocean
      ? s.kind === 'sea' && (!closePark || park === s)
      : view === 'grid' && (s.kind !== 'wind' || s === plant || layers.districts),
  )
  if (plant) visible.sort((a, b) => (a === plant ? -1 : b === plant ? 1 : 0))
  const visibleSites = visible.filter((s) => {
    const xy = project(s.pt)
    if (xy[0] < -8 || xy[0] > w + 8 || xy[1] < -8 || xy[1] > h + 8) return false
    if (taken.some(([x, y]) => Math.hypot(x - xy[0], y - xy[1]) < (mobile ? 21 : 23))) return false
    taken.push(xy)
    return true
  })
  const toggles: [keyof Layers, string][] = [
    ['network', t('Transmission grid', 'Übertragungsnetz')],
    ['high', '380 kV'],
    ['medium', '220 kV'],
    ['nodes', t('Grid nodes', 'Netzknoten')],
    ['districts', t('Onshore wind by district', 'Wind an Land je Kreis')],
    ['model', t('Offshore flow model', 'Offshore-Flussmodell')],
    ['cities', t('City names', 'Städte')],
    ['sites', t('Selected plants', 'Ausgewählte Anlagen')],
    ['flows', t('Physical exchanges', 'Grenzflüsse')],
  ]
  return (
    <div
      ref={frame}
      className={'map ' + (ocean ? 'ocean' : '')}
      aria-label={t('Electricity map of Germany', 'Stromkarte Deutschlands')}
      role="region"
    >
      <canvas
        ref={base}
        className="back"
        aria-hidden="true"
        onDoubleClick={(e) => zoom(1.7, e.nativeEvent.offsetX, e.nativeEvent.offsetY)}
        onPointerDown={(e) => {
          open(false)
          e.currentTarget.setPointerCapture(e.pointerId)
          pointer.current.set(e.pointerId, [e.clientX, e.clientY])
        }}
        onPointerUp={clear}
        onPointerCancel={clear}
        onLostPointerCapture={clear}
        onPointerMove={(e) => {
          const pts = pointer.current,
            a = pts.get(e.pointerId)
          if (!a) return
          const b: Point = [e.clientX, e.clientY]
          pts.set(e.pointerId, b)
          if (pts.size === 2) {
            const q = [...pts.values()].find((x) => x !== b)!
            zoom(Math.hypot(q[0] - b[0], q[1] - b[1]) / (Math.hypot(q[0] - a[0], q[1] - a[1]) || 1))
          } else
            move((c) => ({
              ...c,
              x: clamp(c.x - (b[0] - a[0]) / (scale * longitudeFactor), 2, 19),
              y: clamp(c.y + (b[1] - a[1]) / scale, 45, 59),
            }))
        }}
      />
      <canvas ref={fx} className="effects" aria-hidden="true" />
      {!error && !art && (
        <div className="mapstate">{t('Drawing the grid…', 'Karte wird geladen…')}</div>
      )}
      {error && (
        <button className="mapstate" onClick={() => location.reload()}>
          {t('Retry loading the map', 'Karte erneut laden')}
        </button>
      )}
      {closePark &&
        layers.sites &&
        park?.units?.map((unit, i) => {
          const [left, top] = project(unit)
          const size = clamp(scale * 0.0045, mobile ? 3 : 5, mobile ? 10 : 17)
          if (left < -15 || left > w + 15 || top < -12 || top > h + 18) return null
          return (
            <div
              key={i}
              style={{
                left,
                top,
                width: size,
                height: size * 1.14,
                animationDelay: -(i % 9) + 's',
              }}
              className="turbine"
              aria-hidden="true"
            >
              {size > 7 ? <Rotor active={animate} /> : <i />}
            </div>
          )
        })}
      {closePark && layers.sites && (
        <div
          className="scale-strip"
          style={{
            width: (scale * (scale > 9000 ? 0.5 : scale > 4500 ? 1 : scale > 2000 ? 2 : 5)) / 111.2,
          }}
        >
          {scale > 9000 ? '500 m' : scale > 4500 ? '1 km' : scale > 2000 ? '2 km' : '5 km'}
        </div>
      )}
      {layers.sites &&
        visibleSites.map((s) => {
          const [left, top] = project(s.pt)
          return (
            <button
              key={s.name}
              onClick={() => pick(s)}
              aria-label={s.name + ' · ' + mw(s.mw, de, s.mw % 1 ? 1 : 0) + ' MW'}
              className={
                'site ' + s.kind + (plant === s ? ' selected' : '') + (closePark ? ' cluster' : '')
              }
              style={{
                left,
                top: closePark ? top - spreadY * scale - (mobile ? 19 : 36) : top,
                ...(s.kind === 'wind'
                  ? { '--pin': clamp(3 + Math.sqrt(s.mw) / 4, 5, 16) + 'px' }
                  : {}),
              }}
            >
              {closePark ? null : s.kind === 'sea' ? <Rotor active={animate} /> : <i />}
              <span>
                {s.name}
                {closePark && ' · ' + s.count + ' ' + t('turbines', 'Turbinen')}
              </span>
            </button>
          )
        })}
      {ocean &&
        !plant &&
        cam.z < 1.4 &&
        layers.sites &&
        (['North Sea', 'Baltic Sea'] as const).map((name, i) => {
          const [a, b] = project(i === 0 ? [6.94, 55.55] : [13.56, 55.31])
          return (
            <div key={i} style={{ left: a, top: b }} className="region-tag">
              <b>{i === 0 ? 'TenneT' : '50Hertz'}</b>{' '}
              {gw((modelVisible || row.r)?.[i] ?? null, de, 2)} GW
            </div>
          )
        })}
      {layers.flows &&
        !ocean &&
        borders?.b?.map((n, i) => {
          const [left, top] = project(links[i][1])
          if (left < 0 || left > w || top < 0 || top > h) return null
          const caption =
            (de ? laender : countries)[i] +
            ' · ' +
            (n > 0 ? 'Import' : n < 0 ? 'Export' : t('Balanced', 'Ausgeglichen')) +
            ' ' +
            mw(Math.abs(n), de) +
            ' MW' +
            (borderTime ? ' · ' + borderTime : '')
          return (
            <button
              style={{ left, top, color: flowColor(n) }}
              title={caption}
              aria-label={caption}
              key={i}
              onClick={() => select(i)}
              className={'exchange' + (border === i ? ' sel' : '')}
            >
              <b>{code[i]}</b>
              <span>
                {n > 0 ? '↙' : n < 0 ? '↗' : '='}{' '}
                {Math.abs(n) >= 1000 ? gw(Math.abs(n), de, mobile ? 1 : 2) : mw(Math.abs(n), de)}
                <small>{Math.abs(n) >= 1000 ? ' GW' : ' MW'}</small>
              </span>
            </button>
          )
        })}
      <div className="toptools">
        <button
          aria-label={t('Find a plant', 'Anlage finden')}
          onClick={search}
          className="tool search"
          title={t('Search sites', 'Anlagen suchen')}
        >
          <Search />
          {t('Find a plant', 'Anlage finden')}
        </button>
        <button
          className={'tool ' + (menu ? 'on' : '')}
          aria-label={t('Map layers', 'Kartenebenen')}
          title={t('Map layers', 'Kartenebenen')}
          aria-expanded={menu}
          onClick={() => open(!menu)}
        >
          <Layers3 />
        </button>
        {menu && (
          <section className="layer-menu surface">
            <div className="row">
              <strong>{t('Map layers', 'Kartenebenen')}</strong>
              <button
                className="icon"
                aria-label={t('Close', 'Schließen')}
                onClick={() => open(false)}
              >
                <X />
              </button>
            </div>
            {toggles
              .filter(
                ([k]) =>
                  !(
                    (k === 'districts' && view !== 'grid') ||
                    (['nodes', 'high', 'medium'].includes(k) && !layers.network) ||
                    (k === 'flows' && ocean) ||
                    (k === 'sites' && view === 'borders') ||
                    (k === 'model' && view === 'borders')
                  ),
              )
              .map(([k, name]) => (
                <button
                  key={k}
                  role="switch"
                  aria-checked={layers[k]}
                  onClick={() =>
                    set((x) => ({
                      ...x,
                      [k]: !x[k],
                      ...(k === 'districts' && !x.districts ? { sites: true } : {}),
                      ...(k === 'medium' && x.medium && !x.high ? { high: true } : {}),
                      ...(k === 'high' && x.high && !x.medium ? { medium: true } : {}),
                      ...(k === 'network' && x.network
                        ? { model: false }
                        : k === 'model' && !x.model
                          ? { network: true }
                          : {}),
                    }))
                  }
                >
                  {name}
                  <i>{layers[k] && <Check size={14} />}</i>
                </button>
              ))}
            <p>
              {t(
                'Domestic particles simulate offshore injection into a simplified network. Arrows at borders use reported physical flows.',
                'Partikel im Inland simulieren Offshore-Einspeisung in ein vereinfachtes Netz. Grenzpfeile zeigen gemeldete physikalische Flüsse.',
              )}
            </p>
          </section>
        )}
      </div>
      <div className="nav-tools">
        <button title={t('Zoom in', 'Vergrößern')} onClick={() => zoom(1.35)}>
          <Plus />
        </button>
        <button title={t('Zoom out', 'Verkleinern')} onClick={() => zoom(1 / 1.35)}>
          <Minus />
        </button>
        <button
          title={t('Reset map', 'Ansicht zurücksetzen')}
          onClick={() => move(plant ? { x: plant.pt[0], y: plant.pt[1], z: fit } : home)}
        >
          <Maximize2 />
        </button>
        <button
          title={
            animate
              ? t('Pause motion', 'Animation anhalten')
              : t('Animate flows', 'Flüsse animieren')
          }
          onClick={toggle}
        >
          {animate ? <Pause /> : <Play />}
        </button>
      </div>
      <div className={'key' + (borderTime || (modelTime && !closePark) ? ' dated' : '')}>
        {!ocean && layers.flows && (
          <>
            {borders?.b ? (
              <>
                <span className="in">↙ {t('Import', 'Import')}</span>
                <span className="out">↗ {t('Export', 'Export')}</span>
                {borderTime && <span className="flow-time">{borderTime}</span>}
              </>
            ) : (
              <span>{t('Border data pending', 'Grenzdaten ausstehend')}</span>
            )}
          </>
        )}
        {!closePark && modelVisible && (
          <span className="model">
            <i /> {t('Offshore model', 'Offshore-Modell')}
            {modelTime && <span className="flow-time">{modelTime}</span>}
          </span>
        )}
      </div>
      <div className="credit">
        {layers.sites && view !== 'borders' && (
          <>
            <a
              href="https://www.marktstammdatenregister.de/MaStR/Datendownload"
              target="_blank"
              rel="noreferrer"
            >
              BNetzA · MaStR
            </a>{' '}
            ·{' '}
          </>
        )}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>{' '}
        ·{' '}
        <a href="https://doi.org/10.5281/zenodo.23896564" target="_blank" rel="noreferrer">
          PyPSA-Eur
        </a>
      </div>
    </div>
  )
}
