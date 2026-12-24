# data

`pipelines.pmtiles.part0`, `.part1` — AER pipelines (Alberta Energy Regulator, Enhanced Pipeline dataset) as one PMTiles archive (built by GeoDesk with tippecanoe: layer `pipelines`, zoom 4–13; fields lic, line, co, st, sub, od, len, from, to, mat, maop, h2s), split into parts under GitHub's 100 MB file limit. `pipelines.json` lists the parts; `chunked-source.js` reads them as one file by HTTP range requests, so a site downloads only its own tiles.

To update: rebuild `pipelines.pmtiles` in GeoDesk, then `split -b 76000000 -d -a 1 pipelines.pmtiles pipelines.pmtiles.part` here and update the sizes in `pipelines.json`. Copy the values of `st` and `sub` from the archive's metadata (`tilestats`) into `filters` there: the page fills its pipeline filters from them. `tests/map-tools.mjs` checks that they match.
