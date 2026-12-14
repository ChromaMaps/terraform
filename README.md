# Terraform

3D terrain models for geohazard work in Canada, built in the browser from open NRCan lidar.

Frame a site anywhere in Canada (up to about 5 km across), and Terraform builds a 3D terrain model from the best open elevation data available: 1–2 m lidar (HRDEM Mosaic) where it exists, 30 m (MRDEM-30) everywhere else. Slope, hillshade and curvature come ready for screening scarps, gullies and steep ground.

Part of the [ChromaMaps tools](https://chromamaps.github.io/tools/). Inspired by [LANDFORM](https://landform.ildar.space/).

**Status:** Phase 2B done (faster builds, buildings, trees, roads, water, survey year, before/after). Next: Phase 3, slope, hillshade and curvature. See [ROADMAP.md](ROADMAP.md).

## Try it

- Dev build: https://chromamaps.github.io/terraform/dev.html
- Phase 0 data test: https://chromamaps.github.io/terraform/tests/data-test.html

## How it works

- Static site on GitHub Pages: no server, no install, no account
- Reads only the needed part of each Cloud Optimized GeoTIFF (COG) over HTTP range requests
- three.js for 3D, MapLibre GL for the map, geotiff.js and proj4js for the data
- `terrain-core.js` is the shared terrain engine that [Slope Walk](https://github.com/ChromaMaps/slopewalk) can reuse

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Stable app (placeholder until Phase 1) |
| `dev.html` | Working build: page, map, framing, build wiring |
| `viewer3d.js` | 3D viewer (three.js) |
| `styles.css` | Styles |
| `app-shared.js` | Shared helpers and the build-worker client |
| `site-store.js` | Saved sites on the device (IndexedDB): recent builds and Save for field |
| `terrain-core.js` | Shared terrain engine |
| `build-worker.js` | Web Worker that runs `terrain-core.js` off the main thread |
| `cog-lite.js` | Small reader for NRCan Cloud Optimized GeoTIFFs |
| `context-core.js` | Buildings, roads and water for a built model |
| `tests/` | Data and performance tests |
| `data/` | Small hosted overlays |
| `docs/data-sources.md` | Data sources, endpoints, licences and credit text |
| `ROADMAP.md` | Phases and checklists |
| `CHANGELOG.md` | One entry per version |

## Data credits

Buildings © Overture Maps Foundation. Map © OpenMapTiles © OpenStreetMap contributors. Alberta hydrography: Open Government Licence – Alberta. Contains information licensed under the Open Government Licence – Canada (Natural Resources Canada, CanElevation Series). MRDEM-30 was produced in part using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA. Full list in [docs/data-sources.md](docs/data-sources.md).
