# StromAtlas

[Open Germany’s electricity map](https://hillol.de/stromatlas/) · [Offshore wind](https://hillol.de/stromatlas/?view=offshore) · [Data and attribution](SOURCES.md)

![StromAtlas, Germany’s electricity grid in motion](public/share.jpg)

How much wind power was Germany producing when it exported electricity to Poland? Choose a quarter hour, compare wind and grid demand, and open the Polish border to see the exchange for that same interval. The map shows simultaneous conditions. It cannot identify which generator supplied an export.

I built this as an independent project with public data. It uses no employer systems, credentials or operating records.

## What the map shows

* A 24-hour replay with 96 consecutive UTC intervals. The interface displays Berlin civil time, including the CET or CEST offset.
* Eleven generation categories, grid load, reported offshore generation in two control areas, and physical exchange with eleven neighbouring systems. The source panel shows the difference between overlapping offshore readings from two publishers.
* A network of 1,035 German AC lines with a switchable linear model. The mint particles illustrate an offshore injection scenario. The arrows at the border use reported country totals. No line-level telemetry is implied.
* A curated selection of 30 offshore wind farms and five other sites. Capacities and locations are reference facts. Open a site, then use Share to copy its link.
* German and English controls, keyboard-operable playback, reduced motion and a mobile map with expandable details.

## Data path

The Node function in [api/grid.mjs](api/grid.mjs) fetches public quarter-hourly observations with bounded retries, aligns the series in UTC, and validates units, gaps, regional totals and border signs. A short CDN cache shares responses across visitors. The browser refreshes every five minutes while visible, on reconnect and on returning to the tab. A late response cannot move the user back to an older interval. Replay freezes the chosen window until the user returns to Latest.

Wind and demand anchor the timeline. The newest aligned interval with a complete border feed is preferred if it is within three hours of national readings. Otherwise the national view advances without arrows. For missing generation categories the total stays hidden. Generation and load use different reporting boundaries, so they need not balance exactly against exchange.

If the endpoint is unavailable, the browser checks a second snapshot fetched independently by GitHub Actions, retains its last validated local copy and has a packaged historical fallback. The map labels older readings and shows their interval. The recovery job only publishes validated data on the separate snapshots branch. Its schedule is independent of normal in-app updates.

## Reproduce

Use Node.js 24 and npm. No API key is required.

```sh
npm install
npm test
npm run build
python3 -m http.server 8765 --directory dist --bind 127.0.0.1
```

Open [the local build](http://127.0.0.1:8765/). The static client uses the public StromAtlas API. To host a separate instance, change the API and recovery addresses in [src/data.ts](src/data.ts), the canonical URL in [public/index.html](public/index.html), and the repository links. The function can be deployed alongside the frontend using the provided Vercel configuration.

* `npm run snapshot` refreshes the packaged fallback, subject to coverage and age checks.
* `npm run share` renders the sharing graphic from map data.
* `python3 scripts/network.py` downloads the versioned PyPSA-Eur data. Then `python3 scripts/model.py` with NumPy installed computes and validates the transfer factors. This step is separate from the operational feed. See [the methodology](SOURCES.md).
* Browser checks exercise desktop and mobile layouts, navigation, replay, search and an unavailable data service. See [the test workflow](.github/workflows/check.yml).

## Project boundaries

The service is a public visualization for exploration. Data can be delayed or revised. The network, assumptions and selected site profiles are versioned, so changes to the grid, plant commissioning or upstream formats may require a new release. No access to operational control systems is involved.

Built by [Hillol Sarker Jogesh](https://hillol.de/).
