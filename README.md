# StromAtlas

[Open Germany’s electricity map](https://hillol.de/stromatlas/) · [Offshore wind](https://hillol.de/stromatlas/?view=offshore) · [Wind and prices](https://hillol.de/stromatlas/?view=market) · [Data and attribution](SOURCES.md)

![StromAtlas, Germany’s electricity grid in motion](public/share.jpg)

How much wind power was Germany producing when it exported electricity to Poland? Choose a quarter hour, compare wind and grid demand, and open the Polish border to see the exchange for that same interval. Replay shows simultaneous conditions. In Latest, delayed map layers show their own timestamps. It cannot identify which generator supplied an export.

I built this as an independent project with public data. It uses no employer systems, credentials or operating records.

## What the map shows

* Seven consecutive 24-hour windows, each with 96 quarter hours. The timeline displays Berlin time and the CET or CEST offset. The market and data panels export the selected window as a CSV with UTC timestamps.
* Eleven generation categories, grid load, reported offshore generation in two control areas, and physical exchange with eleven neighbouring systems. The source panel shows the difference between overlapping offshore readings from two publishers.
* A network of 1,035 German AC lines with a switchable linear model. The mint particles illustrate an offshore injection scenario. The arrows at the border use reported country totals. No line-level telemetry is implied.
* The market view compares the Germany and Luxembourg day-ahead price with reported German offshore wind and its forecast. The capture price weights each price by energy produced in the same interval. Negative prices and the energy generated during those periods have separate indicators.
* Registered offshore turbine locations and onshore wind capacity grouped by district. The 27 December 2026 edition covers 1,831 offshore units in 36 groups and 29,586 onshore units in 296 districts. Five selected conventional and renewable plants have separate profiles. Search for [Nordergründe](https://hillol.de/stromatlas/?view=offshore&plant=Nordergr%C3%BCnde) or share a link to a specific site.
* Offshore site profiles show hourly modelled wind speed and direction at 100 metres. The grid frequency reading has its own timestamp and is hidden during replay. Public sources do not provide individual turbine production here.
* German and English controls, keyboard-operable playback, reduced motion and a mobile map with expandable details.

## Data path

The Node function in [api/grid.mjs](api/grid.mjs) fetches public quarter-hourly observations with bounded retries, aligns the series in UTC, and validates units, gaps, regional totals and border signs. A short CDN cache shares responses across visitors. The browser refreshes every five minutes while visible, on reconnect and on returning to the tab. A late response cannot move the user back to an older interval. Replay freezes the chosen window until the user returns to Latest.

The overview prefers reported wind for up to an hour behind the newest available quarter. For each wind component, solar and demand, SMARD has priority, followed by Fraunhofer Energy-Charts reports for the same interval. If neither source has a value, a labelled SMARD forecast can fill the display. Dashed amber lines indicate forecasts. The next refresh replaces forecasts when reports arrive. If regional wind or exchange readings are missing, the map animates each layer from its last available report, with the original date and time in the legend. Saved reports are used only for the missing layers. The border view opens at the latest usable exchange. If three or more borders drop from at least 100 MW in either direction to zero together, it flags a possible reporting delay and shows the previous readings at their original time. Replay preserves its selected interval across views.

Only reports count towards backup coverage, generation totals, ratios and offshore market values. The CSV keeps forecast columns separate and identifies reported values supplied by Energy-Charts. The source panel shows the publisher for each selected value.

If the endpoint is unavailable, the browser checks a second snapshot fetched independently by GitHub Actions, retains its last validated local copy and has a packaged historical fallback. The map labels older readings and shows their interval. [GitHub Actions](.github/workflows/snapshot.yml) checks the recovery data twice daily. Each SMARD series uses its own weekly index. The job retries once after 60 seconds with a fresh process. Publication requires an aligned interval within eight hours, at least 80 readable quarters out of 96 and no regression from the saved interval. If reporting is still delayed after the retry, the job keeps the previous validated backup and records both timestamps in the run summary. A backup older than 36 hours triggers a prolonged delay warning. Neither warning publishes stale data. Required download failures, invalid or incomplete data, a regression or a delay without a usable backup still fail the job after retry. Fresh reports resume publication automatically on the next successful run.

The [wind register workflow](.github/workflows/registry.yml) updates weekly. Both publish to the separate [snapshots branch](https://github.com/hjsarker/stromatlas/tree/snapshots) after validating coverage. Neither requires a frontend release.

The [weather endpoint](api/wind.mjs) groups nearby model requests into batches of up to nine sites and caches the result for two hours. The browser only requests it on an offshore site profile. A weather outage leaves electricity readings available.

## Reproduce

Use Node.js 24 and npm. No API key is required.

```sh
npm install
npm test
npm run build
python3 -m http.server 8765 --directory dist --bind 127.0.0.1
```

Open [the local build](http://127.0.0.1:8765/). The static client uses the public StromAtlas API. To host a separate instance, update the service and snapshot addresses in [data.ts](src/data.ts), [sites.ts](src/sites.ts), [Weather.tsx](src/Weather.tsx) and [wind.mjs](api/wind.mjs), the canonical URL in [index.html](public/index.html) and the repository links. Review the [upstream licences and usage limits](SOURCES.md) first. The function can be deployed alongside the frontend using the provided Vercel configuration.

* `npm run snapshot` refreshes the packaged fallback, subject to coverage and age checks.
* `python3 scripts/registry.py` builds the packaged wind register from public MaStR wind records using the Python standard library. The scheduled job writes its own copy on the snapshots branch.
* `npm run share` renders the sharing graphic from map data.
* `python3 scripts/network.py` downloads the versioned PyPSA-Eur data. Then `python3 scripts/model.py` with NumPy installed computes and validates the transfer factors. This step is separate from the operational feed. See [the methodology](SOURCES.md).
* Browser checks exercise seven desktop, tablet and phone sizes, replay controls, CSV export, turbine positions, search, language switching and service outages. See [the test workflow](.github/workflows/check.yml).

## Project boundaries

The service is a public visualization for exploration. Data can be delayed or revised. Wind registration and grid readings update independently. Changes to the transmission model, selected inland profiles or upstream formats may require a new release. No access to operational control systems is involved.

Built by [Hillol Sarker Jogesh](https://hillol.de/).
