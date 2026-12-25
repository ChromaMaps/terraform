# Canadian buildings drawn from lidar

Code: `canada-buildings.js` and `context-core.js`. Checked 2026-12-24.

## Source

NRCan "Automatically Extracted Buildings", the version without duplicates: 12.7 million outlines drawn from the national lidar. Open Government Licence – Canada. One GeoParquet file of 2.5 GB:
`https://download-telecharger.services.geo.ca/pub/nrcan_rncan/extraction/auto_building/auto_building_opti_2/auto_building_opti_2.parquet`

That server answers byte ranges and web pages (CORS). `ftp.maps.canada.ca`, which holds the same files, does not. Nothing is hosted by us.

## How it is read

- `data/nrcan-buildings-index.json` (97 KB) lists the 1,272 blocks of the file: the ground each covers and where its columns start. It saves reading the file's own 4 MB table of contents on every visit.
- For the blocks that touch the frame, only the south-west corners are read first (about 0.1 MB a block). The outlines are read only from blocks with a building in the frame (about 1.1 MB a block, at most 10 blocks). Usually 1.5 to 5 MB in all.
- The first buildings show without waiting for it. After 9 seconds the model is finished without it, and is not saved, so the next visit tries again.

## Rules

- The outlines only fill gaps. Overture, OpenStreetMap and city buildings win, because they carry names, uses and roof shapes.
- Outlines under 40 m², narrower than 5 m, or four times longer than wide are left out. Checked against aerial photos at eight areas in Quebec, Ontario, BC and Nova Scotia, these were mostly trailers, parked vehicles and garden sheds.
- An outline with more than 20% of its area under buildings already placed is left out.
- Where the lidar surface shows less than 2 m of height, the outline is left out: the building is gone, or never was one.
- Small round outlines are not drawn as tanks.

## Limits

- NRCan has no outlines yet at many places. Of the sites checked: none at Fox Creek, Athabasca, Peace River and Fort McKay AB, Kerrobert SK, Gretna MB and Kapuskasing ON.
- The buildings are as old as the lidar they came from. The extraction is automatic, so a few trailers or stockpiles can still pass as buildings.

## When NRCan publishes a new edition

Every block moves. The tool asks for the file size once a visit, compares it with the index and leaves the outlines out when they differ. Run `node tools/nrcan-buildings-index.mjs` from a machine that can reach the server, then raise the version.
