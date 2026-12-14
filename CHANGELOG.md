# Changelog

## v0.0.1 — 2026-12-14

- Repo created: README, ROADMAP, data sources
- Phase 0 data test page (`tests/data-test.html`): finds HRDEM tiles through the NRCan STAC API, reads a window of each COG, draws elevation and hillshade, and logs projection, timings and gaps
- Placeholder `index.html`

## v0.0.2 — 2026-12-14

- Confirmed browser access to NRCan STAC, HRDEM 1 m and MRDEM-30 (CORS open, EPSG:3979); see `tests/RESULTS.md`
- Fixed the MRDEM-30 address (the `datacube-prod-data-public` link returns 403)

## v0.0.3 — 2026-12-14

- GitHub Pages on: https://chromamaps.github.io/terraform/
- Phase 0 complete: data test passes at Fort McMurray with HRDEM 1 m, 2 m and MRDEM-30; read times in `tests/RESULTS.md`

## v0.1.0 — 2026-12-14

Phase 1: frame your site. Try it at https://chromamaps.github.io/terraform/dev.html

- Full-screen map with Esri imagery or dark base map; Slope Walk glass top bar and panels
- Search places in Canada (Nominatim), or paste lat/long or UTM (e.g. `12U 476000 6285000`); positive longitudes are read as west
- Rectangle or circle frame, 0.5–5 km: drag to move, white handle to resize, double-click to jump; size shown on the map
- Centre, area and UTM readouts; site kept in the URL hash, so a link reopens the same frame
- Lidar badge from tile thumbnails: 1 m, 2 m, partial or 30 m only, in about 1–3 s even on a cold tile
- Build: finds tiles, reads lidar onto a north-up UTM grid, fills gaps from MRDEM-30, shows a hillshade preview in the panel and on the map
- New shared module `terrain-core.js` (`makeFrame`, `checkCoverage`, `buildGrid`, `hillshade`, `gridCorners`)
- Speed: opens only the overview level it needs; checking coverage warms the file so Build runs in ~3 s (Regina, 2.5 × 2 km)
- Phone layout: frame panel folds to title, lidar badge and Build
