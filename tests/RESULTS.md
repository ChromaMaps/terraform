# Phase 0 results

## 2026-12-14 — browser access check

Run from a plain web page in a desktop browser (not a server), site near Fort McMurray, AB (bbox -111.40, 56.71, -111.36, 56.74).

| Check | Result |
| --- | --- |
| STAC search `hrdem-mosaic-1m` | HTTP 200 in ~0.3 s, 1 item (`4_4-mosaic-1m`) |
| HRDEM 1 m DTM COG range read | HTTP 206 (partial content) in ~0.3 s: browser reads work, CORS is open |
| HRDEM projection | EPSG:3979 (Canada Atlas Lambert) |
| MRDEM-30 via `datacube-prod-data-public` URL | HTTP 403: do not use this URL |
| MRDEM-30 via STAC (`canelevation-dem/mrdem-30/mrdem-30-dtm.tif`) | HTTP 206, EPSG:3979 |

HRDEM items also carry ready-made `hillshade-dtm`, `dsm`, `coverage` (GeoPackage), `extent` (GeoJSON) and `thumbnail` assets. The extent GeoJSON can drive the Phase 1 coverage badge.

**Conclusion:** no proxy needed. Terraform can read NRCan lidar straight from the browser.

## 2026-12-14 — full test page on GitHub Pages

`https://chromamaps.github.io/terraform/tests/data-test.html`, centre 56.7267, -111.3810 (Fort McMurray), 512 × 512 grid, desktop browser.

| Source | Box | Read time | Gaps | Relief |
| --- | --- | --- | --- | --- |
| HRDEM 1 m | 2 km | 8.5 s (+3.4 s opening the file) | none | 240.3–321.8 m |
| HRDEM 2 m | 2 km | 6.3 s | none | 240.3–321.8 m |
| HRDEM 1 m | 5 km | 9.6 s | none | 240.2–358.3 m |
| MRDEM 30 m | 5 km | 12.3 s | none | 240.2–358.2 m |

Elevation and hillshade drew correctly; gullies on the valley wall are clear in the 1 m hillshade.

**Notes for Phase 2**

- The 1 m mosaic tile is 500 000 × 500 000 px with 11 overview levels, so geotiff.js picks a coarser level for big boxes automatically.
- Most time goes to opening the file and fetching tile headers. Cache the opened file per session and read tiles in parallel workers.
- MRDEM-30 is one national file and slowest to open. Load it only when lidar has gaps, or in the background.
- The test box is square in EPSG:3979, so it sits about 13° off true north at Fort McMurray. Phase 2 must reproject onto a UTM grid so the model is north-up.

## 2026-12-14 — Phase 1 timings (dev.html, desktop, Edmonton)

| Case | Result |
| --- | --- |
| Coverage, no lidar (53.5, -73.0), cold | 30 m only in 0.6 s |
| Coverage, lidar city (Regina), cold tile | Lidar 1 m in 1.0 s |
| Coverage by reading COGs (old method), cold tile | 27–39 s: replaced by thumbnails |
| Build, Fort McMurray 2 × 2 km, cold | 8.2 s, 1000 × 1000 at 2 m, HRDEM 1 m |
| Build, Regina 2.5 × 2 km, warmed by coverage check | 2.6 s, 1000 × 800 at 2.5 m |

Opening a 500 km COG cold makes about 15 requests in a row at about 0.35 s each. Tile thumbnails (600 px, transparent where no lidar) answer coverage in one request.

## 2026-12-14 — Phase 2 timings (dev.html v0.2, desktop)

| Case | Result |
| --- | --- |
| Fort McMurray valley wall, 3 × 3 km, HRDEM 1 m, cold | 10.5–18.9 s to the 3D model; 1000 × 1000 at 3 m; 2.00 M triangles |
| Fort McMurray, 2.5 km circle, warm | 5.3 s; 1.57 M triangles |
| Imagery drape, 3 km site | 25 tiles in about 0.5 s |
| Orbit, 1.57 M triangles with shadows | median 6.9 ms a frame (about 145 fps), 95th percentile 7.3 ms |

## 2026-12-14 — Why builds were slow, and the fix

| Step, cold 1 m tile | geotiff.js 2.1.3 | geotiff.js 3.0.5 | cog-lite |
| --- | --- | --- | --- |
| Open file (first image) | 22.3 s | 0.17 s | 0.28 s (one 64 KB request) |
| Count levels | 11.3 s | 1.6 s | included in open |
| Read 1800 × 1800 at 2 m | — | 9.7 s (19.7 s split in parallel) | 3.6 s |
| Full build, 3 × 3 km, 2 M triangles | 40–56 s | — | 6.4 s |

Bandwidth to the NRCan bucket was 40–70 Mbps, so the time went to request round trips, not data. cog-lite and geotiff.js 3.0.5 return identical values (377,000 cells compared).

## 2026-12-14 — v0.3.3 timings (desktop, Edmonton, about 80 Mbps)

| Site | 3D on screen | Full detail | Comparison ready | Trees |
| --- | --- | --- | --- | --- |
| Peace River 1.05 × 0.95 km, 1.25 m, cold | 1.3 s | 1.6 s | 4.1 s | 4.8 s |
| Same site after reload (tile cache) | 0.8 s | 1.1 s | 1.8 s | 2.7 s |
| Edmonton 3 × 3 km at 3 m (before cells snapped to levels), cold | 3.9 s | 12.8 s | 18.3 s | 21.9 s |
| Medicine Hat 3 × 3 km at 4 m (Standard), cold | 3.3 s | 3.5 s | 10.7 s | 13.1 s |

Downloads: tiles barely compress (LZW float32, about 84 % of raw), so time follows megabytes. Splitting into more parallel requests did not raise throughput (1 × 16 MB: 78 Mbps; 4 × 4 MB: 83; 8 × 2 MB: 55; 16 × 1 MB: 43). Decoding is about 11 ms a tile.

## v0.5.4 speed audit (2026-12-14, workspace node 22, no network to NRCan)

| Step | Before | After |
|---|---|---|
| Project 1024² cells to EPSG:3979 | 457 ms | 21 ms |
| Project 2048² cells | 1,806 ms | 84 ms |
| Max position error (5 km frame) | — | 0.058 mm |
| hillshade 1024² | 135 ms | unchanged |
| meshArrays 1024² | 136 ms | unchanged |
| findPonds 1024² | 15 ms | unchanged |

cog-lite decode check against tifffile output (1100 × 1300 float32, 256 px tiles, nodata block): 0 mismatches for LZW, LZW + pred 3, Deflate + pred 3, raw LE, raw BE.
Live timings still to measure in a browser at Cheecham and Peace River.

## v0.7.5 — Realistic view

Headless Chromium with software WebGL, 960×650 and 1060×710. During development we exercised the Model and Realistic looks, split comparison, shadow quality and a return to Model. Element-by-element checks of the elevation grid included NaN gaps. Renderings are illustrative and were reviewed visually. Desktop GPU frame rate and survey-grade landmark accuracy were not measured.

| Scene | Check |
| --- | --- |
| Calgary, 740 m | 174 mapped buildings, Calgary Tower profile, The Bow and Brookfield Place IDs |
| Calgary Central Library, 500 m | Mapped geometry and close-range fittings |
| Edmonton, 500 m | Muttart pyramid group. 9 additional city outlines and 2 matched heights |
| Edmonton river valley, 800 m | Legislature dome, North Saskatchewan River and bridges |
| Rogers Place, 500 m | Arena outline and exterior material |
| Rural Alberta, 750 m | Forest, road markings, 13 pipelines and two power lines |
| Lake Louise area, 750 m | Elevation and imagery where no building heights were derived from lidar |
| Toronto, 500 m | CN Tower automatically framed with its antenna visible |

For a repeat run, serve the repository with HTTP byte ranges and use a Python environment with Playwright and Chromium. Run `python tests/realistic-browser.py http://localhost:3000/dev.html`. Set `TERRAFORM_SCREENSHOTS` to a local directory to capture both styles. Test upstream data may change. Run `node --test tests/*.mjs` for the offline tests.

## Alberta v1.0 pilot

Chromium with software WebGL, new page per scene. A 640 m ICE District build loaded 45 city models, six overlapping survey tiles, 19 parcel matches and 158 mapped trees after exclusions. A 750 m Calgary frame loaded 176 city models. The Walterdale frame matched the road deck and created two arch material batches. Model → Realistic → Model retained every terrain value in all three scenes. Live API counts can vary.

Run `node tools/benchmark.mjs` for the isolated municipal mesh and survey data path. Seven local Node runs per frame with a 1 m grid yielded median loading and processing times of 71 ms for ICE District (2,018,235 bytes), 59 ms for downtown Calgary (2,066,983 bytes) and zero municipal tile requests in Osaka. This excludes network time, live inventory lookups, the federal terrain build and GPU work. Full cold builds took tens of seconds with software rendering. These measurements do not predict phone performance.
