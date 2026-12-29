import { useContext, useEffect, useRef, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowUpRight as External,
  ChevronRight,
  ChevronLeft,
  Wind,
  Sun,
  Droplet,
  Leaf,
  Factory,
  Flame,
  Waves,
  Settings2,
  X,
  Search,
  Info,
  MapPin,
  RefreshCw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { Export } from './Market'
import { WindAtSea } from './Weather'
import { Sites, code, countries, laender, type Site } from './sites'
import {
  gw,
  forecast,
  reading,
  displayedWind,
  displayField,
  windForecast,
  type Metric,
  mw,
  net,
  quarter,
  stamp,
  zone,
  total,
  wind,
  type Row,
  type Lang,
  type View,
  type Snapshot,
} from './data'
import { Rotor } from './Map'
const sea = '#4ae8c6'
export const sky = '#64d2ff'
type Common = { de: boolean; t: Lang; row: Row; rows: Row[] }
type PanelProps = Common & {
  view: View
  detail: Site | null
  close: () => void
  border: number | null
  borderDelayed: boolean
  select: (i: number) => void
  pick: (s: Site) => void
  help: () => void
  go: (v: View) => void
  expanded: boolean
  expand: () => void
  search: () => void
}
export function Trace({
  values,
  predictions,
  color = sea,
  filled = false,
  id = 'wind',
}: {
  values: (number | null)[]
  predictions?: boolean[]
  color?: string
  filled?: boolean
  id?: string
}) {
  const defined = values.filter((x): x is number => x != null)
  const top = Math.max(1, ...defined),
    bottom = Math.min(...defined, top - 5)
  const points: { part: string[]; predicted: boolean }[] = []
  values.forEach((v, i) => {
    if (v == null) return
    const predicted = !!predictions?.[i]
    const previous = points.at(-1)
    if (!i || values[i - 1] == null || previous?.predicted !== predicted) {
      const join = previous && values[i - 1] != null ? previous.part.slice(-1) : []
      points.push({ part: join, predicted })
    }
    points
      .at(-1)!
      .part.push(
        1 + (i * 498) / (values.length - 1) + ',' + (48 - (43 * (v - bottom)) / (top - bottom)),
      )
  })
  return (
    <svg className="trace" viewBox="0 0 500 52" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={color} stopOpacity=".33" />
          <stop offset="1" stopColor={color} stopOpacity=".01" />
        </linearGradient>
      </defs>
      {points.map(({ part, predicted }, i) => (
        <g key={i}>
          {filled && !predicted && (
            <polygon
              points={
                part.join(' ') +
                ' ' +
                part.at(-1)!.split(',')[0] +
                ',52 ' +
                part[0].split(',')[0] +
                ',52'
              }
              fill={'url(#' + id + ')'}
            />
          )}
          <polyline
            vectorEffect="non-scaling-stroke"
            strokeWidth="1.8"
            points={part.join(' ')}
            fill="none"
            stroke={predicted ? '#ffca76' : color}
            strokeDasharray={predicted ? '4 3' : undefined}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>
      ))}
    </svg>
  )
}
function Overview({ row, rows, t, de, go, help, search }: PanelProps) {
  const w = displayedWind(row)
  const predicted = windForecast(row, 'grid')
  const load = reading(row, 'demand')
  const keys: Metric[] = ['onshore', 'offshore', 'solar']
  const types: [string, number | null, string, typeof Wind][] = [
    [t('Onshore wind', 'Wind an Land'), reading(row, 'onshore').value, sky, Wind],
    [t('Offshore wind', 'Wind auf See'), reading(row, 'offshore').value, sea, Waves],
    [t('Solar', 'Solar'), reading(row, 'solar').value, '#ffca65', Sun],
    [t('Biomass', 'Biomasse'), row.m[3], '#a4d980', Leaf],
    [t('Hydro', 'Wasserkraft'), row.m[4], '#8398ff', Droplet],
    [t('Coal', 'Kohle'), total([row.m[6], row.m[7]]), '#a2afc6', Factory],
    [t('Natural gas', 'Erdgas'), row.m[8], '#f59e79', Flame],
    [
      t('Other & storage', 'Sonstige & Speicher'),
      total([row.m[5], row.m[9], row.m[10]]),
      '#ba9ff5',
      Settings2,
    ],
  ]
  const sum = total(row.m),
    cross = net(row)
  return (
    <>
      <div className="row heading">
        <h2>
          <i className="flag" />
          {t('Germany', 'Deutschland')}
        </h2>
        <button className="icon" title={t('Data details', 'Datendetails')} onClick={help}>
          <Info />
        </button>
      </div>
      <div className="hero">
        <div>
          <span className={predicted ? 'predicted' : 'muted'}>
            {predicted
              ? t('Wind forecast', 'Windprognose')
              : t('Total wind power', 'Windleistung gesamt')}
          </span>
          <div className="main-value">
            {gw(w, de)}
            <small>GW</small>
          </div>
        </div>
        <div
          className="mini"
          title={t('Wind over the past 24 hours', 'Wind der letzten 24 Stunden')}
        >
          <Trace
            values={rows.map(displayedWind)}
            predictions={rows.map((r) => windForecast(r, 'grid'))}
            filled
            id="overview"
          />
        </div>
      </div>
      {w != null && !predicted && row.l && (
        <div className="ratio">
          <b>{mw((w / row.l) * 100, de, 1)}%</b> {t('of grid demand', 'der Netzlast')}
        </div>
      )}
      <div className="two">
        <div>
          <span className={load.source === 'Forecast' ? 'predicted' : ''}>
            {load.source === 'Forecast'
              ? t('Demand forecast', 'Lastprognose')
              : t('Grid demand', 'Netzlast')}
          </span>
          <strong>
            {gw(load.value, de)} <small>GW</small>
          </strong>
        </div>
        <button onClick={() => go('borders')}>
          <span>
            {cross == null
              ? t('Exchange', 'Austausch')
              : cross > 0
                ? t('Net import', 'Nettoimport')
                : cross < 0
                  ? t('Net export', 'Nettoexport')
                  : t('Net balance', 'Saldo')}{' '}
            <ChevronRight size={13} />
          </span>
          <strong>
            {cross == null ? (
              <small>{t('View latest', 'Letzte Werte')}</small>
            ) : (
              <>
                {gw(Math.abs(cross), de)} <small>GW</small>
              </>
            )}
          </strong>
        </button>
      </div>
      <div className="row subheading">
        <h3>{t('Generation', 'Erzeugung')}</h3>
        <span>{sum != null ? gw(sum, de) + ' GW' : t('GW by source', 'GW je Quelle')}</span>
      </div>
      {sum != null && sum > 0 && (
        <div className="stack">
          {types.map(([k, n, c]) => (
            <i key={k} style={{ width: (100 * (n ?? 0)) / sum + '%', background: c }} />
          ))}
        </div>
      )}
      <div className="sources">
        {types.map(([name, value, color, Icon], i) => {
          const isForecast = i < 3 && reading(row, keys[i]).source === 'Forecast'
          const contents = (
            <>
              <Icon size={16} color={color} />
              <span>
                {name}
                {i <= 1 && <ChevronRight size={12} />}
              </span>
              <i className={isForecast ? 'forecast-bar' : ''}>
                <em
                  style={{
                    background: color,
                    width:
                      Math.min(
                        100,
                        ((value ?? 0) / Math.max(1, ...types.map((a) => a[1] ?? 0))) * 100,
                      ) + '%',
                  }}
                />
              </i>
              <b>
                {isForecast ? (
                  <span className="pending" title={t('Forecast', 'Prognose')}>
                    {gw(value, de)} {de ? 'Pro.' : 'fcst'}
                  </span>
                ) : value === null ? (
                  <span className="pending">{t('Pending', 'Offen')}</span>
                ) : value > 0 && value < 50 ? (
                  de ? (
                    '<0,1'
                  ) : (
                    '<0.1'
                  )
                ) : (
                  gw(value, de)
                )}
              </b>
            </>
          )
          return i <= 1 ? (
            <button key={i} onClick={() => (i === 1 ? go('offshore') : search())}>
              {contents}
            </button>
          ) : (
            <div key={i}>{contents}</div>
          )
        })}
      </div>
      {sum === null && (
        <button className="incomplete" onClick={help}>
          <i />
          {keys.some((k) => reading(row, k).source === 'Forecast')
            ? t('fcst = forecast · reported total pending', 'Pro. = Prognose · Summe noch offen')
            : t('Why is a reading missing?', 'Warum fehlen Daten?')}
        </button>
      )}
    </>
  )
}
function Offshore({ row, rows, t, de, pick, go }: PanelProps) {
  const sites = useContext(Sites)
  const [basin, filter] = useState(0)
  const farms = sites.filter(
    (s) => s.kind === 'sea' && (!basin || (basin === 1 ? s.pt[0] < 10 : s.pt[0] >= 10)),
  )
  const f = forecast(row, true),
    gap = f != null && row.m[0] != null ? row.m[0] - f : null
  return (
    <>
      <div className="row heading">
        <h2>
          <Waves color={sea} />
          {t('Offshore wind', 'Wind auf See')}
        </h2>
      </div>
      <div className="hero">
        <div>
          <span className={windForecast(row, 'offshore') ? 'predicted' : 'muted'}>
            {windForecast(row, 'offshore')
              ? t('Offshore forecast', 'Offshore-Prognose')
              : t('German offshore output', 'Offshore-Einspeisung')}
          </span>
          <div className="main-value">
            {gw(displayField('offshore', row), de, 2)}
            <small>GW</small>
          </div>
        </div>
        <div className="mini">
          <Trace
            values={rows.map((d) => displayField('offshore', d))}
            predictions={rows.map((d) => windForecast(d, 'offshore'))}
            id="off"
            filled
          />
        </div>
      </div>
      <div className="two">
        {['TenneT', '50Hertz'].map((name, i) => (
          <div key={i}>
            <span>
              {name} · {t('zone', 'Zone')}
            </span>
            <strong>
              {gw(row.r?.[i] ?? null, de, 2)} <small>GW</small>
            </strong>
          </div>
        ))}
      </div>
      <button className="forecast-block" onClick={() => go('market')}>
        <div>
          <span>{t('Forecast', 'Prognose')}</span>
          <strong>{gw(f, de, 2)} GW</strong>
        </div>
        <div>
          <span>{t('Actual vs forecast', 'Ist minus Prognose')}</span>
          <strong className={gap != null && gap >= 0 ? 'up' : 'down'}>
            {gap != null && gap > 0 ? '+' : ''}
            {mw(gap, de)} MW
          </strong>
        </div>
        <ChevronRight size={16} />
      </button>
      <h3>
        {t('Explore wind farms', 'Windparks entdecken')} <small>{farms.length}</small>
      </h3>
      <div className="pills">
        {[t('All', 'Alle'), t('North Sea', 'Nordsee'), t('Baltic Sea', 'Ostsee')].map((n, i) => (
          <button key={i} aria-pressed={i === basin} onClick={() => filter(i)}>
            {n}
          </button>
        ))}
      </div>
      <div className="sum-farms">
        {mw(
          farms.reduce((a, f) => a + (f.count ?? 0), 0),
          de,
        )}{' '}
        {t('turbines', 'Turbinen')} ·{' '}
        {gw(
          farms.reduce((a, f) => a + f.mw, 0),
          de,
          2,
        )}{' '}
        GW {t('registered', 'registriert')}
      </div>
      <div className="plantlist">
        {farms.map((site) => (
          <SiteButton site={site} key={site.name} pick={pick} de={de} />
        ))}
      </div>
    </>
  )
}
function SiteButton({ site, pick, de }: { site: Site; pick: (s: Site) => void; de: boolean }) {
  return (
    <button onClick={() => pick(site)}>
      {site.kind === 'sea' ? <Wind size={16} color={sea} /> : <MapPin size={16} color={sky} />}{' '}
      <span>
        {site.name}
        {site.kind === 'wind' && (
          <small className="kind-label"> · {de ? 'Kreis' : 'district'}</small>
        )}
      </span>
      <small>
        {mw(site.mw, de, site.mw % 1 ? 1 : 0)} MW{site.kind === 'solar' ? 'p' : ''}
      </small>
      <ChevronRight size={14} />
    </button>
  )
}
function Borders({ row, rows, t, de, border, borderDelayed, select }: PanelProps) {
  const values = row.b
  const n = net(row)
  return (
    <>
      <div className="row heading">
        <h2>{t('Physical exchange', 'Stromaustausch')}</h2>
      </div>
      <div className="hero">
        <div>
          <span className="muted">
            {n != null && n !== 0
              ? n < 0
                ? t('Net export', 'Nettoexport')
                : t('Net import', 'Nettoimport')
              : t('Net balance', 'Saldo')}
          </span>
          <div className={'main-value ' + (n != null && n < 0 ? 'out' : 'in')}>
            {gw(n == null ? null : Math.abs(n), de, 2)}
            <small>GW</small>
          </div>
        </div>
        <div className="mini">
          <Trace
            color={n != null && n < 0 ? '#ffb468' : sky}
            values={rows.map(net)}
            id="border"
            filled
          />
        </div>
      </div>
      <p className="note">
        {row.borderPending
          ? t(
              'Border readings pending for this interval.',
              'Für diese Viertelstunde fehlen verlässliche Grenzdaten.',
            )
          : borderDelayed && values
            ? t(
                'Several flows dropped to zero at once. Showing readings from ',
                'Mehrere Grenzflüsse fielen gleichzeitig auf null. Daten vom ',
              ) +
              stamp(row.t, true, de) +
              ' ' +
              zone(row.t) +
              '.'
            : t(
                'Measured net flows across each border. Select a country to see its last 24 hours.',
                'Gemessener Saldo je Grenze. Land für die letzten 24 Stunden wählen.',
              )}
      </p>
      <div className="borderlist">
        {code.map((cc, i) => {
          const val = values?.[i] ?? null
          const Arrow = val != null && val < 0 ? ArrowUpRight : ArrowDownLeft
          return (
            <div key={i} className={border === i ? 'open' : ''}>
              <button aria-expanded={border === i} onClick={() => select(i)}>
                <span>{cc}</span>
                {(de ? laender : countries)[i]}{' '}
                <strong className={val == null ? '' : val < 0 ? 'out' : 'in'}>
                  {val != null && val !== 0 && <Arrow size={14} />}{' '}
                  {mw(val == null ? null : Math.abs(val), de)} MW
                </strong>
              </button>
              {border === i && (
                <div className="bdetail">
                  <span>
                    {val == null
                      ? t('Reading pending', 'Wert ausstehend')
                      : val === 0
                        ? t('Balanced', 'Ausgeglichen')
                        : val < 0
                          ? t('From Germany', 'Aus Deutschland')
                          : t('To Germany', 'Nach Deutschland')}
                  </span>
                  <Trace id="single" values={rows.map((r) => r.b?.[i] ?? null)} color={sky} />
                  <small>
                    {t('Positive = import to Germany', 'Positiv = Import nach Deutschland')}
                  </small>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
function Details({ detail: s, row, t, de, close }: PanelProps & { detail: Site }) {
  const district = s.kind === 'wind'
  const wind = s.kind === 'sea',
    north = s.pt[0] < 10
  return (
    <>
      <button className="backlink" onClick={close}>
        <ChevronLeft size={16} />
        {t('Back to overview', 'Zurück zur Übersicht')}
      </button>
      <div className="plant-icon">{wind || district ? <Rotor active={false} /> : <MapPin />}</div>
      <h2>{s.name}</h2>
      <p className="note">
        {wind
          ? north
            ? t('North Sea', 'Nordsee')
            : t('Baltic Sea', 'Ostsee')
          : (
              {
                hydro: t('Pumped storage', 'Pumpspeicher'),
                coal: t('Coal', 'Kohle'),
                solar: 'Solar',
                gas: t('Gas', 'Erdgas'),
                wind: t('Onshore wind · district', 'Wind an Land · Kreis'),
              } as Record<string, string>
            )[s.kind]}{' '}
        · {s.pt[1].toFixed(2)}° N, {s.pt[0].toFixed(2)}° E
      </p>
      <div className="hero">
        <div>
          <span className="muted">
            {t('Installed capacity', 'Installierte Leistung')}
            {s.register && <small>{t(' · gross', ' · brutto')}</small>}
          </span>
          <div className="main-value">
            {mw(s.mw, de, Number.isInteger(s.mw) ? 0 : Math.round(s.mw * 10) === s.mw * 10 ? 1 : 2)}
            <small>MW{s.kind === 'solar' ? 'p' : ''}</small>
          </div>
        </div>
      </div>
      {s.count && (
        <div className="two">
          <div>
            <span>{t('Turbines', 'Turbinen')}</span>
            <strong>{s.count}</strong>
          </div>
          <div>
            <span>{t('Avg. per turbine', 'Ø je Turbine')}</span>
            <strong>
              {mw(s.mw / s.count, de, 2)} <small>MW</small>
            </strong>
          </div>
        </div>
      )}
      {wind && <WindAtSea site={s} at={row.t} t={t} de={de} />}
      {wind && (s.hub || s.rotor) ? (
        <div className="specs">
          {s.hub && (
            <span>
              {t('Hub height', 'Nabenhöhe')} <b>{mw(s.hub, de, s.hub % 1 ? 1 : 0)} m</b>
            </span>
          )}
          {s.rotor && (
            <span>
              {t('Rotor diameter', 'Rotordurchmesser')}{' '}
              <b>{mw(s.rotor, de, s.rotor % 1 ? 1 : 0)} m</b>
            </span>
          )}
        </div>
      ) : null}
      <p className="note">
        {district
          ? t(
              'Registered onshore units grouped by district. The pin marks their average location.',
              'Registrierte Windräder je Kreis. Der Punkt zeigt ihre mittlere Lage.',
            )
          : wind
            ? t(
                'Gross capacity of registered turbines. Dimensions are medians. Generation is reported for the whole grid area.',
                'Bruttoleistung der registrierten Anlagen. Maße sind Medianwerte. Einspeisung nur für die gesamte Regelzone.',
              )
            : t(
                'Rated capacity. Individual site production is unavailable.',
                'Nennleistung. Für diese Anlage liegt kein Produktionswert vor.',
              )}
      </p>
      {wind && (
        <div className="region-note">
          <span>
            {north ? 'TenneT' : '50Hertz'} ·{' '}
            {t('all offshore wind in this zone', 'gesamte Offshore-Zone')}
          </span>
          <strong>{gw(row.r?.[north ? 0 : 1] ?? null, de, 2)} GW</strong>
        </div>
      )}
      <a className="link" href={s.ref} target="_blank" rel="noreferrer">
        {s.register
          ? 'MaStR · ' +
            s.register.slice(6) +
            '.' +
            s.register.slice(4, 6) +
            '.' +
            s.register.slice(0, 4)
          : t('Plant reference', 'Anlagenquelle')}{' '}
        <External size={15} />
      </a>
    </>
  )
}
export function Panel(props: PanelProps) {
  const { detail, view, border, expanded, expand, t, row, de } = props
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
  }, [view, detail])
  useEffect(() => {
    if (border != null) scroll.current?.querySelector('.open')?.scrollIntoView({ block: 'nearest' })
  }, [border])
  const v = displayField(view, row)
  return (
    <aside
      className={'panel surface ' + (expanded ? 'expanded ' : '') + (detail ? 'show-detail' : '')}
      aria-label={t('Electricity readings', 'Stromdaten')}
    >
      <button className="sheet-handle" onClick={expand} aria-expanded={expanded}>
        <span>
          {detail
            ? detail.name
            : windForecast(row, view)
              ? view === 'offshore'
                ? t('Offshore forecast', 'Offshore-Prognose')
                : t('Wind forecast', 'Windprognose')
              : view === 'borders'
                ? v != null && v < 0
                  ? t('Net export', 'Nettoexport')
                  : t('Net import', 'Nettoimport')
                : view === 'offshore'
                  ? t('Offshore wind', 'Wind auf See')
                  : t('Wind power', 'Windleistung')}
        </span>
        <b>
          {detail
            ? mw(detail.mw, de, detail.mw % 1 ? 1 : 0) + ' MW'
            : gw(v == null ? null : Math.abs(v), de) + ' GW'}
        </b>
        <span>
          {expanded ? t('Map', 'Karte') : detail ? t('Details', 'Details') : t('More', 'Mehr')}{' '}
          {expanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </span>
      </button>
      <div ref={scroll} className="metrics" key={detail?.name || view}>
        {detail ? (
          <Details {...props} detail={detail} />
        ) : view === 'offshore' ? (
          <Offshore {...props} />
        ) : view === 'borders' ? (
          <Borders {...props} />
        ) : (
          <Overview {...props} />
        )}
      </div>
    </aside>
  )
}

export function Dialog({
  name,
  close,
  children,
  t,
}: {
  name: string
  close: () => void
  children: React.ReactNode
  t: Lang
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={name}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <div className="row">
          <h2>{name}</h2>
          <button className="icon" aria-label={t('Close', 'Schließen')} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}
export function Finder({
  t,
  de,
  pick,
  land = false,
}: {
  t: Lang
  de: boolean
  pick: (s: Site) => void
  land?: boolean
}) {
  const sites = useContext(Sites)
  const [group, select] = useState(land ? 2 : 0)
  const [q, set] = useState('')
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/ue/g, 'u')
      .replace(/oe/g, 'o')
      .replace(/ae/g, 'a')
      .replace(/ß/g, 'ss')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '')
  const list = sites
    .filter((s) => group === 0 || s.kind === (group === 2 ? 'wind' : 'sea'))
    .filter((s) =>
      norm(
        s.name +
          ' ' +
          (s.kind === 'sea'
            ? s.pt[0] < 10
              ? 'North Sea Nordsee'
              : 'Baltic Sea Ostsee'
            : s.kind === 'wind'
              ? 'onshore wind an land district kreis'
              : s.kind),
      ).includes(norm(q)),
    )
  return (
    <>
      <label className="query">
        <Search />
        <input
          autoFocus
          aria-label={t('Plant name', 'Anlagenname')}
          placeholder={t('Try Nordergründe or Baltic Sea', 'Z. B. Nordergründe oder Ostsee')}
          value={q}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && list.length) pick(list[0])
          }}
        />
      </label>
      <div className="pills finder-pills">
        {[t('All', 'Alle'), t('Offshore', 'Auf See'), t('Districts', 'Kreise')].map((n, i) => (
          <button key={i} aria-pressed={group === i} onClick={() => select(i)}>
            {n}
          </button>
        ))}
      </div>
      <div className="plantlist">
        {list.map((s) => (
          <SiteButton key={s.name} site={s} de={de} pick={pick} />
        ))}
        {!list.length && (
          <p>{t('No matching site in this selection.', 'Keine passende Anlage in der Auswahl.')}</p>
        )}
      </div>
      <p className="note">
        {t(
          'Registered wind capacity and selected power plants',
          'Registrierte Windleistung und ausgewählte Kraftwerke',
        )}
      </p>
    </>
  )
}
export function Method({
  t,
  de,
  row,
  snapshot,
  latestData,
  time,
  rows,
  retry,
  status,
}: Common & {
  snapshot: Snapshot
  latestData: Snapshot
  time: number
  retry: () => void
  status: string
}) {
  const edition = useContext(Sites)[0].register!
  const freq = latestData.frequency
  const checked = snapshot.rows.filter(
    (r) =>
      r.c != null &&
      r.m[0] != null &&
      !r.ec?.includes('offshore') &&
      r.t <= row.t &&
      r.t > row.t - 86400000,
  )
  const delta = checked.map((r) => Math.abs(r.c! - r.m[0]!))
  return (
    <div className="method">
      <p>
        {t('An independent project by', 'Ein unabhängiges Projekt von')}{' '}
        <a href="https://hillol.de/" target="_blank" rel="noreferrer">
          Hillol Sarker Jogesh
        </a>
        .{' '}
        {t(
          'All times use Berlin local time. Each value is the average for the 15 minutes starting at the time shown.',
          'Alle Zeiten in Berliner Ortszeit. Jeder Wert ist der Mittelwert für die 15 Minuten ab der angezeigten Uhrzeit.',
        )}
      </p>
      <div className="check">
        <div>
          <b>
            {t('Snapshot checked', 'Datenstand')} · {stamp(latestData.generated, true, de)}{' '}
            {zone(latestData.generated)}
          </b>
          <span>
            {t('Interval ends', 'Intervallende')} · {stamp(row.t + quarter, true, de)}{' '}
            {zone(row.t + quarter)}
          </span>
        </div>
        <button
          className="icon"
          title={t('Refresh', 'Aktualisieren')}
          disabled={status === 'updating'}
          onClick={retry}
        >
          <RefreshCw className={status === 'updating' ? 'spin' : ''} />
        </button>
      </div>
      <div className="timings">
        <h3>{t('Latest available intervals', 'Letzte verfügbare Intervalle')}</h3>
        {[
          [t('Grid demand', 'Netzlast'), latestData.rows.findLast((r) => r.l != null)],
          [t('Wind generation', 'Windstrom'), latestData.rows.findLast((r) => wind(r) != null)],
          [t('Solar', 'Solar'), latestData.rows.findLast((r) => r.m[2] != null)],
          [
            t('Day-ahead price', 'Day-Ahead-Preis'),
            latestData.rows.findLast((r) => r.price != null),
          ],
          [t('Border flows', 'Grenzflüsse'), latestData.rows.findLast((r) => r.b != null)],
        ].map(([label, reading]) => {
          const item = reading as Row | undefined
          return (
            <div key={String(label)} className="row">
              <span>{String(label)}</span>
              <b>
                {item ? stamp(item.t, true, de) + ' ' + zone(item.t) : t('Pending', 'Ausstehend')}
              </b>
            </div>
          )
        })}
      </div>
      <div className="timings">
        <h3>
          {t('Sources at ', 'Quellen um ')}
          {stamp(row.t, true, de)} {zone(row.t)}
        </h3>
        {(['offshore', 'onshore', 'solar', 'demand'] as const).map((key, i) => {
          const label = [
            t('Offshore wind', 'Wind auf See'),
            t('Onshore wind', 'Wind an Land'),
            'Solar',
            t('Grid demand', 'Netzlast'),
          ][i]
          const source = reading(row, key).source
          return (
            <div key={key} className="row">
              <span>{label}</span>
              <b className={source === 'Forecast' ? 'predicted' : ''}>
                {source === 'Forecast'
                  ? t('SMARD forecast', 'SMARD-Prognose')
                  : (source ?? t('Pending', 'Offen'))}
              </b>
            </div>
          )
        })}
      </div>
      {freq && (
        <div className="freq-note">
          <b>{t('Grid frequency', 'Netzfrequenz')} · Freiburg</b>
          <div>
            {mw(freq.hz, de, 3)} Hz · {stamp(freq.at, true, de)} {zone(freq.at)}{' '}
            {time - freq.at > 1200000 ? t('(saved)', '(gespeichert)') : ''}
          </div>
          <small>
            {t('Last 15 min of samples', 'Letzte 15 Minuten')} · {mw(freq.min, de, 3)} –{' '}
            {mw(freq.max, de, 3)} Hz · {mw(freq.samples, de)} {t('samples', 'Werte')}
          </small>
          <p>
            {t(
              'Energy-Charts frequency has its own clock and stays separate from replay.',
              'Die Frequenz von Energy-Charts hat einen eigenen Zeitstempel und gehört nicht zur Wiedergabe.',
            )}
          </p>
        </div>
      )}
      <div className="row export-row">
        <span>{t('Export these 24 hours', '24 Stunden exportieren')}</span>
        <Export {...{ t, rows }} />
      </div>
      {total(row.m) == null && (
        <p className="notice">
          {t(
            'One or more sources have not reported a value for this interval. The available readings are still shown.',
            'Für diese Viertelstunde fehlen einzelne Werte. Verfügbare Messwerte werden weiterhin angezeigt.',
          )}
        </p>
      )}
      <h3>{t('Generation and demand', 'Erzeugung und Verbrauch')}</h3>
      <p>
        <a
          href="https://www.smard.de/home/downloadcenter/download-marktdaten"
          target="_blank"
          rel="noreferrer"
        >
          Bundesnetzagentur | SMARD.de
        </a>{' '}
        · CC BY 4.0.{' '}
        {t(
          'Quarter-hourly MWh are multiplied by four for average MW. Some sources include estimates and later revisions. A missing value stays blank. Totals require all 11 categories. Wind divided by load is a ratio, not a tracing of electricity to consumers.',
          'Viertelstundenwerte in MWh werden für die mittlere Leistung in MW mit vier multipliziert. Einige Reihen enthalten Schätzungen und spätere Korrekturen. Fehlende Werte bleiben offen. Summen erfordern alle elf Kategorien. Windleistung geteilt durch Netzlast beschreibt ein Verhältnis, keinen Verbrauchsnachweis.',
        )}
      </p>
      <h3>{t('Forecasts and prices', 'Prognosen und Preise')}</h3>
      <p>
        {t(
          'For each interval, SMARD readings take priority over Energy-Charts. If both are missing, fcst and dashed amber lines indicate a SMARD forecast. Wind is labelled as a forecast if either component is forecast. Only reported values count towards generation totals, demand shares and capture prices. The day-ahead price covers Germany and Luxembourg.',
          'Je Viertelstunde haben SMARD-Werte Vorrang vor Energy-Charts. Fehlen beide, zeigen Pro. und gelb gestrichelte Linien eine SMARD-Prognose. Schon ein prognostizierter Windanteil kennzeichnet die gesamte Windleistung als Prognose. Nur gemeldete Werte zählen für Erzeugungssumme, Lastanteil und Marktwert. Der Day-Ahead-Preis gilt für Deutschland und Luxemburg.',
        )}
      </p>
      <h3>{t('Wind register and weather', 'Windregister und Wetter')}</h3>
      <p>
        <a
          href="https://www.marktstammdatenregister.de/MaStR/Datendownload"
          target="_blank"
          rel="noreferrer"
        >
          Bundesnetzagentur · Marktstammdatenregister
        </a>{' '}
        · {edition.slice(6)}.{edition.slice(4, 6)}.{edition.slice(0, 4)} ·{' '}
        <a href="https://www.govdata.de/dl-de/by-2-0" target="_blank" rel="noreferrer">
          dl-de/by-2-0
        </a>
        .{' '}
        {t(
          'Operating units with coordinates, grouped by offshore site or onshore district with at least three units. Gross registered ratings can differ from operator figures. The current register also appears during replay.',
          'Anlagen in Betrieb mit Koordinaten, nach Offshore-Park oder Kreis mit mindestens drei Anlagen gruppiert. Bruttoleistung kann von Betreiberangaben abweichen. Die aktuelle Ausgabe gilt auch im Rückblick.',
        )}
      </p>
      <p>
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>{' '}
        · CC BY 4.0.{' '}
        {t(
          'Hourly model wind at 100 m near the centre of each park. It describes weather conditions, not turbine output.',
          'Stündliche Modellwerte in 100 m Höhe nahe der Parkmitte. Die Werte beschreiben das Wetter, keine Turbinenleistung.',
        )}
      </p>
      <h3>{t('Physical flows', 'Physikalische Flüsse')}</h3>
      <p>
        <a href="https://api.energy-charts.info/" target="_blank" rel="noreferrer">
          Fraunhofer ISE · Energy-Charts.info
        </a>{' '}
        · CC BY 4.0.{' '}
        {t(
          'Arrows show reported net flows on schematic routes. When readings are delayed, the map dates the last available border flows and offshore model separately. Replay uses only the selected quarter. If three or more flows drop from at least 100 MW to zero together, we flag a possible reporting gap.',
          'Pfeile zeigen gemeldete Salden auf schematischen Routen. Bei Verzögerungen zeigt die Karte den letzten verfügbaren Stand für Grenzflüsse und Offshore-Modell mit eigener Uhrzeit. Im Rückblick gilt nur die gewählte Viertelstunde. Fallen mindestens drei Flüsse gleichzeitig von jeweils mindestens 100 MW auf null, weisen wir auf eine mögliche Datenlücke hin.',
        )}
      </p>
      <h3>{t('Offshore data check', 'Offshore-Datenprüfung')}</h3>
      <p>
        {delta.length
          ? t(
              'Largest difference between SMARD and Energy-Charts over ' +
                delta.length +
                ' overlapping intervals in the last day: ',
              'Größte Abweichung zwischen SMARD und Energy-Charts in ' +
                delta.length +
                ' gemeinsamen Intervallen des letzten Tages: ',
            ) +
            mw(Math.max(...delta), de, 2) +
            ' MW. ' +
            t(
              'The feeds can share upstream measurements.',
              'Die Quellen können auf denselben Messungen beruhen.',
            )
          : t('Waiting for matching readings.', 'Gemeinsame Messwerte stehen aus.')}
      </p>
      <h3>{t('Inside Germany · model', 'Innerhalb Deutschlands · Modell')}</h3>
      <p>
        {t(
          'Mint dots illustrate how offshore power alone could spread across a simplified network. A linear DC model injects reported zone totals at five representative coastal nodes and withdraws them uniformly. Actual power flows, congestion and individual turbine output cannot be inferred. Turbine rotation is illustrative.',
          'Türkise Punkte zeigen, wie sich Offshore-Strom in einem vereinfachten Netz verteilen könnte. Ein lineares Gleichstrommodell verteilt die Zonenwerte auf fünf Küstenknoten und entnimmt die Leistung gleichmäßig im Netz. Daraus lassen sich keine tatsächlichen Leitungsflüsse, Engpässe oder Turbinenleistungen ableiten. Rotoren sind schematisch.',
        )}
      </p>
      <p>
        <a href="https://doi.org/10.5281/zenodo.23896564" target="_blank" rel="noreferrer">
          PyPSA-Eur 0.8
        </a>{' '}
        · © OpenStreetMap contributors (ODbL) · Natural Earth.{' '}
        {t(
          'Five additional inland sites reflect December 2026.',
          'Fünf weitere Standorte an Land haben den Stand Dezember 2026.',
        )}
      </p>
      <a
        className="link"
        target="_blank"
        rel="noreferrer"
        href="https://github.com/hjsarker/stromatlas"
      >
        {t('Code, sources and limitations', 'Quellcode, Daten und Grenzen')} <External size={16} />
      </a>
    </div>
  )
}
