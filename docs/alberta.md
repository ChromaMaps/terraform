# Alberta city models

The v1.0 dev build combines the Edmonton and Calgary milestones in one release. The municipal models cover downtown pilot areas. Terrain, Overture, OpenStreetMap and other existing sources continue outside them.

| Milestone | What to try | Scope |
|---|---|---|
| 0.10 | Build [ICE District](https://chromamaps.github.io/terraform/dev.html?release=1.0.0#53.54592,-113.4968,640,640,rect) and open Model details | Edmonton's 2019 triangulated buildings plus 2025 surface heights in eight survey tiles |
| 0.11 | Switch from Model to Realistic | Rogers Place roof and Stantec crown reconstructed from 2025 samples. Façades, cladding and glass are estimates |
| 0.12 | Click the towers in [downtown Edmonton](https://chromamaps.github.io/terraform/dev.html?release=1.0.0#53.5445,-113.495,1250,1250,rect) | Eight curated municipal model labels including the arena, JW Marriott, Stantec, EPCOR, Bell Tower, city hall, gallery and museum |
| 0.13 | Try [Walterdale Bridge](https://chromamaps.github.io/terraform/dev.html?release=1.0.0#53.52838,-113.50171,530,530,rect) or MacEwan station in the ICE District frame | Arches require a mapped road span reaching both ends. Overhead wires, platform heights, pedway enclosures and upper decks are illustrative |
| 0.14 | Check a building card or toggle Trees | Single unambiguous parcel point within the outline, plus mapped street trees with estimated crowns. Inventory coverage varies |
| 0.15 | Try [downtown Calgary](https://chromamaps.github.io/terraform/dev.html?release=1.0.0#51.046,-114.063,750,750,rect) | Triangulated city multipatches including The Bow, Brookfield Place and the Central Library area |
| 1.0 | Open a frame outside both pilots | The worker checks projected tile bounds before requesting model data. Optional requests have timeouts. Partial municipal responses do not permanently replace a complete cached site |

## Edmonton landmarks in v2.6

- **Stantec Tower** (`edm-40212-0`): replaces the noisy 666-triangle Delaunay upper roof with a 35-triangle stepped glass parapet crown (`242.9–249.8 m`, matching 2025 lidar) and adds the 125–131 m mechanical sky-break and crown glazing in Realistic view.
- **Edmonton City Hall** (`edm-47670-0`): extends reflective turquoise glazing across all sloped roof planes above 12.5 m with finer framing, refines Tyndall limestone colonnade bays, and keeps Friendship Tower solid limestone with upper belfry louvers.
- **Muttart Conservatory** (`edm-266721-0` / `glass`): aligns the four Realistic pyramids north–south/east–west to match NRCan HRDEM 1 m lidar and the 2019 Edmonton footprint (`25.5 × 17.6 m` N/S, `19.5 × 13.5 m` E/W) with linkways, skylight atrium and steel hip ribs.
- **Commonwealth Stadium** (`commonwealth`): replaces the solid Overture/OSM slab in Realistic view with an illustrative open-air CFL stadium anchored to NRCan HRDEM 1 m lidar (turf field, tiered horseshoe seating, upper grandstands, cantilevered East/West canopies, press box, scoreboard and floodlights). Model view retains the measured footprint.

## Rogers Place in v2.5

In Realistic view, Rogers Place (`edm-28755-1`) replaces the earlier 2025-only roof mesh with a smooth composite shell built on the measured 2019 City of Edmonton footprint (Open Government Licence – Edmonton) using [NRCan HRDEM 1 m](https://open.canada.ca/data/dataset/0fe65119-e96e-4a57-8bfe-9d9245fba06b) (`3_4-mosaic-1m` / `AB-Edmonton-1m`, 2018-05-12, Open Government Licence – Canada) cross-checked against the 2025 Edmonton surface tiles (`ff_028_045/046`, Open Government Licence – Edmonton). Cross-checking removes a ~10,896 m² western roof dropout crater in the 2025 surface while preserving the surveyed 35–44.6 m arena dome and the 19.5–36 m sweep down Ford Hall. The 6.8 m Ford Hall underpass opening follows [OpenStreetMap way 465818888](https://www.openstreetmap.org/way/465818888) (`104 Avenue NW`, `tunnel=building_passage`, ODbL 1.0). Curved stainless-steel cladding, continuous concourse and Winter Garden glazing, and the bridge soffit are architectural estimates and are labelled in the Realistic identification card. Model view retains the untouched 2019 Edmonton solid.

## Edmonton in v1.9

The Realistic view uses four additional material treatments on the existing 2019 City of Edmonton meshes. City Hall uses framed glazing on upper slopes. The gallery has brushed metal bands, the museum has pale masonry panels and Bell Tower has bronze-tinted glazing. These are visual estimates. The viewer preserves the source vertices, and the building card distinguishes estimated finishes from mapped dimensions.

Bridge piers use a spatial index of mapped surface roads and railways to skip obstructed positions. Estimated approaches taper over up to 16 m for roads and 30 m for rail where endpoints match a surface route of the same type. The taper stops at measured elevations or a raised deck. These estimates do not establish actual support locations, clearances, structural feasibility or track grades.

## Expanded downtown coverage in v1.8

Each extraction window now spans 2.6 km east to west and 2.4 km north to south in city coordinates. This adds 1,652 Edmonton and 1,872 Calgary records. The release retains the earlier 1,460 records including their original simplified outlines and roof details. Repacking from scratch can change ring ordering and simplified boundaries. The source editions and survey coverage are unchanged.

The 71 municipal tiles are requested only where they overlap the frame. Up to four tile requests run at once per extraction. Records can contain multiple structures. Counts refer to the municipal files and may differ from visible building totals after merging overlapping sources and applying display budgets.

## Sources and credits

Contains information licensed under the [Open Government Licence – Edmonton](https://data.edmonton.ca/stories/s/Open-Government-Licence-Edmonton/msh8-if28/).

- [Edmonton 3D Buildings](https://data.edmonton.ca/d/78sz-qcfr) uses 2019 LiDAR and outlines. We extracted 2,320 solids and groups from the city geodatabase. Some records combine neighbouring structures. The arena and hotel were separated by connected components. The city geometry takes priority in this area and can predate demolition or construction.
- The [2025 full feature](https://data.edmonton.ca/d/sz3i-y5ze) and [bare earth](https://data.edmonton.ca/d/i85g-8mg6) GeoTIFFs have 20 cm pixels. We paired tiles from the [city grid](https://data.edmonton.ca/d/v59u-75mc) numbered 027–029 in rows 045 and 046, plus 027_043 and 031_043 near the Legislature and Muttart. The stored samples are median-resampled 1 m surface heights above local ground. Trees, mechanical equipment and other objects can influence these samples. They supplement the DSM without replacing terrain or establishing an absolute elevation datum.
- The city [tree inventory](https://data.edmonton.ca/d/eecg-fc54) and [parcel addresses](https://data.edmonton.ca/d/ut27-nrpn) are read for the selected frame, capped at 6,000 results per query. A parcel address does not establish a tenant or entrance. A tree's mapped position and species category guide rendering. Height comes from canopy sampling or an estimate based on trunk diameter.
- Contains information licensed under the [Open Government Licence – City of Calgary](https://data.calgary.ca/stories/s/Open-Calgary-Terms-of-Use/u45n-7awa/). [Calgary 3D Buildings](https://data.calgary.ca/d/cchr-krqg) supplied 2,664 converted multipatch records. January 2023 is the layer edition. Individual capture dates can be earlier.
- [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The separate data/ab/lrt.json extract includes surface Metro and Valley Line sections and platform rings around MacEwan, 102 Street and Churchill. Each retains its way ID. Walterdale uses the endpoints of [way 175326660](https://www.openstreetmap.org/way/175326660). Landmark names were checked against mapped buildings. The model is for visualization only.

## Rebuilding the pilot data

Run from the repository root. Use Python 3 with GDAL including OpenFileGDB, NumPy, SciPy, Shapely 2 and mapbox-earcut. The Python utilities are offline build tools. The browser needs none of these dependencies.

1. Extract Edmonton's 3dBuildings.gdb.zip under /tmp/78sz-qcfr and Calgary's Buildings_3D.gdb.zip under /tmp/cal. Each folder should contain the corresponding .gdb directory.
2. Run the following commands on clean source inputs. The first command reads only the required archive entries and checks their ZIP checksums. It saves about 525 MiB of TIFFs locally.
3. Check the landmark IDs and coordinate bounds again if a city republishes a source. The hard-coded feature IDs are tied to these editions.

~~~sh
python tools/edmonton-download.py /tmp/pilot
python tools/edmonton-surface.py /tmp/pilot
python tools/extract-gdb.py
python tools/pack-buildings.py
python tools/ice-roofs.py
node --test tests/*.mjs
~~~

The extract converts both city coordinate systems into local UTM metres. The packer triangulates exterior faces, stores relative centimetre offsets and simplifies projected outlines for matching. Courtyard holes and small disconnected parts may be lost during conversion. The Realistic roof pass samples within the mapped outline, filters outliers and interpolates between supported samples. Model view keeps the city's original roof profile. Check the two views together before relying on a silhouette.

Future coverage work includes verified newer construction, additional river crossings and LRT stations, and more municipal tiles. The pilot does not provide complete provincial 3D coverage.
