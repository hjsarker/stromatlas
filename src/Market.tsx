import { useState } from 'react'
import { CalendarDays, Download, Info, TrendingUp, Wind, ChevronRight } from 'lucide-react'
import {
  marketStats,
  mw,
  gw,
  quarter,
  stamp,
  zone,
  windowFor,
  readable,
  type Snapshot,
  type Lang,
  type Row,
} from './data'
type Base = {
  t: Lang
  de: boolean
  snapshot: Snapshot
  offset: number
  choose: (day: number, idx?: number) => void
}
function label(n: number | null | undefined, de: boolean, precision = 2) {
  return n == null ? '…' : mw(n, de, precision)
}
function fmt(t: number, de: boolean) {
  return stamp(t, true, de) + ' ' + zone(t)
}
export function History({ snapshot, offset, de, t, choose, anchor }: Base & { anchor: number }) {
  return (
    <div className="windows">
      <p>
        {t(
          'Select a 24-hour window. Each one ends a day earlier and follows Berlin time.',
          '24 Stunden auswählen. Jedes Fenster endet einen Tag früher. Alle Zeiten in Berliner Ortszeit.',
        )}
      </p>
      {Array.from({ length: 7 }, (_, i) => {
        const range = windowFor(snapshot, i, anchor),
          count = range.filter(readable).length
        return (
          <button
            key={i}
            disabled={!range.some((r) => readable(r) || r.offshore != null || r.b)}
            aria-pressed={i === offset}
            onClick={() => choose(i)}
          >
            <CalendarDays size={17} />
            <div>
              <b>
                {i === 0
                  ? t('Latest 24 hours', 'Letzte 24 Stunden')
                  : i === 1
                    ? t('One day earlier', 'Einen Tag früher')
                    : i + t(' days earlier', ' Tage früher')}
              </b>
              <small>
                {stamp(range[0].t, true, de)} → {fmt(range[95].t + quarter, de)}
              </small>
            </div>
            <small>{count}/96</small>
            <ChevronRight size={15} />
          </button>
        )
      })}
      <p>
        {t(
          'Coverage counts only reported wind and demand. Forecasts are excluded.',
          'Die Abdeckung zählt nur gemeldete Windleistung und Netzlast ohne Prognosen.',
        )}
      </p>
    </div>
  )
}
function download(rows: Row[]) {
  const headings = [
    'start_utc',
    'end_utc',
    'offshore_mw',
    'onshore_mw',
    'solar_mw',
    'biomass_mw',
    'hydro_mw',
    'other_renewables_mw',
    'lignite_mw',
    'hard_coal_mw',
    'gas_mw',
    'pumped_generation_mw',
    'other_conventional_mw',
    'grid_load_mw',
    'offshore_forecast_mw',
    'onshore_forecast_mw',
    'solar_forecast_mw',
    'grid_load_forecast_mw',
    'energy_charts_reported_fields',
    'de_lu_day_ahead_eur_per_mwh',
    ...['AT', 'BE', 'CZ', 'DK', 'FR', 'LU', 'NL', 'NO', 'PL', 'SE', 'CH'].map(
      (k) => 'net_import_' + k + '_mw',
    ),
    'source',
  ]
  const csv = [
    headings,
    ...rows.map((r) => [
      new Date(r.t).toISOString(),
      new Date(r.t + quarter).toISOString(),
      ...r.m,
      r.l,
      r.offshore,
      r.onshore,
      r.solar,
      r.demand,
      r.ec?.join('|'),
      r.price,
      ...(r.b ?? Array(11).fill(null)),
      'Bundesnetzagentur SMARD.de and Fraunhofer ISE Energy-Charts.info | CC BY 4.0 | https://hillol.de/stromatlas/',
    ]),
  ]
    .map((c) => c.join(','))
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download =
    'StromAtlas_' + new Date(rows[0].t).toISOString().slice(0, 16).replace(':', '') + 'Z.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}
export function Export({ t, rows }: { t: Lang; rows: Row[] }) {
  return (
    <button
      className="tool export"
      onClick={() => download(rows)}
      title={t('Download selected 24 hours as CSV', 'Gewählte 24 Stunden als CSV herunterladen')}
    >
      <Download size={15} />
      CSV
    </button>
  )
}
function bars(
  values: (number | null)[],
  scale: number,
  min: number,
  cursor: number,
  colour: string,
) {
  const y = (n: number) => 100 - ((n - min) * 100) / scale
  return values.map((v, i) =>
    v == null ? null : (
      <rect
        key={i}
        x={i * 10 + 0.6}
        width={8.8}
        y={Math.min(y(v), y(0))}
        height={Math.max(0.7, Math.abs(y(v) - y(0)))}
        rx=".85"
        fill={i === cursor ? '#fff' : v < 0 ? '#ff947b' : colour}
        opacity={i === cursor ? 1 : 0.84}
      />
    ),
  )
}
function Plot({
  values,
  other,
  at,
  colour,
  de,
  t,
  title,
  unit,
  price = false,
}: {
  values: (number | null)[]
  other?: (number | null)[]
  at: number
  colour: string
  de: boolean
  t: Lang
  title: string
  unit: string
  price?: boolean
}) {
  const all = [...values, ...(other ?? [])].filter((v): v is number => v != null)
  const high = Math.max(1, ...all),
    low = Math.min(0, ...all),
    diff = high - low
  const y = (v: number) => 100 - ((v - low) * 100) / diff
  const fmt = (n: number | null) => (price ? label(n, de) : gw(n, de, 2))
  const path = other
    ?.map((v, i) =>
      v == null ? '' : (other[i - 1] == null ? 'M' : 'L') + (i * 10 + 5) + ' ' + y(v),
    )
    .join(' ')
  return (
    <div className="plot">
      <div className="plot-title">
        <span>
          <i style={{ background: colour }} />
          {title}
        </span>
        <strong>
          {fmt(values[at])} <small>{unit}</small>
        </strong>
        {other && (
          <span className="forecast-name">
            <i />
            {t('Forecast', 'Prognose')} <b>{fmt(other[at])} GW</b>
          </span>
        )}
      </div>
      <div className="plot-body">
        <div className="axis">
          <span>{fmt(high)}</span>
          <span>{fmt(low)}</span>
        </div>
        <svg viewBox="0 0 960 100" preserveAspectRatio="none" aria-hidden="true">
          {[0, 25, 50, 75, 100, y(0)].map((n, i) => (
            <line
              key={i}
              x1={0}
              x2={960}
              y1={n}
              y2={n}
              stroke={i === 5 ? '#637f91' : '#243846'}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {bars(values, diff, low, at, colour)}
          {path && (
            <path
              d={path}
              fill="none"
              stroke="#f4d28c"
              strokeWidth="2"
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <line
            x1={at * 10 + 5}
            x2={at * 10 + 5}
            y1={0}
            y2={100}
            stroke="#fff"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
    </div>
  )
}
export function Market({
  rows,
  t,
  de,
  offset,
  choose,
  pos,
  help,
  calendar,
}: Base & { rows: Row[]; pos: number; help: () => void; calendar: () => void }) {
  const [hover, mark] = useState<number | null>(null)
  const cursor = hover ?? pos
  const stats = marketStats(rows)
  const unit = '€/MWh'
  const cards = [
    [t('Average price', 'Durchschnittspreis'), label(stats.average, de), unit],
    [t('Offshore capture price', 'Marktwert Offshore'), label(stats.capture, de), unit],
    [t('Negative prices', 'Negative Preise'), label(stats.negativeHours, de, 2), 'h'],
    [
      t('Offshore output at negative prices', 'Offshore bei Negativpreisen'),
      label(stats.negativeShare, de, 1),
      '%',
    ],
  ]
  const dt = rows[cursor].t
  return (
    <section
      className="market"
      aria-label={t('Price and offshore wind', 'Preis und Offshore-Wind')}
    >
      <div className="market-inner">
        <div className="market-head">
          <div>
            <div className="eyebrow">
              <TrendingUp size={16} /> DE / LU · {t('Day-ahead market', 'Day-Ahead-Markt')}
            </div>
            <h1>{t('Offshore wind & prices', 'Offshore-Wind & Preise')}</h1>
          </div>
          <div>
            <button className="tool period-btn" onClick={calendar}>
              <CalendarDays size={15} />
              {t('Change day', 'Tag wählen')}
            </button>
            <Export {...{ t, rows }} />
          </div>
        </div>
        <div className="stat-set">
          {cards.map(([name, value, u], i) => (
            <div key={i}>
              <span>{name}</span>
              <strong>
                {value} <small>{u}</small>
              </strong>
            </div>
          ))}
        </div>
        <div className="surface charts">
          <div className="row">
            <button onClick={calendar}>
              <CalendarDays size={15} />
              {fmt(dt, de)}
              <ChevronRight size={14} />
            </button>
            <button onClick={help} className="muted">
              <Info size={15} />
              {t('Method', 'Methode')}
            </button>
          </div>
          <div className="plots">
            <Plot
              values={rows.map((r) => r.price ?? null)}
              colour="#73c9ff"
              at={cursor}
              t={t}
              de={de}
              title={t('Day-ahead price', 'Day-Ahead-Preis')}
              unit={unit}
              price
            />
            <Plot
              values={rows.map((r) => r.m[0])}
              other={rows.map((r) => r.offshore ?? null)}
              colour="#50e2c3"
              at={cursor}
              t={t}
              de={de}
              title={t('Offshore wind', 'Offshore-Wind')}
              unit="GW"
            />
            <input
              className="plot-select"
              type="range"
              min={0}
              max={95}
              value={pos}
              aria-label={t('Select chart interval', 'Diagrammzeit wählen')}
              aria-valuetext={fmt(rows[pos].t, de)}
              onChange={(e) => {
                mark(null)
                choose(offset, Number(e.target.value))
              }}
              onPointerMove={(e) => {
                if (e.pointerType === 'mouse' && e.buttons === 0) {
                  const box = e.currentTarget.getBoundingClientRect()
                  mark(
                    Math.max(0, Math.min(95, Math.floor(((e.clientX - box.x) * 96) / box.width))),
                  )
                }
              }}
              onPointerLeave={() => mark(null)}
              onBlur={() => mark(null)}
            />
          </div>
          <div className="chart-ticks">
            {[0, 16, 32, 48, 64, 80, 95].map((k) => (
              <span key={k}>{stamp(rows[k].t)}</span>
            ))}
          </div>
        </div>
        <div className="market-note">
          <Wind size={17} />
          <span>
            {stats.paired === 96
              ? t(
                  'The offshore capture price weights each market price by the electricity generated offshore in that quarter hour.',
                  'Der Marktwert gewichtet den Preis jeder Viertelstunde mit der Offshore-Erzeugung.',
                )
              : t('Paired readings', 'Wertepaare') +
                ' · ' +
                stats.paired +
                '/96. ' +
                t(
                  'Incomplete series are excluded from daily metrics.',
                  'Nur vollständige Reihen fließen in die Tageswerte ein.',
                )}
          </span>
        </div>
      </div>
    </section>
  )
}
