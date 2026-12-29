# Sources and model

## Electricity

**Bundesnetzagentur | SMARD.de** ([portal](https://www.smard.de/home/downloadcenter/download-marktdaten), [reuse terms](https://www.smard.de/home/datennutzung), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Generation and load use Germany. The day-ahead price uses the combined Germany and Luxembourg bidding zone (filter 4169, DE-LU). Prices are already in €/MWh and retain zero and negative values. German forecasts use filters 3791 for offshore wind, 123 for onshore wind, 125 for solar and 411 for demand. The site keeps forecasts separate from reported generation. Regional values use the TenneT and 50Hertz control areas. Data are resampled only by converting energy to interval-average power. The 15-minute observations can include extrapolations and are revised.

**Fraunhofer ISE | Energy-Charts.info** ([API](https://api.energy-charts.info/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The v2 physical flow endpoint supplies GW for neighbouring systems. Positive means a net import to Germany. Negative means an export. Each country is shown as one route regardless of cable count. We require all eleven reported values and a sum agreeing within 12 MW to allow for rounding. The public power endpoint supplies German 15-minute onshore and offshore wind, solar and load values in MW when SMARD has gaps. Grid load definitions can differ between publishers. The offshore comparison excludes intervals filled from Energy-Charts. Agreement checks the two publishing paths. They may share the same underlying sources.

If at least three flows fall from a magnitude of 100 MW or more to exactly zero in one quarter, we flag a possible reporting gap. This heuristic can also flag a genuine simultaneous stop. Consecutive suspect quarters use the last accepted quarter for comparison. Missing intervals reset the comparison. Replay and CSV leave flagged flows blank. New readings and corrections are checked on each refresh.

The frequency endpoint supplies observations from DE-Freiburg. The latest valid measurement has its own timestamp. The range covers the available samples in the preceding 15 minutes. A sample older than 20 minutes is hidden from the header. Frequency is independent of the selected quarter hour.

### Offshore market value

Each replay window covers 96 quarters, irrespective of local clock changes. The average price and negative hours require 96 valid prices. Offshore capture price is the sum of price times offshore energy divided by total offshore energy. For a quarter hour, energy in MWh is the reported mean MW divided by four. The output share at negative prices uses the same energy weights and only includes prices below zero in the numerator. Both weighted measures require positive total energy and all 96 pairs. They describe wholesale prices, excluding subsidies, contracts, operating costs and balancing costs.

### JSON contract

The [public endpoint](https://stromatlas-hjsarker.vercel.app/api/grid) returns version 1, a generation time, an optional frequency object (at, hz, min, max and samples) and rows sorted by UTC epoch milliseconds. Each row has an interval start t. All power values are mean MW. The interface converts to GW for readability.

| Field | Order and meaning |
| --- | --- |
| m | Offshore wind, onshore wind, solar, biomass, hydro, other renewable, lignite, hard coal, natural gas, pumped storage output, other conventional |
| l | German public grid load |
| r | Offshore TenneT, offshore 50Hertz. Hidden if missing or differing from the national sum by at least 0.2 MW |
| b | Austria, Belgium, Czechia, Denmark, France, Luxembourg, Netherlands, Norway, Poland, Sweden, Switzerland |
| borderPending | Optional flag for a suspected simultaneous dropout. The exchange array is null for that quarter. |
| c | Energy-Charts offshore reading for comparison |
| price | DE-LU day-ahead price in €/MWh |
| ec | Names of reported fields supplied by Energy-Charts when missing from SMARD |
| offshore, onshore, solar, demand | SMARD forecasts in MW for the same interval |

One quarter-hour of 1 MWh equals 4 MW average. A null is never changed to zero. The wind-to-demand percentage can exceed 100% and is not the fraction of local consumption attributable to wind.

## Network and maps

**© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**, via [PyPSA-Eur prebuilt network release 0.8](https://doi.org/10.5281/zenodo.23896564), Xiong et al. The adapted network database [grid.json](public/grid.json) is provided under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The database can be downloaded directly. Each record contains nominal voltage, longitude and latitude pairs, and the two signed transfer factors. Map background and rivers are simplified from [Natural Earth](https://www.naturalearthdata.com/), public domain, 1:50m. Country boundaries are approximate. Inter is distributed under its [SIL Open Font License](public/Inter-LICENSE.txt).

[network.py](scripts/network.py) retains AC lines with both ends in Germany at 200 kV or higher, excluding construction. Geometry is rounded to 0.001° and simplified. [model.py](scripts/model.py) collapses stations with the same rounded coordinates. Of 710 nodes, 695 form the largest connected component. Only its 1,019 lines receive transfer factors. This is a reduced model with no contingency, dispatch, losses, switching or thermal analysis.

Two unit injections are solved using the weighted network Laplacian with line weights proportional to nominal voltage squared divided by reactance. The North Sea scenario splits one unit among three representative coastal stations, the Baltic Sea scenario among two. The same amount is withdrawn uniformly at connected nodes. These assumptions illustrate how an injection could spread through the network. They are not actual landfall metering or a reconstruction of German consumption. Kirchhoff balance is checked after solving. Regional totals scale the two patterns. Small signals are suppressed for legibility. The model omits other generation, external flows, HVDC dispatch and actual loading. Border arrows are drawn separately. In Latest, if a layer is missing, its animation uses the latest available report for that layer. The map legend dates each older layer independently. The browser can use saved recovery or packaged data during a feed outage. The selected interval, charts, replay and CSV never substitute earlier values at a later time. Select Map layers to disable the scenario.

## Wind register and plant locations

**Bundesnetzagentur, [Marktstammdatenregister (MaStR)](https://www.marktstammdatenregister.de/MaStR/Datendownload)**. [Datenlizenz Deutschland, Namensnennung 2.0](https://www.govdata.de/dl-de/by-2-0). The [current processed dataset](https://raw.githubusercontent.com/hjsarker/stromatlas/snapshots/fleet.json) and [packaged edition](public/fleet.json) contain the source release date as YYYYMMDD.

[registry.py](scripts/registry.py) reads only wind unit XML files from the bulk export. It selects German units in operation with valid coordinates and a positive gross rating. It groups offshore units by registered project name with known aliases normalised, excluding singletons. Coordinates are rounded to four decimal places. Hub height and rotor diameter are medians of available positive values. Onshore markers represent the mean location and summed gross capacity of eligible units in each district with at least three units. They do not locate individual onshore sites. The public file omits owner details and registration identifiers.

Totals describe this selection. Entries without usable names or coordinates can be missing. Registered groups can correspond to phases of a larger project. Gross ratings may differ from net export limits or published project capacities. Replay uses the latest available register throughout. The five additional inland profiles link to operator references in [sites.ts](src/sites.ts). Rotating turbine symbols are illustrative.

## Offshore weather

**[Open-Meteo](https://open-meteo.com/en/docs)**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The project uses the free service for personal, non-commercial use under its [terms](https://open-meteo.com/en/terms). Each request specifies the centre of a registered offshore group and asks for a sea grid cell. [wind.mjs](api/wind.mjs) checks the returned cell, speed and direction units and UTC hour. It discards distant or malformed results.

The [weather endpoint](https://stromatlas-hjsarker.vercel.app/api/wind) returns the selected cell and hourly triples of epoch milliseconds, speed in m/s at 100 metres and the meteorological direction the wind comes from in degrees. The same hour applies to its four quarters. These are model values. The site makes no inference about individual turbine output, operating status or curtailment.
