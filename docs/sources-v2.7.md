# v2.7 Data Source Evaluation — CityGML, PLATEAU & Street Imagery

Evaluation of candidate 3D city models and street-level imagery against Terraform's constraints: static GitHub Pages hosting, zero required API keys, clear open redistribution rights, mobile memory/bandwidth limits, and exact preservation of terrain elevations.

## 1. Municipal CityGML & 3D Building Models

| Source | Format & LoD | Datum / CRS | Licence | Static-Web Viability | Recommendation |
| --- | --- | --- | --- | --- | --- |
| **Montreal 3D Buildings** (Ville de Montréal) | CityGML / OBJ / GDB (LoD2 textured & untextured) | MTM Zone 8 (NAD83) / CGVD | CC BY 4.0 (Québec) | Offline pack to tiled indexed JSON (same pipeline as Edmonton/Calgary) | **Go (next Canadian pilot)** — true LoD2 roofs and clear CC BY 4.0 redistribution. |
| **Toronto 3D Massing** (City of Toronto) | 3D Shapefile / DXF / MultiPatch (LoD1–LoD2) | MTM Zone 10 / WGS84 | Open Government Licence – Toronto | Offline tile pack; large downtown coverage | **Go (secondary Canadian pilot)** — clean licence; verify vertical datum offset against NRCan HRDEM before packing. |
| **Vancouver Open 3D** (City of Vancouver) | CityGML / 3D Tiles / OBJ (mixed LoD1–LoD2) | UTM 10N (NAD83) | Open Government Licence – Vancouver | Offline tile pack for downtown peninsula | **Conditional Go** — verify release currency and roof plane completeness on a 1 km test tile first. |
| **3DBAG** (TU Delft / Netherlands) | CityJSON / GeoPackage / 3D Tiles (LoD2.2) | RD New (EPSG:28992) + NAP | CC BY 4.0 | Direct HTTP tiles or offline extract for pilot blocks | **Go (European pilot)** — cleanest LoD2.2 roof planes in open data; test one Rotterdam block for datum transform accuracy. |
| **NYC 3D Building Model** (DOITT) | CityGML / MultiPatch (LoD1–LoD2) | NY Long Island ftUS (EPSG:2263) | NYC Open Data Terms | Offline extract only (multi-GB archive) | **Defer** — existing v2.0 live NYC Roof Height API already covers footprints/heights without multi-GB repacking. |

## 2. Japan PLATEAU (MLIT)

- **What already works**: `data/konohana.json` (512 untextured Osaka 2025 LoD2 buildings, CC BY 4.0, converted from 3D Tiles Draco to compact centimetre-indexed JSON, ~24k triangles, loaded only inside the site bounds).
- **Expansion findings**: Tokyo 23 Wards, Kyoto, Yokohama, and central Osaka wards publish under **CC BY 4.0** with consistent 3D Tiles / CityGML schemas (JGD2011 / EGM96/GSIGEO).
- **Guardrails**:
  - Keep **untextured LoD2** only — PLATEAU photographic façade atlases add 10–40 MB per square km and break mobile memory budgets.
  - Validate vertical datum against Mapterhorn / GSI DEM10B per ward (ground-anchor relative roof heights rather than trusting raw ellipsoidal Z).
  - Add new wards strictly as on-demand tiled extracts gated by bounding-box checks so zero bytes load outside coverage.

## 3. Licensed Street-Level Imagery

| Provider | Licence / Terms | Runtime Feasibility | Verdict |
| --- | --- | --- | --- |
| **Mapillary** (Meta) | CC BY-SA 4.0 + API Terms (client token required) | Requires API key, rate-limited, perspective rectification + occlusion (trees/cars) + ShareAlike propagation on derived textures | **No-Go for runtime texturing** (reference-only during manual landmark design). |
| **KartaView** (Grab) | CC BY-SA 4.0 | Open REST access, but uneven Canadian coverage, heavy bandwidth, occlusion artifacts, and CC BY-SA obligations | **No-Go for runtime texturing**. |
| **Google Street View / Apple Look Around** | Proprietary ToS | Scraping, caching, or projecting imagery onto 3D geometry is prohibited | **Strict No-Go**. |

## Summary Decision

1. **Prioritize offline-packed untextured LoD2 extracts** (Montreal, 3DBAG Rotterdam pilot, additional PLATEAU wards) using the existing tiled JSON architecture (`alberta.js` / `plateau.js`) with explicit attribution and zero out-of-bounds downloads.
2. **Do not build runtime street-imagery façade scraping** — licensing, occlusion, mobile bandwidth, and API-key constraints make it unsuitable for a static client-side viewer.
3. **Invest in v2.8 procedural architecture by building type** so every city worldwide (including areas with municipal LoD1/LoD2 solids or Overture footprints) gets varied, realistic facades with zero extra draw calls or textures.
