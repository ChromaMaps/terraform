# Data sources

See [Alberta municipal sources, conversions and licences](alberta.md) for the v1.0 city pilots.

Canadian terrain primarily comes from Natural Resources Canada's CanElevation Series. Files are Cloud Optimized GeoTIFFs (COGs), so the browser reads only the part it needs.

## Elevation

| Source | Use | Resolution | Endpoint | Licence |
| --- | --- | --- | --- | --- |
| HRDEM Mosaic (DTM, DSM) | Main terrain | 1 m, 2 m | STAC: `https://datacube.services.geo.ca/stac/api/search?collections=hrdem-mosaic-1m,hrdem-mosaic-2m`; bucket `s3://canelevation-dem/hrdem-mosaic-1m/` and `hrdem-mosaic-2m/` (ca-central-1) | Open Government Licence – Canada |
| HRDEM northern satellite surface (DSM only) | The territories and nearby northern land, where lidar covers less than 10% of the frame (v5.11) | 2 m | STAC collection `hrdem-arcticdem`; bucket `canelevation-dem/hrdem-arcticdem/` (36 tiles of 500 km, EPSG:3979 COGs) | Open Government Licence – Canada; made from ArcticDEM (Polar Geospatial Center), stereo images 2017–2021 |
| Google GEM-15 v1.1 (DTM) | First choice where there is no lidar, except in the United States and Japan (v5.47) | 15 m, near global | `https://storage.googleapis.com/climate-and-sustainability/gem-15_v1.1.0/`, one COG per degree | CC BY 4.0, "This dataset is produced by Google" |
| MRDEM-30 (DTM) | Fallback, gap fill, context | 30 m, all Canada | `https://canelevation-dem.s3.ca-central-1.amazonaws.com/mrdem-30/mrdem-30-dtm.tif` | Open Government Licence – Canada; part Copernicus DEM |
| HRDEM by project | Change detection (Phase 7) | 1–2 m | Same bucket, per acquisition project | Open Government Licence – Canada |
| LidarBC DEM (British Columbia) | Main terrain in BC where HRDEM is missing or partial | 1 m (older 2 m BC Albers compilation as last choice) | STAC `https://images.a11s.one/search?collections=stac-elevation-bc` (third-party index); files on `https://nrs.objectstore.gov.bc.ca/gdwuts/…`, read through the Terraform CORS proxy (`tools/bc-cors-proxy`, Cloudflare Worker) because the object store sends no CORS header | Open Government Licence – British Columbia |
| User GeoTIFF | Client lidar | Any | Local file, never uploaded | User's own |

Notes:

- The northern satellite surface includes trees and buildings. On tundra it shows the ground; in forest it shows the canopy, 7 m above MRDEM-30 at the median near Fort Liard. Checked 2026-12-24: median difference from MRDEM-30 was 0.01 m over sea ice and water at Pangnirtung and −1.3 m on the Peel Plateau, so the two share a height datum to within that.
- In the North the thumbnail of the 2 m HRDEM mosaic also shows satellite cells. The lidar project outlines (`hrdem-lidar`) decide what counts as lidar there.
- NRCan coverage checked 2026-12-24: close to full in southern Quebec, southern Ontario and the Maritimes. The largest gap in the South is Alberta outside the Athabasca, Peace, Edmonton and Calgary blocks. No open source that a browser can read fills it: see `automation/sources.json`.
- GEM-15 is marked experimental by Google. It is blank over water and snow (0 to 13% of cells at the sites below); MRDEM-30 fills that. Mountains and large lakes have bigger blanks (81% at one site near Kakwa). Beside lidar it is moved by the median difference, up to 3 m.
- Where a coarser source fills a hole, it meets the better one at the join and returns to its own heights over 150 m (`joinIn` in `gem15.js`). Without this, MRDEM-30 met GEM-15 in the mountains with false steps of 5 m at the median and up to 57 m. At six blind sites it cut the step 3 to 4 times and brought the filled land 6 to 20% closer to lidar.
- GEM-15 against MRDEM-30, checked 2026-12-29 with LidarBC 2024 and 2025 surveys at nine 3 km sites in the BC Peace, only where MRDEM-30's own source file says it had no lidar. RMS height error in metres after removing the median offset (GEM-15 / MRDEM-30), on 10 m cells: Fort St. John 2.20 / 6.82, Dawson Creek 0.36 / 0.76, Tumbler Ridge 1.64 / 4.50, Chetwynd 0.95 / 2.75, Hudson's Hope 2.48 / 5.04, Taylor 1.81 / 4.63, Fort Nelson 0.91 / 4.07, Beatton River 1.33 / 3.99, Halfway River 0.97 / 3.13. RMS slope error 0.4 to 2.2 degrees against 0.6 to 4.6. On ground over 15 degrees GEM-15 is still 2 to 3.5 m off.
- HRDEM Mosaic uses the newest survey for each area.
- Heights are in CGVD2013. Horizontal projection is EPSG:3979 (Canada Atlas Lambert), confirmed in Phase 0.
- NRCan plans to phase out the WCS service. Terraform reads COGs directly.
- LidarBC files are NAD83(CSRS) UTM (EPSG:3154–3157, 2955–2956, and most often 6650–6656, UTM with CGVD2013 heights) or BC Albers (EPSG:3005) and are reprojected onto the frame's UTM grid. The proxy is deployed at `https://terraform-bc-proxy.josephdtnguyen.workers.dev` (`BC_PROXY` in `terrain-core.js`; empty turns LidarBC off).

References:

- HRDEM Mosaic: https://open.canada.ca/data/dataset/0fe65119-e96e-4a57-8bfe-9d9245fba06b
- MRDEM: https://open.canada.ca/data/en/dataset/18752265-bda3-498c-a4ba-9dfe68cb98da
- STAC usage examples: https://nrcan.github.io/CanElevation/stac-dem-mosaics
- AWS registry: https://registry.opendata.aws/canelevation-dem/
- LidarBC: https://www2.gov.bc.ca/gov/content/data/geographic-data-services/lidarbc
- Open Government Licence – British Columbia: https://www2.gov.bc.ca/gov/content/data/open-data/open-government-licence-bc

## Survey history

| Source | Use | Endpoint |
| --- | --- | --- |
| HRDEM by lidar project | Survey name and date per site; older surveys for change detection | STAC `https://datacube.services.geo.ca/stac/api/search?collections=hrdem-lidar` (e.g. `AB-Hinton_UTM11_2021-1m`, 2021-05-30) |

## Context in 3D (Phase 2B)

| Source | Use | Endpoint | Licence |
| --- | --- | --- | --- |
| Overture Maps buildings | Building footprints (OSM, Microsoft, Google, Esri) | PMTiles `https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/2026-11-18.0/buildings.pmtiles` (Overture marks these tiles as for inspection, not production) | ODbL 1.0 / CDLA Permissive 2.0 |
| NRCan Automatically Extracted Buildings | Buildings the other sources miss in Canada | Byte ranges of one GeoParquet file, see `canada-buildings.md` | Open Government Licence – Canada |
| OpenFreeMap (OpenStreetMap) | Dark map; roads, rail, water outside Alberta | `https://tiles.openfreemap.org/planet`, style `https://tiles.openfreemap.org/styles/dark` | ODbL 1.0, © OpenMapTiles © OpenStreetMap contributors |
| Alberta base hydrography | Lakes and rivers (layer 72), wetlands and sandbars (77), streams (107), intermittent streams (108) | `https://geospatial.alberta.ca/titan/rest/services/environment/base_water_feature/MapServer` (GeoJSON query) | Open Government Licence – Alberta |
| HRDEM surface model (DSM) | Building and tree heights (surface minus ground) | Same COGs as the DTM, `-dsm.tif` | Open Government Licence – Canada |
| Esri World Imagery | Tree detection and imagery drape | Tile service | Esri terms, attribution required |

## Rights-of-way (Phase 2C)

| Source | Use | Endpoint | Licence |
| --- | --- | --- | --- |
| Alberta cutlines and trails | Seismic lines and trails, 6 m corridors | `https://geospatial.alberta.ca/titan/rest/services/base_access/base_access_cutline_trail/MapServer/0` (GeoJSON query, paged) | Open Government Licence – Alberta |
| GeoDesk `pipelines.pmtiles` | Pipelines, 20 m corridors (loaded from the user's computer) | Local file | AER data terms |
| AER pipelines service | Not usable from the browser (no CORS) | `gisservices.aer.ca` | — |
| ABMI Human Footprint Inventory | Candidate for pipelines and seismic polygons (download only) | `ftp.public.abmi.ca/GISData/HumanFootprint/` | ABMI terms |

## Mapterhorn (backup elevation source)

| Source | Use | Endpoint | Licence |
| --- | --- | --- | --- |
| Mapterhorn terrain tiles | Backup DTM when NRCan's files fail; in Canada built from NRCan HRDEM ("Canada DTM 2018-2024"), zoom 15 max (~1.3 m at 56° N); zoom 12 and below Copernicus GLO-30 | `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` (Terrarium, 512 px); sources in `https://download.mapterhorn.com/attribution.json` | Per source (NRCan: Open Government Licence – Canada); © Mapterhorn |

## Checked for later phases

| Source | Use | Endpoint |
| --- | --- | --- |
| Canadian Hydrospatial Network | Lidar-derived flowlines, catchments, waterbodies | `https://maps-cartes.services.geo.ca/server_serveur/rest/services/NRCan/chn_en/MapServer` (browser access works) |
| AGS layers on GeoDiscover | Surficial geology (Map 601), bedrock depth 2024, groundwater yield, sand and gravel, wetlands | `https://geospatial.alberta.ca/arcgis/rest/services/Hosted/…` (browser access works) |

## Overlays (Phase 5)

| Source | Use | Licence |
| --- | --- | --- |
| Esri World Imagery | Imagery drape | Esri terms, attribution required |
| OpenStreetMap (Overpass API) | Roads, rivers, lakes | ODbL 1.0 |
| AER pipelines | Pipeline overlay (from GeoDesk) | AER open data terms |
| AGS landslide susceptibility v2 (DIG 2022-0006) | Hazard context | AER/AGS terms — https://ags.aer.ca/node/19998 |
| Canadian Landslide Database | Known landslides | Check licence — https://zenodo.org/records/15291248/latest |

## Credit text for figures and the app

> Elevation: Natural Resources Canada, CanElevation Series (HRDEM Mosaic, MRDEM-30), Open Government Licence – Canada. MRDEM-30 produced in part using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA.


## Outside Canada (G1, v0.5.9)

| Data | Source | Notes |
|---|---|---|
| Lidar terrain | Mapterhorn (tiles.mapterhorn.com, Terrarium WebP, 512 px) | National lidar where Mapterhorn has it (mostly Europe; NRCan HRDEM in Canada), finest zoom probed per site, up to z17 |
| 30 m terrain | Copernicus GLO-30 via Mapterhorn zoom 12 | Global; a surface model (includes trees and buildings), so 30 m comparisons outside Canada are not bare ground |
| Pipelines | AER pipelines (GeoDesk PMTiles), `data/pipelines.pmtiles` | Alberta only; federally regulated lines not included. Other provinces: [Canadian pipelines and watercourses](canada-lines.md) |

## Realistic view and supplementary geometry

- [City of Edmonton rooflines, 2019](https://data.edmonton.ca/d/jpxi-a9a5), used under the [Open Government Licence – Edmonton](https://data.edmonton.ca/stories/s/City-of-Edmonton-Open-Data-Terms-of-Use/msh8-if28/). Contains information licensed under the Open Government Licence – Edmonton. The browser requests up to 10,000 rooflines within the current frame. Fields include geometry and building height in metres. Missing or slow responses leave other sources available.
- [OpenStreetMap](https://www.openstreetmap.org/copyright) building shapes and render heights via OpenFreeMap supplement Overture. Lidar heights take priority where available. Supplemental outlines are checked against earlier layers using a 64 m spatial index and interior overlap samples. This is approximate, especially for partial footprints at tile boundaries.
- Local files can supply [Statistics Canada’s Open Database of Buildings](https://www150.statcan.gc.ca/n1/pub/34-26-0001/342600012018001-eng.htm) under the Open Government Licence – Canada or [Microsoft Canadian Building Footprints](https://github.com/microsoft/CanadianBuildingFootprints) under ODbL 1.0. Bulk provincial archives require extraction and conversion to site-sized GeoJSON before use. The browser does not automatically download or redistribute them.
- The landmark table uses Overture IDs and OpenStreetMap locations. Calgary Tower and Toronto’s CN Tower use approximate tier profiles. Muttart Conservatory and the Alberta Legislature use procedural architectural elements. The Bow, Brookfield Place Calgary, Calgary Central Library and Rogers Place use mapped geometry with distinctive materials. These are illustrative reconstructions. Survey heights and mapped geometry can have different acquisition dates.

## Coaster routes (v0.8.2)

[USJ track extract](../data/usj-tracks.json) © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The modified database is distributed with this project as JSON. Its coordinates are longitude and latitude in WGS84. Each way retains its OSM ID, endpoint node IDs, horizontal geometry, tunnel flag and relative layer. The ride index refers to the local rides array. The three named groups use OSM attraction nodes 4921054633, 4921052720 and 4921001153 as references. The unnamed group contains disconnected pieces with no inferred connection.

To audit the snapshot, use [the source area](https://www.openstreetmap.org/#map=16/34.6662/135.4330) and select ways tagged roller_coaster=track within 135.423–135.441 E and 34.659–34.671 N. Check endpoint IDs against adjacent ways and review additions against attraction footprints before assigning names. Keep gaps in the source. The distributed file is the fallback for this area when Overpass is unavailable.

Outside this area Terraform requests at most 250 track ways as part of the existing Overpass request. Unnamed segments can inherit a single consistent name only within a group linked by endpoint node IDs. A shared location on the map alone does not connect two tracks. Results depend on local mapping and service availability.

Distances are sums of mapped horizontal segments in the current frame, including tunnel sections. Parallel and branching sections count individually. The overlay deliberately remains visible through roofs. It supplies no information about height, support positions, clearances, banking, operating status or the distance travelled by a train.

## Osaka and bridge models v0.9.0

**Buildings** © Osaka City, 2025, [3D City Model of Osaka via MLIT Project PLATEAU](https://www.geospatial.jp/ckan/dataset/plateau-27100-osaka-shi-2025), used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [licensing FAQ](https://www.mlit.go.jp/plateau/faq/). Terraform extracted and converted 512 untextured buildings from [Konohana ward LoD2](https://assets.cms.plateau.reearth.io/assets/e1/c16fa3-3415-42d7-b11f-952a8cfaede6/27100_osaka-shi_city_2025_citygml_1_op_bldg_3dtiles_27104_konohana-ku_lod2_no_texture/tileset.json) for the USJ area. The local file loads only near the site. If unavailable, ordinary building sources remain active.

The conversion decoded Draco faces by building ID, applied the tile's relative-to-centre transform and converted Earth-centred coordinates to UTM 53N. A subset with triangle centroids averaged within 135.4277–135.4384° E and 34.6619–34.6705° N was retained. The file stores 24,452 triangles as indexed centimetre offsets. The largest projected outline is simplified for footprint matching. Relative roof heights are retained and each model is placed on local terrain. Terrain resolution and differences between acquisition dates can affect alignment. Absolute surveyed elevations and photographic textures are absent. Terraform added descriptive entrance gate and ticket pavilion labels.

**Attractions and bridges** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The globe uses [the mapped sculpture location](https://www.openstreetmap.org/node/4934746243). Golden Gate towers use approximate centres of [the south pier](https://www.openstreetmap.org/way/1329971884) and [north pier](https://www.openstreetmap.org/way/1330832681). Deck fallback, trusses, cables, tower detailing, skywalk glazing and inferred floor levels are estimates. A mapped elevated path near two distinct buildings is evidence for a possible link. It does not confirm an enclosure.

The separate Realistic track option uses 21 outdoor ways from the route extract above. Heights above terrain, banking, lift details and support placement are artistic estimates. Unknown branches and tunnels remain available in plan. No surveyed track profiles or inversion geometry are included. For future data, a way may supply an anchorSource and ordered anchors in pairs of horizontal length fraction and metres above local ground. Interpolation is limited to the supplied interval. Validate the vertical datum and any changed OSM way geometry before adding anchors.

## Regional terrain and Japan (v1.6.0)

Regional frames use Mapterhorn terrain tiles. At zoom 12 and below, these represent Copernicus GLO-30. High detail may request zoom 13 where available. Lower zoom or Mapzen terrain can replace an unavailable regional mosaic. The displayed grid spacing describes the output sampling interval. Source resolution can be coarser. A preview uses an even lower zoom and is never saved as the final grid.

OpenFreeMap supplies generalized roads, water and land-use polygons at zoom 11 or below. Zooming in loads [nearby buildings and vegetation](city-streaming.md) on the same regional terrain. Detailed railways, pipelines, crossing analysis, local terrain surveys and comparison remain outside the regional view. Use a frame up to 5 km on both axes to inspect those features. Missing regional vector tiles leave partial coverage, which is flagged in Model details and retried on a later build.

For detailed Japanese sites, the viewer probes the [Geospatial Information Authority of Japan](https://maps.gsi.go.jp/development/ichiran.html) elevation tile cascade before falling back to coarser grids: **DEM1A** (1 m airborne laser survey, zoom 17, `dem1a_png`, when the site fits within the 64-tile budget), **DEM5A** (5 m airborne laser survey, zoom 15, `dem5a_png`), and **DEM10B** (10 m terrain grid, zoom 14, `dem_png`). Source credit **Geospatial Information Authority of Japan (GSI), processed by Terraform**. [GSI content terms](https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html). Tiles decode signed centimetres, exclude the no-data sentinel, and cascade partial coastal/edge coverage down through coarser GSI layers and Copernicus GLO-30. DEM10B is a terrain model and does not establish lidar survey coverage.

## Global open lidar surface models (DSM, v3.0–v3.7)

Outside Canada, Mapterhorn aggregates 151 national bare-earth DTM sources across 30+ countries (including Australia ELVIS, New Zealand LINZ, UK EA/DEFRA, France IGN RGE ALTI, Switzerland swisstopo swissALTI3D, Germany federal states, Netherlands AHN, Nordics, Italy, Spain, Austria, Poland, and others), while surface models (DSM, needed for real lidar building and canopy heights) are queried directly from open government agencies that expose CORS-enabled COGs or float32 GeoTIFF coverages:

| Source | Country / Region | Product | Resolution | Endpoint & Format | Licence |
| --- | --- | --- | --- | --- | --- |
| swisstopo | Switzerland | `swissSURFACE3D Raster` (DSM) | 0.5 m | STAC `https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swisssurface3d-raster/items`; LZW COG, EPSG:2056 (LN02) | Open Government Data (swisstopo) |
| PDOK / Rijkswaterstaat | Netherlands | `AHN` (`dsm_05m`) | 0.5 m | WCS 2.0.1 `https://service.pdok.nl/rws/actueel-hoogtebestand-nederland/wcs/v1_0`; float32 GeoTIFF, EPSG:28992 (NAP) | CC0 1.0 |
| Digitaal Vlaanderen | Belgium (Flanders & Brussels) | `DHMV II DSM` (`DHMVII_DSM_1m`) | 1 m | WCS 1.0.0 `https://geo.api.vlaanderen.be/DHMV/wcs`; float32 GeoTIFF, EPSG:31370 (TAW) | Flemish Open Data |
| Geobasis NRW | Germany (North Rhine-Westphalia) | `DOM1` (`nw_dom`) | 1 m | WCS 2.0.1 `https://www.wcs.nrw.de/geobasis/wcs_nw_dom`; float32 GeoTIFF, EPSG:25832 (DHHN2016) | dl-de/zero-2-0 |
| LGLN | Germany (Lower Saxony) | `DOM1` (`ni_dom1`) | 1 m | WCS 2.0.1 `https://opendata.geoservices.lgln.niedersachsen.de/dom_wcs` (STAC: `https://dom.stac.lgln.niedersachsen.de`); float32 GeoTIFF, EPSG:25832 (DHHN2016) | CC BY 4.0 |
| ČÚZK | Czechia | `DMP OK` (`dmp`, fallback `dmp1g`) | 0.5 m | ArcGIS ImageServer `exportImage` `https://ags.cuzk.gov.cz/arcgis2/rest/services/dmp/ImageServer`; float32 GeoTIFF, EPSG:3857 (Bpv) | CC BY 4.0 |
| IGN Géoplateforme | France | `LiDAR HD MNS` (with `HIGHRES.MNS` fallback) | 0.5 m | WMS-R `https://data.geopf.fr/wms-r/wms`; float32 GeoTIFF, EPSG:2154 (IGN69) | Licence Ouverte 2.0 |
| Kartverket | Norway | `NDH / NHM DOM` (`nhm_dom_topo_25833`) | 1 m | WCS 1.0.0 `https://wcs.geonorge.no/skwms1/wcs.hoyde-dom-nhm-25833`; float32 GeoTIFF, EPSG:25833 (NN2000) | CC BY 4.0 |
| LINZ | New Zealand | National LiDAR 1 m DSM | 1 m | S3 `https://nz-elevation.s3.ap-southeast-2.amazonaws.com/new-zealand/new-zealand/dsm_1m/2193/`; LERC COG on NZTopo50 1:50k grid, EPSG:2193 (NZVD2016) | CC BY 4.0 (LINZ) |
| GSI Japan | Japan | `DEM1A` (1 m) & `DEM5A` (5 m) airborne lidar DTM | 1 m, 5 m | `https://cyberjapandata.gsi.go.jp/xyz/{dem1a_png,dem5a_png}/{z}/{x}/{y}.png` (signed-cm RGB PNG) | GSI Content Terms of Use |

Notes from the global audit (other open agencies checked for future expansion):
- **England (Environment Agency / DEFRA 1 m DSM)**: Open OGL v3.0 WCS exists (`environment.data.gov.uk`), but imposes strict per-IP HTTP 429 rate limiting without CORS headers on errors, making direct browser queries unreliable without a COG mirror.
- **Queensland (`DEM_TimeSeries_AllUsers`)**: Public CORS F32 ImageServer exists, but Brisbane coverage is bare-earth DTM rather than DSM. NSW/QLD/WA require tokens on other checked ImageServers.
- **German states (Berlin, Brandenburg, Bavaria, Hamburg, Hesse, Thuringia, Schleswig-Holstein, Saxony-Anhalt, Bremen)**: Checked WCS endpoints returned `403`/`404`/`500` or lacked CORS/anonymous access.
- **US cities/counties (NYC, King County, Cook County, Portland, SF)**: Checked ImageServers returned `490`, `Service not found`, `Token Required`, or timed out. USGS 3DEP (`3DEPElevation`) is bare-earth 1 m DTM only.
- **Finland (NLS)**, **Denmark (Dataforsyningen)** & **Poland (Geoportal NMPT)**: Require API keys or authentication (`401`) for direct WCS access.
- **Estonia (Maa-amet)**: Public CORS WCS currently exposes `dsm-5` (5 m) rather than 1 m building-scale DSM.
- **USA (USGS 3DEP)**: Bare-earth 1 m DTM COGs are already active directly from `prd-tnm`; 3DEP DSMs are not uniformly published as a national COG mosaic.

## Additional building coverage in v2.0

- [VersaTiles Shortbread](https://tiles.versatiles.org/tiles/osm/tiles.json) provides a worldwide fallback when both primary tiles lack a building layer. This is a separate delivery path for [OpenStreetMap](https://www.openstreetmap.org/copyright) data under ODbL 1.0. Coverage can overlap existing sources. The viewer skips building parts and hidden or elevated footprints in this fallback.
- [NYC Building Footprints](https://data.cityofnewyork.us/d/5zhs-2jue) supplies up to 1,500 outlines per request in New York City for frames up to 2.5 km or streamed neighbourhoods. The [city metadata](https://github.com/CityOfNewYork/nyc-geo-metadata/blob/master/Metadata/Metadata_BuildingFootprints.md) defines HEIGHT_ROOF in feet above ground. The viewer converts positive heights to metres and skips placeholder records. These footprints fill gaps after municipal meshes and Overture. Partial results can occur at bounding boxes, the query limit or during outages.
- The Eiffel Tower is an illustrative lattice model with a nominal 330 m height and observation floors at approximately 57.6, 115.7 and 276.1 m. See [the tower operator’s figures](https://www.toureiffel.paris/en/the-monument/key-figures). The steelwork and deck shapes are estimates.

## Source evaluation (v2.7)

See [CityGML, PLATEAU and street imagery evaluation](sources-v2.7.md) for licensing, datum and static-hosting findings across Montreal, Toronto, Vancouver, 3DBAG, Japan PLATEAU and crowdsourced street imagery.

## Global Geoscience, Geohazards & Instrumentation (v5.48–v5.51)

| Source | Layer | Coverage | Endpoint | Licence |
| --- | --- | --- | --- | --- |
| Macrostrat | Global bedrock & surficial geology (MVT vector tiles) | Global (outside Alberta/Canada GSC) | `https://tiles.macrostrat.org/carto/{z}/{x}/{y}.mvt` | CC BY 4.0 |
| GEM Foundation | Global Active Faults Database (GAF-DB, 13,696 traces) | Global (outside Alberta AGS) | `https://raw.githubusercontent.com/GEMScienceTools/gem-global-active-faults/master/geojson/gem_active_faults_harmonized.geojson` | CC BY-SA 4.0 |
| ISRIC SoilGrids | Global soil properties (250 m: clay, sand, silt, bulk density, organic carbon) | Global (60°S–84°N) | `https://maps.isric.org/mapserv` (WCS 2.0.1 GeoTIFF) | CC BY 4.0 |
| EC JRC / Google | Global Surface Water 30 m (`occurrence` for flood, `seasonality` for wetlands) | Global (50°S–80°N, outside Canada NRCan) | `https://storage.googleapis.com/global-surface-water/downloads2021/` (10°×10° COGs) | EC JRC / Google Open Data |
| USGS Water Data | US real-time stream gauges & groundwater wells | United States | `https://api.waterdata.usgs.gov/ogcapi/v0/` | Public Domain (USGS) |
| NOAA CO-OPS | Coastal & Great Lakes water-level / tide stations | United States & Territories | `https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=waterlevels` | Public Domain (NOAA) |
| UK Environment Agency | River & tidal flood monitoring gauges | England | `https://environment.data.gov.uk/flood-monitoring/id/stations` | Open Government Licence v3.0 |
| NIFC | US InterAgency Fire Perimeter History (All Years) | United States | `https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/InterAgencyFirePerimeterHistory_All_Years_View/FeatureServer/0/query` | Public Domain (NIFC) |
| GLIMS | Global Glacier Outlines WFS | Global alpine & polar | `https://www.glims.org/geoserver/GLIMS/ows` (`GLIMS:GLIMS_Glacier_Outlines`) | Open / GLIMS Attribution |
