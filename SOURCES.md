# Sources and model

## Electricity

**Bundesnetzagentur | SMARD.de** ([portal](https://www.smard.de/home/downloadcenter/download-marktdaten), [reuse terms](https://www.smard.de/home/datennutzung), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The series use Germany as the country, not the combined German and Luxembourg bidding zone. Regional values use the TenneT and 50Hertz control areas. Data are resampled only by converting energy to interval-average power. The 15-minute observations can include extrapolations and are revised.

**Fraunhofer ISE | Energy-Charts.info** ([API](https://api.energy-charts.info/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The v2 physical flow endpoint supplies GW for neighbouring systems. Positive means a net import to Germany. Negative means an export. Each country is shown as one route regardless of cable count. We require all eleven reported values and a sum agreeing within 12 MW to allow for rounding. The API's public power endpoint provides a comparison against wind offshore. Agreement checks the two publishing paths. They may share the same underlying sources.

### JSON contract

The [public endpoint](https://stromatlas-hjsarker.vercel.app/api/grid) returns version 1, a generation time and rows sorted by UTC epoch milliseconds. Each row has an interval start t. All power values are mean MW. The interface converts to GW for readability.

| Field | Order and meaning |
| --- | --- |
| m | Offshore wind, onshore wind, solar, biomass, hydro, other renewable, lignite, hard coal, natural gas, pumped storage output, other conventional |
| l | German public grid load |
| r | Offshore TenneT, offshore 50Hertz. Hidden if missing or differing from the national sum by at least 0.2 MW |
| b | Austria, Belgium, Czechia, Denmark, France, Luxembourg, Netherlands, Norway, Poland, Sweden, Switzerland |
| c | Energy-Charts offshore reading for comparison |

One quarter-hour of 1 MWh equals 4 MW average. A null is never changed to zero. The wind-to-demand percentage can exceed 100% and is not the fraction of local consumption attributable to wind.

## Network and maps

**© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**, via [PyPSA-Eur prebuilt network release 0.8](https://doi.org/10.5281/zenodo.23896564), Xiong et al. The adapted network database [grid.json](public/grid.json) is provided under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The database can be downloaded directly. Each record contains nominal voltage, longitude and latitude pairs, and the two signed transfer factors. Map background and rivers are simplified from [Natural Earth](https://www.naturalearthdata.com/), public domain, 1:50m. Country boundaries are approximate. Inter is distributed under its [SIL Open Font License](public/Inter-LICENSE.txt).

[network.py](scripts/network.py) retains AC lines with both ends in Germany at 200 kV or higher, excluding construction. Geometry is rounded to 0.001° and simplified. [model.py](scripts/model.py) collapses stations with the same rounded coordinates. Of 710 nodes, 695 form the largest connected component. Only its 1,019 lines receive transfer factors. This is a reduced model with no contingency, dispatch, losses, switching or thermal analysis.

Two unit injections are solved using the weighted network Laplacian with line weights proportional to nominal voltage squared divided by reactance. The North Sea scenario splits one unit among three representative coastal stations, the Baltic Sea scenario among two. The same amount is withdrawn uniformly at connected nodes. These assumptions illustrate how an injection could spread through the network. They are not actual landfall metering or a reconstruction of German consumption. Kirchhoff balance is checked after solving. Regional totals scale the two patterns. Small signals are suppressed for legibility. The model omits other generation, external flows, HVDC dispatch and actual loading. Border arrows are drawn separately. Select Map layers to disable the scenario.

## Selected sites

Reference edition, December 2026. Locations are approximate. The offshore selection uses the [German offshore wind farm list](https://de.wikipedia.org/wiki/Liste_der_deutschen_Offshore-Windparks) by Wikipedia contributors, converted to decimal degrees and condensed to names, ratings and counts. The adapted offshore reference table is available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Operator references include [Skyborn, Nordergründe](https://www.skybornrenewables.com/articles/newsroom/skyborn-incommodities-nordergruende-ppa) and [EnBW, He Dreiht](https://www.enbw.com/unternehmen/themen/windkraft/offshore-windpark-he-dreiht/). Each profile in [sites.ts](src/sites.ts) carries its reference, including RWE, Vattenfall, Uniper and EnBW for selected inland sites. Capacity describes a plant or named unit, not its current output. The turbine rotation is illustrative.
