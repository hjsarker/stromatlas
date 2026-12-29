import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Map,
  Wind,
  ArrowLeftRight,
  Info,
  Share2,
  Check,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Radio,
  Copy,
  RefreshCw,
  ChartNoAxesCombined,
  CalendarDays,
  ChevronDown,
  Activity,
} from 'lucide-react'
import { Market, History } from './Market'
import { AtlasMap } from './Map'
import { Panel, Trace, Dialog, Finder, Method } from './Panels'
import {
  gw,
  quarter,
  stamp,
  zone,
  useSnapshot,
  mapReadings,
  displayEnd,
  displayField,
  windForecast,
  reading,
  mw,
  windowFor,
  type View,
  type Lang,
  type Row,
  type Snapshot,
} from './data'
import { Sites, useRegister, code, type Site } from './sites'
import './style.css'

function Timeline({
  t,
  de,
  rows,
  view,
  pos,
  change,
  playing,
  setPlay,
  offset,
  calendar,
  reset,
}: {
  t: Lang
  de: boolean
  rows: Row[]
  view: View
  pos: number
  offset: number
  calendar: () => void
  reset: () => void
  change: (p: number) => void
  playing: boolean
  setPlay: (b: boolean) => void
}) {
  const row = rows[pos]
  const steps = rows.map((r) => displayField(view, r))
  const predictions = rows.map((r) => windForecast(r, view))
  const prefix = (i: number) => (predictions[i] ? t('Forecast ', 'Prognose ') : '')
  const price = view === 'market'
  const reading = (v: number | null) => (price ? mw(v, de, 2) + ' €/MWh' : gw(v, de) + ' GW')
  const [hover, mark] = useState<number | null>(null)
  const label = price
    ? t('Day-ahead price', 'Day-Ahead-Preis')
    : view === 'borders'
      ? t('Net imports (+) / exports (−)', 'Nettoimport (+) / Export (−)')
      : view === 'offshore'
        ? t('Offshore wind', 'Wind auf See')
        : t('Wind power', 'Windleistung')
  const play = () => {
    if (!playing && pos === 95) change(0)
    setPlay(!playing)
  }
  useEffect(() => {
    if (!playing) return
    if (pos >= 95) {
      setPlay(false)
      return
    }
    const timer = window.setTimeout(() => change(pos + 1), 400)
    return () => clearTimeout(timer)
  }, [playing, pos])
  const jump = (p: number) => {
    setPlay(false)
    change(p)
  }
  const when = (r: Row) => stamp(r.t, true, de) + ' ' + zone(r.t)
  const hint = hover ?? pos
  return (
    <footer>
      <div className="transport">
        <button
          className="icon prev"
          disabled={!pos}
          onClick={() => jump(pos - 1)}
          title={t('Previous quarter hour', 'Vorige Viertelstunde')}
        >
          <SkipBack />
        </button>
        <button
          className="player"
          aria-label={
            playing
              ? t('Pause replay', 'Wiedergabe anhalten')
              : t('Replay 24 hours', '24 Stunden abspielen')
          }
          onClick={play}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <button
          className="icon next"
          disabled={pos === 95}
          title={t('Next quarter hour', 'Nächste Viertelstunde')}
          onClick={() => jump(pos + 1)}
        >
          <SkipForward />
        </button>
      </div>
      <button
        className="clock"
        onClick={calendar}
        aria-label={t('Choose replay window', 'Zeitraum wählen')}
        title={t('Choose from the last seven days', 'Letzte sieben Tage anzeigen')}
      >
        <CalendarDays className="clock-icon" size={17} />
        <div>
          <span>
            {playing || pos !== 95 || offset !== 0
              ? t('Replay', 'Rückblick')
              : t('Latest interval', 'Aktuelles Intervall')}
          </span>
          <strong>
            {when(row)} <ChevronDown size={13} />
          </strong>
        </div>
      </button>
      <div className="timeline">
        <div className="line-title">
          <span>{label} · 24 h</span>
          <b className={predictions[pos] ? 'predicted' : ''}>
            {prefix(pos)}
            {reading(steps[pos])}
          </b>
        </div>
        <div className="history">
          <Trace values={steps} predictions={predictions} id="history" filled />
          <div className="shade" style={{ left: (pos / 95) * 100 + '%' }} />
          <div className="needle" style={{ left: (pos / 95) * 100 + '%' }} />
          <input
            aria-label={t('Choose a quarter hour', 'Viertelstunde auswählen')}
            aria-valuetext={prefix(pos) + when(row)}
            type="range"
            min="0"
            max="95"
            step="1"
            value={pos}
            onChange={(e) => jump(Number(e.target.value))}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect()
              mark(Math.max(0, Math.min(95, Math.round(((e.clientX - box.x) / box.width) * 95))))
            }}
            onPointerLeave={() => mark(null)}
            onPointerUp={() => mark(null)}
          />
          {hover != null && (
            <div
              className="hint"
              style={{ left: Math.max(14, Math.min(86, (hint / 95) * 100)) + '%' }}
            >
              {stamp(rows[hint].t)} · {prefix(hint)}
              {reading(steps[hint])}
            </div>
          )}
        </div>
        <div className="ticks">
          {[0, 16, 32, 48, 64, 80, 95].map((k) => (
            <span key={k}>{stamp(rows[k].t)}</span>
          ))}
        </div>
      </div>
      <button
        className={'latest ' + (pos === 95 && !offset ? 'active' : '')}
        onClick={reset}
        title={t('Jump to latest reading', 'Zur aktuellen Messung')}
      >
        <Radio size={16} />
        {t('Latest', 'Aktuell')}
      </button>
    </footer>
  )
}
const initial = new URLSearchParams(location.search)
const route = initial.get('view')
const startView: View =
  route === 'offshore' || route === 'borders' || route === 'market' ? route : 'grid'
const place = startView === 'grid' || startView === 'offshore' ? initial.get('plant') : null
const neighbour = code.indexOf(initial.get('border') ?? '')
const copyUrl = (view: View, de: boolean, plant: Site | null, border: number | null) => {
  const link = new URL(location.href)
  link.search = ''
  link.hash = ''
  if (view !== 'grid') link.searchParams.set('view', view)
  if (de) link.searchParams.set('lang', 'de')
  if (plant) link.searchParams.set('plant', plant.name)
  if (border != null) link.searchParams.set('border', code[border])
  return link.href
}
function App() {
  const { data, history: savedMap, status, retry, time } = useSnapshot()
  const fleet = useRegister()
  const [offset, setOffset] = useState(0)
  const [de, setLang] = useState(initial.get('lang') === 'de')
  const t: Lang = (en, german) => (de ? german : en)
  const [view, setView] = useState<View>(neighbour >= 0 ? 'borders' : startView)
  const [dialog, open] = useState<'sources' | 'search' | 'share' | 'history' | 'districts' | null>(
    null,
  )
  // A shared link can name a park added after the packaged register was built.
  const [chosen, details] = useState(neighbour < 0 ? place : null)
  const detail = fleet.find((p) => p.name === chosen) ?? null
  const [border, focus] = useState<number | null>(neighbour >= 0 ? neighbour : null)
  const [expanded, sheet] = useState(!!place || neighbour >= 0)
  const [playing, setPlay] = useState(false)
  const [paused, setPause] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [frozen, freeze] = useState<{ snap: Snapshot; anchor: number } | null>(null)
  const [cursor, at] = useState(95)
  const [copied, confirm] = useState(false)
  const maps = useMemo(
    () => ({
      borders: data?.rows.some((r) => r.b || r.borderPending) ? data : savedMap.borders,
      regional: data?.rows.findLast((r) => r.r) ?? savedMap.regional,
    }),
    [data, savedMap],
  )
  const snap = frozen?.snap ?? (view === 'borders' ? (maps.borders ?? data) : data)
  const anchor = frozen?.anchor ?? (snap ? displayEnd(snap, view) : 0)
  const rows = useMemo(() => (snap ? windowFor(snap, offset, anchor) : []), [snap, offset, anchor])
  const share = copyUrl(view, de, detail, border)
  const sharing = useRef<HTMLInputElement>(null)
  useEffect(() => {
    document.documentElement.lang = de ? 'de' : 'en'
    history.replaceState(null, '', share)
  }, [share, de])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (dialog) return
      if (e.key === 'Escape') {
        details(null)
        focus(null)
        sheet(false)
      }
      if (e.key === '/') {
        e.preventDefault()
        open('search')
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [dialog])
  useEffect(() => {
    if (dialog) setPlay(false)
  }, [dialog])
  if (!snap || !rows.length)
    return (
      <main className="loading">
        <img width="46" src="./mark.svg" alt="" />
        <h2>StromAtlas</h2>
        {status === 'saved' ? (
          <button className="tool" onClick={retry}>
            <RefreshCw />
            {t('Retry loading the data', 'Daten erneut laden')}
          </button>
        ) : (
          t('Reading the grid…', 'Stromdaten werden geladen…')
        )}
      </main>
    )
  const pos = cursor,
    row = rows[pos]
  const replay = !!frozen || playing || pos !== 95 || offset !== 0
  const { borders, regional } = mapReadings(row, maps, replay)
  function go(next: View) {
    setView(next)
    details(null)
    focus(null)
    sheet(false)
  }
  function select(i: number) {
    setView('borders')
    details(null)
    focus(i === border ? null : i)
    sheet(true)
  }
  function pick(s: Site) {
    setView(s.kind === 'sea' ? 'offshore' : 'grid')
    focus(null)
    details(s.name)
    open(null)
    sheet(true)
  }
  const close = () => {
    details(null)
    sheet(false)
  }
  const age = Math.max(0, Math.floor((time - anchor - quarter) / 60000))
  const borderDelayed =
    view === 'borders' &&
    !frozen &&
    !!snap.rows.findLast((r) => r.b || r.borderPending)?.borderPending
  const predicted =
    windForecast(row, view) ||
    (view === 'grid' &&
      (['solar', 'demand'] as const).some((key) => reading(row, key).source === 'Forecast'))
  const calendar = () => open('history')
  const choose = (day: number, i = 95) => {
    open(null)
    setPlay(false)
    setOffset(day)
    freeze(day === 0 && i === 95 ? null : { snap, anchor })
    at(i)
  }
  const freq = data?.frequency
  const recent =
    freq && time >= freq.at && time - freq.at < 1200000 && !frozen && status === 'ready'
      ? freq
      : null
  const stale = age > 240 || status === 'saved'
  const current = age < 60 ? age + ' min' : Math.floor(age / 60) + ' h ' + (age % 60) + ' min'
  const caption =
    status === 'updating' && age > 240
      ? t('Checking data', 'Datenabfrage')
      : stale
        ? t('Saved data', 'Gespeichert')
        : t('Latest reading', 'Letzter Wert')
  const help = () => open('sources')
  const tabs: [View, string, typeof Wind][] = [
    ['grid', t('Overview', 'Übersicht'), Map],
    ['offshore', t('Offshore wind', 'Offshore-Wind'), Wind],
    ['borders', t('Cross-border', 'Grenzflüsse'), ArrowLeftRight],
    ['market', t('Market', 'Markt'), ChartNoAxesCombined],
  ]
  return (
    <Sites.Provider value={fleet}>
      <main className="app">
        <header>
          <button
            className="brand"
            onClick={() => {
              go('grid')
              setOffset(0)
              at(95)
              freeze(null)
              setPlay(false)
            }}
          >
            <img src="./mark.svg" alt="" />
            Strom<span>Atlas</span>
          </button>
          <nav aria-label={t('Map view', 'Kartenansicht')}>
            {tabs.map(([v, name, Icon]) => (
              <button key={v} aria-pressed={view === v} onClick={() => go(v)}>
                <Icon />
                {name}
              </button>
            ))}
          </nav>
          <div className="actions">
            {recent && (
              <button
                className="hz"
                onClick={help}
                title={'Freiburg · ' + stamp(recent.at) + ' ' + zone(recent.at)}
              >
                <Activity size={15} />
                {mw(recent.hz, de, 3)} Hz
              </button>
            )}
            <button
              className={'age ' + (stale || predicted || borderDelayed ? 'old' : '')}
              title={
                (borderDelayed
                  ? t('Border readings pending', 'Grenzdaten ausstehend')
                  : predicted
                    ? t('Includes forecasts', 'Mit Prognosen')
                    : caption) +
                ' · ' +
                current
              }
              onClick={help}
            >
              <i />
              {stale
                ? caption
                : borderDelayed
                  ? t('Delayed', 'Verzögert')
                  : predicted
                    ? t('Forecast', 'Prognose')
                    : t(current + ' ago', 'vor ' + current)}
            </button>
            <button
              className="icon"
              title={t('Data and method', 'Daten und Methode')}
              aria-label={t('Data and method', 'Daten und Methode')}
              onClick={help}
            >
              <Info />
            </button>
            <button
              className="language"
              title={t('Deutsch', 'English')}
              onClick={() => setLang(!de)}
            >
              {de ? 'EN' : 'DE'}
            </button>
            <button
              className="share"
              aria-label={t('Share map', 'Karte teilen')}
              onClick={() => {
                open('share')
                confirm(false)
              }}
            >
              <Share2 />
              <span>{t('Share', 'Teilen')}</span>
            </button>
          </div>
        </header>
        <div className="space">
          {view === 'market' ? (
            <Market {...{ rows, t, de, offset, choose, pos, help, calendar }} snapshot={snap} />
          ) : (
            <>
              <AtlasMap
                {...{ row, view, t, de, pick, border, select, borders, regional }}
                savedBorders={!replay && view === 'borders' && snap !== data}
                plant={detail}
                search={() => open('search')}
                animate={!paused}
                toggle={() => setPause(!paused)}
              />
              {view === 'grid' && !detail && (
                <button className="market-link surface" onClick={() => go('market')}>
                  <span>
                    <ChartNoAxesCombined size={15} />
                    {t('Day-ahead', 'Day-Ahead')}
                  </span>
                  <strong>
                    {mw(row.price ?? null, de, 2)} <small>€/MWh</small>
                  </strong>
                  <span>DE / LU · {stamp(row.t)}</span>
                </button>
              )}
              <Panel
                {...{
                  row,
                  rows,
                  view,
                  de,
                  t,
                  detail,
                  close,
                  border,
                  borderDelayed,
                  select,
                  pick,
                  go,
                  help,
                  expanded,
                }}
                expand={() => sheet(!expanded)}
                search={() => open('districts')}
              />
            </>
          )}
        </div>
        <Timeline
          {...{ rows, de, t, pos, playing, setPlay, view, offset, calendar }}
          reset={() => choose(0)}
          change={(i) => {
            freeze(i === 95 && offset === 0 ? null : { snap, anchor })
            at(i)
          }}
        />
        {dialog && (
          <Dialog
            t={t}
            close={() => open(null)}
            name={
              dialog === 'history'
                ? t('Replay · seven days', 'Rückblick · sieben Tage')
                : dialog === 'sources'
                  ? t('Data and method', 'Daten und Methode')
                  : dialog === 'districts'
                    ? t('Onshore wind', 'Wind an Land')
                    : dialog === 'search'
                      ? t('Find a plant', 'Anlage finden')
                      : t('Share this map', 'Karte teilen')
            }
          >
            {dialog === 'history' ? (
              <History {...{ t, de, offset, choose, anchor }} snapshot={snap} />
            ) : dialog === 'sources' ? (
              <Method
                {...{ row, rows, de, t, retry, status }}
                snapshot={snap}
                latestData={data ?? snap}
                time={time}
              />
            ) : dialog === 'search' || dialog === 'districts' ? (
              <Finder {...{ t, de, pick }} land={dialog === 'districts'} />
            ) : (
              <div className="share-box">
                <p>
                  {t(
                    'The link keeps this view and opens with the latest readings.',
                    'Der Link öffnet diese Ansicht mit den neuesten Daten.',
                  )}
                </p>
                <input
                  aria-label="URL"
                  readOnly
                  ref={sharing}
                  value={share}
                  onClick={(e) => e.currentTarget.select()}
                />
                <button
                  className="tool"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(share)
                      confirm(true)
                    } catch {
                      sharing.current?.select()
                      confirm(document.execCommand('copy'))
                    }
                  }}
                >
                  {copied ? <Check /> : <Copy />}
                  {copied ? t('Copied', 'Kopiert') : t('Copy link', 'Link kopieren')}
                </button>
              </div>
            )}
          </Dialog>
        )}
      </main>
    </Sites.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
