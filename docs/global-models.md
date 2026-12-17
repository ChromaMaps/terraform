# Terraform global models roadmap

The first goal is a recognizable 500 m–2 km site that remains usable on a phone. Preserve the terrain grid, mapped footprints and heights. Keep plausible surface details and estimated ride geometry in Realistic. Identify should distinguish mapped, measured, nominal and illustrative values and show the source and date for each supplied detail. A nearby place name alone is insufficient to identify a building.

## Pilot sequence

| Order | Site and candidates | Reusable result | Release check |
|---|---|---|---|
| 1 | Osaka Bay, Tempozan Ferris Wheel and London Eye | Vertical wheels, mapped orientation, cabin size and count, supports and axle | Compare both faces, base and skyline against reference views. Confirm one model per site and two mesh batches per wheel. |
| 2 | Universal Studios Japan, Hollywood Dream – The Ride, then The Flying Dinosaur | Track paths, independent ride segments, stations, supports and height confidence | Review each mapped segment. Preserve gaps, junctions and grade-separated crossings. No fabricated loop or inversion. |
| 3 | Calgary +15, Minneapolis Skyway and Seattle waterfront | Elevated walks, enclosed links, overpasses and viaducts | Check endpoints against actual host buildings, avoid roof spikes, keep roads and rail clear underneath. |
| 4 | Tokyo Tower, Tokyo Skytree, Space Needle and Berlin TV Tower | Tapered lattice and concrete towers, viewing platforms and antenna profiles | Compare height, orientation and silhouette from three views. Keep local mapped parts when a custom model lacks evidence. |
| 5 | Golden Gate Bridge, Tower Bridge and Sydney Harbour Bridge | Suspension, bascule and arch families | Validate shore anchors, main span, tower positions, piers, road and rail levels before adding cables or decorative detail. |
| 6 | Osaka Castle, Sydney Opera House and Singapore Supertree Grove | Site-specific roofs, shells and branching structures | Require surveyed plans or reusable 3D geometry and explicit redistribution terms before shipping high-detail assets. |

## Osaka first

The v0.9.0 pilot adds converted Osaka City roof geometry and optional estimated outdoor track profiles. The mapped overlay remains the default. Next, collect licensed elevation anchors and reference datums for a single outdoor section of Hollywood Dream. Require a source and ordered positions along the same mapped way. Never infer a loop from a plan crossing.

- Start with [USJ](https://chromamaps.github.io/terraform/dev.html#34.6662,135.433,920,920,rect). A public OpenStreetMap sample returned ride points and separate Hollywood Dream ways including [310628268](https://www.openstreetmap.org/way/310628268) and [648952456](https://www.openstreetmap.org/way/648952456). Sampled ways lacked heights. Tempozan is a separate Osaka Bay site.
- Fetch only within the selected frame. In a worker, index OSM roller_coaster=track ways, stations and attraction relations by ID. Preserve shared nodes and direction. Match by relation or explicit track connectivity. Ignore decorative area boundaries. Separate lift, brake, station and transfer sections. Never join tracks just because they intersect on screen.
- Initially draw a selectable route with missing elevations marked unknown. Where a trace has verified 3D anchors, interpolate along track distance and keep measured anchors fixed. Only add illustrative height or banking between supported sections in Realistic. A published maximum height is a constraint, not a location for the peak.
- Sweep paired rails and a spine with a parallel-transport frame. Use repeated ties and supports as instances. Omit speculative supports in buildings, roads or water and skip unresolved tunnels. Use one simplified centreline at distance. Test a closed circuit, a shuttle, a station branch, cropped track, a crossing and missing height data. Check for discontinuities, ground penetration and duplicate sections.
- Start with static structures. Defer moving trains and ride simulation until the track and support geometry passes review.

## Public data and source priority

| Source | Proposed use | Status and guardrail |
|---|---|---|
| [OpenStreetMap](https://www.openstreetmap.org/copyright), [OpenFreeMap](https://openfreemap.org/) and Overture | Routes, buildings, named structures, bridges and support nodes | Existing sources. The two new wheel axes use [Tempozan](https://www.openstreetmap.org/way/382746499) and [London](https://www.openstreetmap.org/way/204068874). Keep OSM attribution and respect ODbL. |
| [PLATEAU](https://www.mlit.go.jp/plateau/open-data/) and [Osaka 2025](https://www.geospatial.jp/ckan/dataset/plateau-27100-osaka-shi-2025) | Japan pilot for roofs, building solids and available bridge objects | Osaka 2025 Konohana LoD2 buildings shipped in a limited frame. Validate datums and rights separately for additional wards and bridge layers. Ride geometry comes from separate sources. |
| [3DBAG](https://3dbag.nl/en/download) | Netherlands pilot for roof planes and building heights | Test one Rotterdam block, conversion from the published horizontal and vertical reference systems, attribution and caching. |
| [Overture Places](https://docs.overturemaps.org/guides/places/) | Optional names and categories for unnamed features | Test a small indexed extract. Require stable IDs or verified building matches. Keep tenants distinct from building names. |
| [London Eye operator](https://www.londoneye.com/about-us/) and individual operator fact sheets | Nominal dimensions and independent checks | London Eye operator lists 135 m. Record conflicting source measurements separately. Use factual dimensions only, with no copied logos or models. |
| Local government open lidar and bridge inventories | Ground, deck and roof heights, pier positions and construction dates | Separate bare earth from surface returns. Never infer a deck elevation from vehicles, trees or adjacent roofs. |

Create a small versioned manifest for each approved site with bounds, IDs, coordinates, vertical datum, units, source URL, attribution, licence, date, geometry version and confidence. Resolve geometry per feature, keeping measured data ahead of estimates. When sources disagree, keep the existing validated shape and log the conflict for review. Skip assets without clear rights or a known coordinate transform.

## Infrastructure and performance gates

- Compare Calgary +15 against authoritative walkway maps. Treat a bridge near two walls as a candidate. Confirm entrances, indoor or covered tags and floor levels before adding glazing. Fit approach slopes from adjacent road samples and preserve lateral separation at stacked junctions. Use mapped piers where available.
- For power lines, retain consecutive supports on one mapped overhead way. Reject underground cables, missing supports, unverified bends, boundary gaps and poles inside water polygons. Preserve documented bank-to-bank crossings. Add span clearance checks against ground and roofs, then audit long-span exceptions individually. Show missing-data status separately from confirmed absence.
- Keep GitHub Pages static. Process large CityGML and point clouds offline into tiled, attributed assets. Fetch optional details only for intersecting sites after terrain is interactive. Cancel stale requests on navigation. Cache by source version and tile. A failed optional provider must leave the existing scene usable.
- Before enabling each provider, run five cold and five warm builds at 500 m and 2 km on desktop and mobile. Compare median time to terrain and settled scene against v0.8.1. Target under 10% regression, no additional downloads outside coverage, at least 30 FPS on the reference desktop and no change to sampled terrain. Record frame times, bytes, draw calls and peak memory. These are targets pending hardware benchmarks.
- Include repeatable screenshot pairs at street, oblique and plan views. Verify source outages, overlapping footprints, invalid heights, scene disposal and layer toggles. Roll back individual site packages by removing the manifest entry.
