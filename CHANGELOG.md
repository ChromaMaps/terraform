# Changelog

## v0.0.1 — 2026-12-14

- Repo created: README, ROADMAP, data sources
- Phase 0 data test page (`tests/data-test.html`): finds HRDEM tiles through the NRCan STAC API, reads a window of each COG, draws elevation and hillshade, and logs projection, timings and gaps
- Placeholder `index.html`

## v0.0.2 — 2026-12-14

- Confirmed browser access to NRCan STAC, HRDEM 1 m and MRDEM-30 (CORS open, EPSG:3979); see `tests/RESULTS.md`
- Fixed the MRDEM-30 address (the `datacube-prod-data-public` link returns 403)
