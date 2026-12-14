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

## To do

- Run `tests/data-test.html` end to end (elevation and hillshade drawn) once GitHub Pages is on
- Record read times for 1, 3 and 5 km boxes
