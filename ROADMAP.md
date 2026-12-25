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

## Phase 2B — Better model (v0.3) — done 2026-12-14

Added after reviewing LANDFORM, before Phase 3.

- [x] Fix slow builds: `cog-lite.js` reads only the tiles a site needs; quick preview, background extras, tile cache, cells snapped to file levels (3 km cold: ~56 s to 3.5 s)
- [x] Map: Esri imagery plus OpenStreetMap vector map (OpenFreeMap), on MapLibre
- [x] Lidar survey name and date for each site (NRCan `hrdem-lidar` projects), older surveys listed
- [x] Before / after: slider cutting between the 30 m national model (MRDEM-30) and lidar
- [x] Buildings: Overture Maps footprints (OSM, Microsoft, Google, Esri), heights from lidar surface minus ground
- [x] Roads (OpenStreetMap) and water painted on the terrain; Alberta base hydrography (lakes, rivers, streams, wetlands) in Alberta
- [x] Trees detected from imagery (LANDFORM-style), heights from lidar where it has a surface model
- [x] Layers menu: buildings, trees, roads, water
- [x] Detail choice: Standard or High
- [ ] Phone check of the 3D view and layers

## Phase 2C — Right-of-way ready model (v0.4)

Planned 2026-12-14 after review: trees covered grass, berms and cleared RoWs; some buildings stood as thin walls.

- [x] Trees from lidar canopy (surface ≥ 2.5 m above ground), crowns at height peaks, conifer or leafy from imagery; stricter imagery-only fallback where there is no lidar surface
- [x] Trees kept off roads, water, buildings and rights-of-way
- [x] Seismic lines and trails: Government of Alberta cutlines layer (live), drawn as 6 m cleared corridors
- [x] Pipelines: load GeoDesk `pipelines.pmtiles` from your computer (Layers menu), drawn as 20 m corridors with the pipe centre line
- [x] Buildings: slivers and broken footprints dropped (under 18 m², or thinner than about 2.5 m)
- [x] Tanks: round footprints as cylinders with a shallow cone roof
- [x] Roofs: gable roofs where the lidar shows a ridge on a near-rectangular footprint, else flat at the 75th percentile height
- [x] Structures the footprints miss, found in lidar: raised over 3 m, roof-flat (plane fit), at least 40 m², compact
- [ ] Linear clearings detected from the lidar canopy as their own layer (RoW candidates)
- [ ] Berms, cobble swales and bank armouring: detection from lidar plus rock and cobble textures in 3D (waiting on example screenshots)
- [ ] Check tanks and roofs against a known terminal with lidar

## Phase 2 refinement track (v0.6 – v0.8)

Replanned 2026-12-14: refine the 3D model further before slope analysis.

### 2D — Look and readability
- [ ] Render styles: Arctic (white, soft shadows, ambient occlusion, contours), Analytic (height tint, slope shading, water), Illustrative (imagery, soft shading), Signal (dark, glowing chosen layers)
- [ ] Ambient occlusion and sky light
- [ ] Labelled index contours (contours in the terrain shader with a chosen interval: done in v5.16.0)
- [x] Exploded contours: terrain as stacked contour sheets with an Explode slider and interval choice (v5.2.0)
- [x] Layer stack: imagery, hillshade, slope, curvature and infrastructure as floating sheets with the Explode slider (v5.2.1)
- [ ] Full-resolution normal map for sharper relief

### 2E — Pipelines in 3D
- [ ] Pipe as a tube at depth of cover (default 1.2 m); x-ray / see-through ground; pipe shown where it crosses the base walls
- [ ] RoW corridor shading and centreline
- [ ] KP ticks and labels every 100 m
- [ ] Crossings with roads, streams and other pipelines
- [ ] Colour by substance; click for licence, line number, diameter, substance (GeoDesk file)
- [ ] Profile along the pipeline (ground, pipe, crossings)

### 2F — Elevation quality
- [ ] Survey picker: build from any lidar survey covering the site; compare two real surveys
- [ ] Show which survey covers which part of the frame
- [ ] Clean-ups that do not invent ground (gaps, water levels, light smoothing at coarse grids)
- [ ] 30 m-only sites: optional imagery-guided refinement, labelled estimated

## Phase 3 — Slope, hillshade and curvature (v0.9)

First geohazard release. Top priority.

- [ ] Hillshade with adjustable sun; multi-direction hillshade for scarps
- [ ] Slope in degrees with editable classes (e.g. 0–10, 10–20, 20–30, 30–45, >45)
- [ ] Aspect, profile curvature, plan curvature, roughness
- [x] Contours at a chosen interval (v5.16.0)
- [ ] Legend, opacity, click to read elevation, slope and curvature
- [ ] Every layer on the 3D model and in 2D plan view

**Done when** scarps, gullies and steep slopes on a real site are faster to pick out than in Global Mapper.

## Phase 4 — Sections and measuring (v0.6)

- [ ] Draw a section line; profile chart with slope angles
- [ ] Several sections per site, labelled A–A′, B–B′
- [ ] Measure distance, height difference and area
- [ ] Export a section as PNG or CSV

## Phase 5 — Context overlays (v0.7)

- [ ] AER pipelines (reuse GeoDesk layer)
- [ ] AGS landslide susceptibility v2 and Canadian Landslide Database points
- [x] OpenStreetMap roads, rivers and lakes (done in Phase 2B)
- [ ] Import KML, KMZ, CSV or GeoJSON (sites, instruments, pins)

## Phase 6 — Exports for reports (v0.8)

- [ ] Report figure PNG: scale bar, north arrow, legend, title block, data credits
- [ ] GeoTIFF of the DEM and each analysis layer
- [ ] KMZ; OBJ, GLB or STL
- [ ] Save and reopen a site as a project file

## Phase 7 — Change detection (v0.9)

- [ ] Compare two surveys: two HRDEM projects (listed per site since Phase 2B) or two GeoTIFFs
- [ ] Elevation difference map with threshold; gain and loss volumes

## Phase 8 — Drainage and water (v0.10)

- [ ] Flow direction, flow accumulation, drainage lines, closed depressions, checked against Alberta base hydrography
- [ ] Rain runoff animation (reuse Slope Walk water work)

## Phase 9 — Hand-off and polish (v1.0)

- [ ] Open in Slope Walk: send the built site to a walk or drive
- [ ] Link sites to Chroma inspections
- [ ] Add to the ChromaMaps tools page; offline caching; mobile layout check

## Out of scope for now

3D buildings, wind, sun studies, laser-cut sheets, Rhino export, accounts or payments, areas outside Canada.
