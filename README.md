# Terraform

Browser-based 3D terrain models with global terrain coverage, local lidar where available and additional Alberta infrastructure layers.

Frame a site up to 20 km across. Sites up to 5 km per side use the detailed viewer, including Canadian 1–2 m HRDEM lidar where available. Larger frames open a regional overview with terrain, imagery, roads, land use and water.

Part of the [ChromaMaps tools](https://chromamaps.github.io/tools/). Inspired by [LANDFORM](https://landform.ildar.space/).

**v5.1.1** restyles **Lighting & shadows** to match the rest of the **Layers** panel (sun icon, toggle switch, circular expand button).

**v5.1.0** completes all 9 tanks at [Enbridge Cheecham Terminal](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#56.2630,-110.9140,1400,1400,rect) (6 geodesic aluminum domes + 3 open floating roofs, continuous helical stairs, uniform `>= 15.8 m` shells), clears stray trees inside the facility pad and adds **All on / All off** buttons to the **Layers** panel.

**v5.0.0** upgrades industrial storage tanks globally in Realistic view (bright-white shells, wind-girder collars, helical stairs, faceted silver-blue geodesic aluminum domes, and recessed open-top floating-roof decks) and adds **Enbridge Cheecham Terminal** ([view Cheecham Terminal](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#56.2630,-110.9140,1400,1400,rect)).

**v4.9.0** splits procedural landmarks out of `realistic.js` (1,436 → 241 lines) into modular ES files under `landmarks/` (`helpers.js`, `index.js`, `na.js`, `eu.js`, `apac.js`) with zero changes to exports, URLs or rendering.

**v4.8.0** adds procedural signage & Roman-numeral clock dials across 7 landmarks: [Commonwealth Stadium](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.55965,-113.47625,650,650,rect) scoreboard & end zones, [Rogers Centre](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#43.64166,-79.38920,620,620,rect), [Scotiabank Saddledome](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#51.03741,-114.05196,550,550,rect), [Canada Place](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#49.28895,-123.11105,620,620,rect), [BC Place](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#49.27669,-123.11201,620,620,rect), [Big Ben](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#51.50069,-0.12457,520,520,rect) and [Parliament Hill](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#45.42479,-75.69964,560,560,rect).

**v4.8.0** adds red **Rogers Place** emblem + wordmark signage to the arena's Realistic exterior ([view Rogers Place](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.54679,-113.49779,510,510,rect)) and introduces a glassmorphic 3D **loading screen** with live stage progress bar and **Show model** dismiss button.

**v4.8.0** adds London & New York Realistic landmarks (**40 total**): [Big Ben](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#51.50069,-0.12457,560,560,rect), [Tower Bridge](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#51.50552,-0.07537,680,680,rect) and [Statue of Liberty](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#40.68925,-74.04455,520,520,rect).

**v4.8.0** upgrades four more Realistic landmarks — [New Town Hall Hanover](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#52.36722,9.73735,520,520,rect), [Grossmünster](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#47.37012,8.54391,520,520,rect), [Canada Place](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#49.28895,-123.11105,620,620,rect) and [Alberta Legislature](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.53355,-113.50663,520,520,rect) — and restores the `pmtiles@4.3.0` CDN pin with a regression guard.

**v4.8.0** persists **Roads → Style** and **Apply in all looks** lighting settings inside `?v=...` Share View links (backward-compatible with older links).

**v4.8.0** fixes search ranking and safe DOM rendering, marks hardcoded landmark heights as `nominal`, speeds up `fittings()` on dense cities, guards redundant shadow/clip material writes and adds landmark parity + `roadStyle` unit tests.

**v4.8.0** audits and upgrades 8 Realistic landmarks: [Tokyo Skytree](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#35.71005,139.81071,620,620,rect) (open-lattice diagrid exoskeleton), [Sydney Opera House](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#-33.85720,151.21512,560,560,rect) (sharp-ridged Utzon sail vaults), [Transamerica Pyramid](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#37.79519,-122.40279,540,540,rect), [Parliament Hill](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#45.42479,-75.69964,560,560,rect), [Château Frontenac](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#46.81131,-71.20505,540,540,rect), [Oslo Opera House](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#59.90752,10.75268,550,550,rect), [Arc de Triomphe](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#48.87378,2.29504,520,520,rect) and [Sky Tower](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#-36.84846,174.76218,520,520,rect).

**v4.8.0** removes procedural rooftop boxes, adds a **Roads → Style** toggle (`Match look` / `Model` / `Realistic`), opens **Lighting & shadows** across all looks (**Apply in all looks**) and upgrades search with instant landmark/city autocomplete plus debounced live suggestions.

**v4.8.0** adds four global Realistic landmarks — [Sydney Opera House](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#-33.85720,151.21512,560,560,rect), [Sydney Harbour Bridge](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#-33.85212,151.21078,960,960,rect), [Tokyo Tower](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#35.65845,139.74554,540,540,rect) and [Tokyo Skytree](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#35.71005,139.81071,620,620,rect) — fixes zoom-dependent roof/ground texture shimmering and removes the overlapping Peace Tower footprint on Parliament Hill.

**v4.8.0** adds **Czechia** (`ČÚZK DMP OK` 0.5 m DSM, 10 open DSM countries/regions total) with `dmp1g` (2 m) fallback and `+ DSM` badge. Try [Prague](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#50.0870,14.4210,800,800,rect). [Data sources](docs/data-sources.md)

**v4.0.0** adds four North American Realistic landmarks: [Parliament Hill](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#45.42479,-75.69964,560,560,rect), [Château Frontenac](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#46.81131,-71.20505,540,540,rect), [Space Needle](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#47.62051,-122.34930,520,520,rect) and [Transamerica Pyramid](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#37.79519,-122.40279,540,540,rect).

**v3.9.0** adds five European Realistic landmarks on our live 0.5–1 m open lidar DSMs: [Louvre Pyramid](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#48.86099,2.33584,520,520,rect), [Arc de Triomphe](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#48.87378,2.29504,520,520,rect), [Notre-Dame](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#48.85294,2.35005,520,520,rect), [Grossmünster](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#47.37012,8.54391,520,520,rect) and [New Town Hall Hanover](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#52.36722,9.73735,520,520,rect).

**v3.8.0** cleans up Auckland [Sky Tower](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#-36.84846,174.76218,520,520,rect) (removes overlapping generic mast) and adds [Cologne Cathedral](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#50.94130,6.95814,520,520,rect) (on `Geobasis NRW DOM1` 1 m) and [Lions Gate Bridge](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#49.31504,-123.13895,950,950,rect) (Vancouver).

**v3.7.0** adds **Germany Lower Saxony** (`LGLN DOM1` 1 m, 9 open lidar DSM regions total) plus Montreal and global Realistic landmarks: [Olympic Stadium](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#45.55780,-73.55165,700,700,rect), [Biosphère](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#45.51409,-73.53143,520,520,rect), [Oslo Opera House](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#59.90752,10.75268,550,550,rect), [Atomium](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#50.89517,4.34165,520,520,rect) and [Sky Tower](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#-36.84846,174.76218,520,520,rect). Try [Hanover](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#52.3759,9.7320,800,800,rect).

**v3.6.0** expands open lidar DSM coverage to **Germany NRW** (`Geobasis NRW DOM1` 1 m) and **Belgium Flanders & Brussels** (`DHMV II` 1 m) and adds Toronto and Vancouver waterfront landmarks: [Rogers Centre & CN Tower](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#43.6420,-79.3883,720,720,rect), [Canada Place](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#49.28890,-123.11050,650,650,rect) and [BC Place](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#49.27669,-123.11201,620,620,rect). Try [Cologne](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#50.9413,6.9583,800,800,rect) or [Antwerp](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#51.2213,4.4051,800,800,rect).

**v3.5.0** adds span-aware atmospheric depth haze in Realistic view, latitude- and elevation-aware biome tree palettes, sharper sidewalk/curb road contrast and flat-roof gravel texture variation. Try [Banff](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#51.1784,-115.5708,12000,12000,rect) or [Zurich](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#47.3708,8.5422,800,800,rect).

**v3.4.0** adds **Export STL** (150 mm Z-up for 3D printing), **Export GLB** (textured glTF 2.0 for Blender/3D viewers) and **Share view** links (`?v=...`) under the **…** menu to share an exact 3D camera angle, look and lighting preset.

**v3.3.0** brings live sky reflections and sun glints to Realistic water surfaces, refines building ground-contact shading and adds Calgary landmarks: [Peace Bridge](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#51.05391,-114.07891,520,520,rect), [Scotiabank Saddledome](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#51.03741,-114.05196,550,550,rect) and [TELUS Sky](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#51.04680,-114.06357,520,520,rect).

**v3.2.0** prefetches global open lidar DSMs in parallel with terrain downloads and adds a `+ DSM` indicator and agency label to the map coverage badge before building.

**v3.1.0** expands global open government lidar surface models (DSM) to the **Netherlands** (`PDOK AHN` 0.5 m), **France** (`IGN LiDAR HD MNS` 0.5 m) and **Norway** (`Kartverket NHM DOM` 1 m) for real building heights, gable roofs and lidar canopy trees. Try [Amsterdam](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#52.3731,4.8926,800,800,rect), [Paris](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#48.8584,2.2945,800,800,rect) or [Oslo](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#59.9111,10.7503,800,800,rect). [Data sources](docs/data-sources.md)

**v3.0.0** adds global open government lidar surface models (DSM) for real building heights, gable roofs and canopy trees in Switzerland (`swisstopo` 0.5 m) and New Zealand (`LINZ` 1 m), plus Japan GSI 1 m (`DEM1A`) and 5 m (`DEM5A`) airborne lidar terrain. Try [Zurich](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#47.3708,8.5422,800,800,rect) or [Auckland](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#-36.8485,174.7633,800,800,rect). [Data sources](docs/data-sources.md)

**v2.9.0** upgrades Realistic glass reflections (zenith/horizon sky bands, Schlick Fresnel and live sun glints), tighter soft shadows and richer Morning, Midday and Late afternoon lighting presets. Try [ICE District](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.54592,-113.4968,640,640,rect) and switch **Layers → Lighting & shadows → Daylight**.

**v2.8.0** adds reusable Realistic architecture by building type (varied downtown tower, mid-rise, civic, retail storefront and industrial facades with mapped class inheritance for municipal buildings) and documents the v2.7 [CityGML, PLATEAU and street-imagery evaluation](docs/sources-v2.7.md). Try [downtown Edmonton](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.5445,-113.495,1250,1250,rect) or [Churchill Square](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.54565,-113.49004,550,550,rect).

**v2.6.0** refines Edmonton landmarks in Realistic view: [Stantec Tower](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.54505,-113.49616,520,520,rect), [Edmonton City Hall](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.54565,-113.49004,520,520,rect), [Muttart Conservatory](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.53521,-113.47728,520,520,rect) and [Commonwealth Stadium](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.55965,-113.47625,650,650,rect), and keeps tree geometry stable while panning and zooming. [Alberta model notes](docs/alberta.md)

**v2.5.0** rebuilds [Rogers Place](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.54679,-113.49779,510,510,rect) in Realistic view with a smooth surveyed roof dome, brushed silver cladding, continuous concourse glazing and Ford Hall's Winter Garden bridge over 104 Avenue while keeping the 2019 solid intact in Model view. [Alberta model notes](docs/alberta.md) · [Performance measurements](docs/performance.md)

**v2.4.0** improves startup, wheel zoom and wide orbits. Try [downtown Edmonton](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.5445,-113.495,1250,1250,rect). Build the model, select **Realistic** and orbit the city. [Performance measurements](docs/performance.md)

**v2.3.0** reduces terrain processing time and mesh memory. Try [downtown Edmonton](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.5445,-113.495,1250,1250,rect), choose **Build model → Realistic** and open **… → Performance** to see layer timings and terrain memory. [Benchmark notes](docs/performance.md)

**v2.2.0** makes neighbourhood changes manual. Pan to a new location and choose **Load here**. The renderer reuses unchanged geometry and shadows, and temporarily reduces resolution during slow movement. [Performance checks](docs/performance.md)

**v2.1.0** added an Explore mode with a mini map (removed in v5.7.0). In models over 5 km, use **Zoom to city** and **Load here** instead. [Guide](docs/city-streaming.md)

**v2.0.0** adds [regional exploration](docs/city-streaming.md). Build [Edmonton](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.54592,-113.4968,6000,6000,rect) or [Paris](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#48.85826,2.29450,5200,5200,rect), then choose **Zoom to city**. [Midtown Manhattan](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#40.7484,-73.9857,6000,6000,rect) adds NYC municipal gap filling.

**v1.9.0** adds distinct Realistic finishes to [Edmonton's civic centre](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.5455,-113.4902,1050,900,rect). Select **Build model → Realistic** and click City Hall, the gallery, the museum or Bell Tower. Explore [the river crossing](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.5326,-113.5108,1250,1250,rect) for elevated roads and tracks. Nearby trees now use stable map coordinates as you pan.

**v1.8.0** expands [Edmonton and Calgary coverage](docs/alberta.md), simplifies flatter terrain in regional overviews and keeps nearby detail visible during updates. Try [Walterdale](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.52838,-113.50171,650,650,rect) for curved decks or [central Calgary](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#51.046,-114.063,6000,6000,rect) for city streaming.

**v1.7.0** adds [nearby city detail](docs/city-streaming.md). Build [central Edmonton](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.54592,-113.4968,6000,6000,rect) and select **Zoom to city**. Pan and select **Load here** for buildings and trees, click a building to identify it, or return to **Overview**. For finer terrain and infrastructure, select **2 km detail area** at the current camera target.

**v1.6.0** adds [regional Edmonton](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.5445,-113.495,20000,14000,rect), progressive terrain previews, bounded recent-site storage and [GSI Japan elevation coverage](docs/data-sources.md#regional-terrain-and-japan-v160).

**v1.5.0** adds varied wall finishes, roof seams and optional sky reflections. Build [ICE District](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.54592,-113.4968,640,640,rect), then select **Realistic → Layers → Lighting & shadows**. Try Morning, Midday and Late afternoon. Glazing, surface finishes and daylight are illustrative. Reflections approximate sky colour and viewing angle. They do not reproduce nearby buildings.

**v1.4.0** separates identification and roof sampling, filters accidental taps after a drag and records display settings in local diagnostics.

**v1.3.0** groups downtown buildings into spatial cells, a grouping still used for offscreen culling. Try [downtown Edmonton](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.5445,-113.495,1250,1250,rect).

**v1.2.0** adds local build and graphics diagnostics. After building, open **… → Performance → Save diagnostics**. See [testing and interpretation](docs/performance.md).

**v1.1.0** reduces work during camera movement, shares comparison geometry and handles graphics and worker failures. See the [performance audit and reproduction steps](docs/audit-v1.1.md).

**v1.0.0** adds [Edmonton and Calgary city models](docs/alberta.md). Build [ICE District](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.54592,-113.4968,640,640,rect), [Walterdale Bridge](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#53.52838,-113.50171,530,530,rect) or [downtown Calgary](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#51.046,-114.063,750,750,rect). Choose **Realistic** for the 2025 roof reconstructions, bridge arches and LRT details. Municipal coverage is limited to pilot areas.

**v0.9.0** adds Osaka City roof geometry, an optional 3D coaster view, an entrance globe, enclosed skywalks and a Golden Gate suspension model.

- [Universal Studios Japan](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#34.6662,135.433,920,920,rect) — choose **Build model → Realistic → 3D track**. Select a ride and click **Fit** for a north-up view. Track heights, banking, climbs and supports are illustrative. Turn off 3D track to see all mapped sections, including dashed tunnels, and click a route for its mapped distance. **Layers → Coaster routes** reopens the controls.
- [Golden Gate Bridge](https://chromamaps.github.io/terraform/dev.html?release=5.1.1#37.81976,-122.47856,2200,2200,rect) — build and choose **Realistic** for towers, trusses and cables. **Roads** controls bridge visibility.

See [sources and limitations](docs/data-sources.md#osaka-and-bridge-models-v090).

Click a building for its available name, height basis, source and position. The same click names terrain, roads, railways, water and yellow power crossing markers. Missing support data can leave valid power lines out.

Try [Tempozan](https://chromamaps.github.io/terraform/dev.html#34.656203,135.430971,410,410,rect) or the [London Eye](https://chromamaps.github.io/terraform/dev.html#51.50334,-0.11968,430,430,rect). See the [global models roadmap](docs/global-models.md) for the USJ coaster pilot, bridge improvements and data sources.

**Layers** separates roads, railways, tunnels, crossing markers and pipeline corridors. Expand Pipelines in Alberta for AER filters. The **…** menu holds vertical scale, comparison, grid, reset and X-ray where available. Pipeline corridors, cover and tunnel profiles are illustrative. Always confirm utility locations and depths independently.

Try [Paris](https://chromamaps.github.io/terraform/dev.html#48.85826,2.29450,600,600,rect) for the Eiffel Tower. Its 330 m profile and truss are illustrative. If primary terrain is entirely unavailable, Terraform tries [Mapzen Terrain Tiles via AWS](https://registry.opendata.aws/terrain-tiles/) at zoom 12. This coarse estimate has variable source resolution. It never fills individual holes in a measured grid. [Terrain attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).

See [ROADMAP.md](ROADMAP.md) for planned analysis tools.

## Realistic view

Build a site and choose **Realistic** in the 3D toolbar. The initial vertical scale is 1×. Switching back restores the previous scale. Open **Layers** for daylight presets, light direction and shadow quality. Expand **Trees** for autumn or height colours. Smaller scenes show additional crown shapes, branches, balconies and rooftop fixtures when viewed up close.

The measured terrain grid is unchanged. Roof and façade details, windows, water reflections, lane markings, foliage, landmarks and bridge components are approximate. Sun direction and daylight presets are for illustration. Use original survey data for measurement.

### Additional footprints

The viewer fills gaps in Overture with OpenStreetMap and, within Edmonton, city rooflines from 2019. The city source can be older than surrounding construction. To add a local extract, choose **Layers → Buildings → Fill gaps from local GeoJSON**. Export a small subset from Statistics Canada’s Open Database of Buildings or Microsoft’s Canadian Building Footprints as a WGS84 GeoJSON FeatureCollection (longitude, latitude). Use polygons or multipolygons. Optional heights are in metres. The 25 MB limit applies to the uncompressed file.

Imports stay in this tab. Loading a different file replaces the current one. Remove it to return to the standard sources. Rooflines and imports supplement geometry where primary outlines are absent. Inner courtyards and very small or narrow structures may be omitted.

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
| `index.html` | Landing page. Its script, styles and maps are `landing/maps.*` |
| `dev.html` | Working page markup |
| `site-map.js` | The map behind the frame; starts before the 3D tool has loaded |
| `app.js` | Framing and build wiring |
| `viewer-identify.js`, `pointer-tap.js` | Feature identification and tap filtering |
| `roof-colour.js`, `facade-material.js`, `lighting.js` | Imagery sampling, material shader and lighting presets |
| `model-handles.js` | Handles on the model: sun, vertical scale, Pull apart and the compare cut |
| `user-files.js`, `table-reader.js` | KML, KMZ, CSV and Excel files people drop on the tool |
| `label-layer.js` | Street and place names, and pins, over the 3D view |
| `cad-export.js` | DXF export for AutoCAD |
| `look-shaders.js` | Contour lines on the ground, and Hillshade lit on the graphics card |
| `viewer3d.js` | 3D viewer, scene lifecycle and controls (three.js) |
| `*-mesh.js` | Terrain, building, landmark and bridge geometry |
| `render-budget.js`, `tree-placement.js`, `terrain-paint.js` | Motion detail, canopy and surface drawing |
| `read-range.js`, `request-cache.js` | Streamed file reads and bounded request caches |
| `building-batches.js` | Camera-dependent building index selection |
| `diagnostics.js` | Local performance panel and export |
| `styles.css` | Styles |
| `app-shared.js` | Shared helpers and the build-worker client |
| `site-store.js` | Saved sites on the device (IndexedDB): recent builds and Save for field |
| `detail-terrain.js` | Local elevation mesh alignment, blending and cleanup |
| `world-buildings.js` | New York municipal footprint validation and height conversion |
| `city-stream.js` | Camera thresholds, terrain sampling, request queue and building budgets |
| `regional.js` | Regional grid planning, tile queue and Japanese elevation decoding |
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
