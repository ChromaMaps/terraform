# Terraform roadmap

Each phase ends with something usable and a version tag. Phases 0–3 make the first useful tool: frame a site, get a 3D model, read its slopes. Tick boxes as tasks finish so anyone (Claude, Neon, a colleague) can pick up from the repo alone.

## Phase 0 — Data test and repo (v0.0) — done 2026-12-14

Prove the browser can pull NRCan lidar directly before building anything else.

- [x] Create `ChromaMaps/terraform`, README, roadmap, changelog, data sources
- [x] Test page `tests/data-test.html`: STAC search, read a COG window, draw elevation and hillshade
- [x] Turn on GitHub Pages (main branch, root)
- [x] Confirm browser access (CORS) to STAC, HRDEM 1 m and MRDEM-30 from a web page
- [x] Run the full test page at Fort McMurray with HRDEM 1 m and 2 m
- [x] Run the test with MRDEM 30 m (Fort McMurray, 5 km)
- [x] Record results in `tests/RESULTS.md`: CORS ok, EPSG:3979 and read times

**Done when** a heightmap from NRCan lidar shows in the browser on GitHub Pages.

## Phase 1 — Frame your site (v0.1) — done 2026-12-14

- [x] Full-screen 2D map (MapLibre) with imagery and a dark base map (Esri)
- [x] Place search limited to Canada; paste lat/long or UTM
- [x] Draw a rectangle or circle, set size 0.5–5 km, drag to move
- [x] Coverage badge: Lidar 1 m, Lidar 2 m or 30 m only (from tile thumbnails, ~1–3 s)
- [x] Build button with a step-by-step progress panel
- [x] ChromaMaps glass style: top menu bar, collapsible panels (phone panel folds)

**Done when** you can frame a site anywhere in Canada and see what elevation data it has.

Extras done early: site kept in the URL (shareable link), Build reads a north-up UTM height grid and shows a hillshade preview on the map (`terrain-core.js` `buildGrid`), so Phase 2 starts from a working grid.

## Phase 2 — Build the 3D terrain (v0.2) — done 2026-12-14

- [x] `terrain-core.js`: find tiles, read windows, reproject to UTM, mosaic, fill gaps from MRDEM (done in Phase 1)
- [x] Do the heavy work in a Web Worker (`build-worker.js`: coverage, grid, hillshade, mesh)
- [x] three.js model with a solid base block (rectangle or circle); perspective, axonometric and plan views
- [x] Vertical exaggeration slider (1–5×), grid with distance labels, north arrow
- [x] Looks: plain model, Esri imagery drape, hillshade

**Done when** a 3 km Athabasca site builds in under 30 seconds and is smooth to orbit. Result: 10.5–18.9 s cold, 2 M triangles, orbit at about 145 fps on a desktop GPU.

## Phase 3 — Slope, hillshade and curvature (v0.3)

First geohazard release. Top priority.

- [ ] Hillshade with adjustable sun; multi-direction hillshade for scarps
- [ ] Slope in degrees with editable classes (e.g. 0–10, 10–20, 20–30, 30–45, >45)
- [ ] Aspect, profile curvature, plan curvature, roughness
- [ ] Contours at a chosen interval
- [ ] Legend, opacity, click to read elevation, slope and curvature
- [ ] Every layer on the 3D model and in 2D plan view

**Done when** scarps, gullies and steep slopes on a real site are faster to pick out than in Global Mapper.

## Phase 4 — Sections and measuring (v0.4)

- [ ] Draw a section line; profile chart with slope angles
- [ ] Several sections per site, labelled A–A′, B–B′
- [ ] Measure distance, height difference and area
- [ ] Export a section as PNG or CSV

## Phase 5 — Context overlays (v0.5)

- [ ] AER pipelines (reuse GeoDesk layer)
- [ ] AGS landslide susceptibility v2 and Canadian Landslide Database points
- [ ] OpenStreetMap roads, rivers and lakes
- [ ] Import KML, KMZ, CSV or GeoJSON (sites, instruments, pins)

## Phase 6 — Exports for reports (v0.6)

- [ ] Report figure PNG: scale bar, north arrow, legend, title block, data credits
- [ ] GeoTIFF of the DEM and each analysis layer
- [ ] KMZ; OBJ, GLB or STL
- [ ] Save and reopen a site as a project file

## Phase 7 — Change detection (v0.7)

- [ ] Compare two surveys: two HRDEM projects or two GeoTIFFs
- [ ] Elevation difference map with threshold; gain and loss volumes

## Phase 8 — Drainage and water (v0.8)

- [ ] Flow direction, flow accumulation, drainage lines, closed depressions
- [ ] Rain runoff animation (reuse Slope Walk water work)

## Phase 9 — Hand-off and polish (v1.0)

- [ ] Open in Slope Walk: send the built site to a walk or drive
- [ ] Link sites to Chroma inspections
- [ ] Add to the ChromaMaps tools page; offline caching; mobile layout check

## Out of scope for now

3D buildings, wind, sun studies, laser-cut sheets, Rhino export, accounts or payments, areas outside Canada.
