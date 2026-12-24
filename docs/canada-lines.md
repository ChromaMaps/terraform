# Canadian pipelines and watercourses

Checked 2026-12-24 from a web page, over real sites. Code: `canada-lines.js` and `context-core.js`.

## Used

| Data | Area | Source | Licence |
| --- | --- | --- | --- |
| Pipelines | Alberta | AER Enhanced Pipeline dataset, packed in `data/` | AER terms, see the README. Commercial redistribution needs written permission |
| Pipelines | British Columbia | BC Energy Regulator, live. Includes federal lines it holds, such as Trans Mountain at Kamloops | BCER Open Data Licence |
| Pipelines and flowlines | Saskatchewan | `gis.saskatchewan.ca/egis/rest/services/Economy/Pipelines_and_Flowlines`, live. Refreshed 2026-12-22 | Government of Saskatchewan Standard Unrestricted Use Data Licence 2.0. The licence is stated in the layer's own metadata |
| Oil and gas mainlines | Canada | OpenStreetMap, in the Overture base tiles (November 2026 release) | ODbL 1.0 |
| Water | Alberta, BC | As before | See `data-sources.md` |
| Streams, water, wetlands | Ontario | Ontario Hydro Network and wetlands, `LIO_Open01` layers 26, 25, 15 | Open Government Licence – Ontario |
| Streams, water | Quebec | GRHQ-HR, drawn from lidar at 1:2,000 and still being published, then GRHQ where it is missing | CC BY 4.0 |
| Streams, water | Atlantic | Canadian Hydrospatial Network, first released units. Its streams are labelled "potential flowline": modelled from terrain, not surveyed | Open Government Licence – Canada |

## Rules

- A regulator's own line always wins. In Alberta, BC and Saskatchewan only federally regulated mainlines are taken from OpenStreetMap, and not where the same owner already has a line within 40 m.
- OpenStreetMap water pipes, sewers, plant piping, unnamed scraps, and planned or disused lines are left out. Its lines are volunteer-mapped: approximate, and some are missing. Nothing is drawn by guess.
- Connector lines through lakes and wide rivers are left out.
- If a provincial service does not answer within 7 seconds, OpenStreetMap water is used.

## Turned down

| Source | Why |
| --- | --- |
| Canada Energy Regulator pipeline map | Its page says the pipeline data may not be reproduced or distributed |
| Saskatchewan hydrography service | Belongs to Information Services Corporation, which the province's open licence leaves out |
| CanVec from Fisheries and Oceans, and the National Hydro Network service | Neither answers a web page (no CORS) |

## Gaps

- No provincial pipeline data was found for Manitoba, Ontario, Quebec or the Atlantic provinces. Only mapped mainlines show there.
- Saskatchewan, Manitoba and the territories still use OpenStreetMap water.
- Federal lines missing from OpenStreetMap stay missing. Example: no line was found at Empress, Alberta, or Kingsgate, BC.
