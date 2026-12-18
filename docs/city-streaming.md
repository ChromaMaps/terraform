# Explore a neighbourhood

[Try downtown Edmonton](https://chromamaps.github.io/terraform/dev.html?release=2.5.0&explore=1#53.54592,-113.4968,640,640,rect) or search on **Map** and select **Explore**. This opens a 6 km region. From **3D**, Explore keeps your current model. For a small site, select **Explore nearby** to open the wider region.

1. The square on the mini map shows the detailed area. The dot marks the centre of your view.
2. Tap the mini map or right-drag the scene to move. On a touchscreen, pan with two fingers. Zoom freely. Buildings and roofs stay in place.
3. Select **Load here** to move the detailed area. A dashed square marks the requested area. Click a building to see available names, addresses and heights.
4. Switch to **3D** to hide Explore. **Overview** releases the detailed area. **Map** returns to your original frame.

## How it works

1. Explore opens a single 1,536 m square of detail. A regular 3D build over 5 km on either axis starts with regional terrain. Select **Zoom to city** for the first neighbourhood. Pan, zoom and arrow movements leave the selection unchanged, including at the edge of the region.
2. **Load here** snaps to a 512 m grid and keeps the square within the terrain where possible. To go farther, search for another place in Explore. A 180 ms delay combines rapid requests. Only one neighbourhood request runs at once. Superseded requests cannot install their results.
3. The worker uses a 4 m working grid for placement and masking. It samples the finer local terrain where available and otherwise interpolates the original regional triangles. It reads nearby building records, roads and water masks, plus the Edmonton relative surface where available. Up to two eligible neighbourhoods are cached in worker memory per regional grid. No city packets are saved to the recent-site store.
4. The viewer estimates vegetation from surface or imagery and uses mapped city trees where available. It translates local positions into the regional grid, releases the old objects and installs one neighbourhood. Hiding both layers, switching to Map or returning to overview clears the active objects.

Selecting **Load here** over the active area before a pending swap completes cancels the swap and keeps the current objects. The cache favours the two most recently used eligible areas. If loading a replacement fails, the previous area stays visible with a warning and a retry control. A successful swap can still show a change at the loaded boundary.

The viewer waits up to 450 ms during an ongoing drag before triangulating replacement buildings. Tree colour, estimated canopy variation and selection under the density cap use projected cell coordinates. A tree in the overlap keeps its variation when the grid moves. Changes to coverage, canopy detection and the number of competing trees can still affect which trees appear.

## Local terrain

With **Layers → Local terrain** enabled, nearby buildings or trees can trigger a Mapterhorn zoom 14 or 15 read. The viewer fits up to 1.28 km of local terrain to complete regional cells on a grid of 5 m or finer. A smooth transition over the outer 100 m meets the original elevations. The display reports grid spacing, which can differ from source resolution. Terrain clicks and streamed objects use this blended surface. Regional imagery and hillshade textures retain their original resolution.

A missing tile, incomplete local surface, 4.5 second timeout or intersection with a gap or frame edge leaves the regional surface visible. The toggle affects the loaded area and subsequent requests. Leaving that neighbourhood restores the original triangle indices. The saved elevation array never changes.

## Adaptive regional terrain

At rest in overview, the worker supplies an alternate triangle index when it saves at least 15% of the triangles. Each complete 8 × 8 block of cells within 1 m of a common plane uses a centre fan. Every edge vertex remains shared. Rougher blocks and gaps keep their original triangles. The two surfaces can differ by up to 2 m before vertical exaggeration. The full grid returns below a 2.1 km span and overview simplification resumes above 2.5 km. During movement the existing motion mesh can also apply outside active city detail. Selection, stored elevations and analysis use the original grid.

## Coverage and performance

The viewer uses the existing [building and vegetation sources](data-sources.md), including Edmonton, Calgary and Osaka models where covered. Building heights can be defaults. Tree sizes are estimates. Imagery can miss trees, especially in large frames. A missing mask can suppress vegetation. Partial source coverage and rendering limits mean displayed counts are unsuitable for inventories.

The standard budget allows 2,600 buildings and 4,000 trees. The lightweight budget allows 1,200 buildings and 2,000 trees. An additional geometry cost estimate can reduce building counts, prioritising landmarks and buildings near the neighbourhood centre. Network time, mesh generation and GPU costs vary by site and device.

## Verification

Run `node --test tests/*.mjs` for the offline suite. Serve the repository over HTTP with byte ranges, then run `python tests/city-browser.py http://localhost:8170/dev.html` with Playwright, Chromium and network access. The browser check depends on current Edmonton coverage. It exercises building selection, panning, layer changes, Realistic mode, disposal and exact preservation of regional heights.
