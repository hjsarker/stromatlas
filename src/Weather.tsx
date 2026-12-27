import { useEffect, useState } from 'react'
import { ArrowDown, Wind } from 'lucide-react'
import { mw, stamp, zone, type Lang } from './data'
import type { Site } from './sites'
type Point = [number, number, number]
type WindEntry = { name: string; lat: number; lon: number; series: Point[] }
type Weather = { generated: number; data: WindEntry[] }
let cached: Weather | undefined
let request: Promise<Weather> | undefined
function lookup() {
  if (cached && Date.now() - cached.generated < 2 * 3600000) return Promise.resolve(cached)
  request ??= fetch('https://stromatlas-hjsarker.vercel.app/api/wind', {
    credentials: 'omit',
    signal: AbortSignal.timeout(14000),
  })
    .then(async (r) => {
      if (!r.ok) throw Error('Weather')
      const s: Weather = await r.json()
      if (
        !Array.isArray(s.data) ||
        !Number.isSafeInteger(s.generated) ||
        s.generated > Date.now() + 60000 ||
        Date.now() - s.generated > 12 * 3600000
      )
        throw Error('Stale')
      cached = s
      return s
    })
    .finally(() => {
      request = undefined
    })
  return request
}
function near(site: Site, x: WindEntry) {
  return site.name === x?.name && Math.hypot((x.lon - site.pt[0]) * 0.6, x.lat - site.pt[1]) < 0.22
}
export function WindAtSea({ site, at, t, de }: { site: Site; at: number; t: Lang; de: boolean }) {
  const [met, set] = useState<Weather | null>()
  useEffect(() => {
    let active = true
    const load = () => {
      if (!document.hidden)
        lookup()
          .then((d) => {
            if (active) set(d)
          })
          .catch(() => {
            if (active) set(null)
          })
    }
    load()
    const timer = setInterval(load, 3600000)
    document.addEventListener('visibilitychange', load)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', load)
    }
  }, [])
  const item = met?.data.find((x) => near(site, x))
  const hour = Math.floor(at / 3600000) * 3600000
  const point =
    item &&
    Array.isArray(item.series) &&
    item.series.find(
      (p) =>
        Array.isArray(p) &&
        p[0] === hour &&
        Number.isFinite(p[1]) &&
        p[1] >= 0 &&
        p[1] < 100 &&
        Number.isFinite(p[2]) &&
        p[2] >= 0 &&
        p[2] <= 360,
    )
  const speed = point ? point[1] : null,
    dir = point ? point[2] : null
  const source =
    dir == null
      ? ''
      : (de
          ? ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW']
          : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'])[Math.round(dir / 45) % 8]
  return (
    <div className="wind-sea">
      <div className="row">
        <span>
          <Wind size={15} /> {t('Wind at 100 m', 'Wind in 100 m Höhe')}
        </span>
        <a href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>
      </div>
      {speed != null && dir != null ? (
        <>
          <div className="wind-speed">
            <strong>
              {mw(speed, de, 1)} <small>m/s</small>
            </strong>
            <div>
              <ArrowDown size={16} style={{ transform: 'rotate(' + dir + 'deg)' }} />{' '}
              {t('from ', 'aus ')}
              {source} · {mw(dir, de)}°
            </div>
          </div>
          <small>
            {t('Hourly model', 'Stundenmodell')} · {stamp(hour, true, de)} {zone(hour)}
          </small>
        </>
      ) : (
        <small>
          {met === undefined
            ? t('Checking conditions…', 'Winddaten werden geladen…')
            : t('No model value for this hour.', 'Kein Modellwert für diese Stunde.')}
        </small>
      )}
    </div>
  )
}
