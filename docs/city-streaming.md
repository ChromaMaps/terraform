# Nearby city detail in v2.0

Build [central Edmonton](https://chromamaps.github.io/terraform/dev.html?release=2.0.0#53.54592,-113.4968,6000,6000,rect) and select **Zoom to city**. Right-drag to pan and click a building for available names, addresses and height sources. Toggle **Buildings** and **Trees** in **Layers**. Choose **Overview** to return to the regional frame. **2 km detail area** opens the map around the current camera target for a separate build.

## Moving between regions

Zoom in and right-drag, or pan with two fingers on a touchscreen. The desktop arrows move 512 m in geographic grid directions. The plus and minus controls adjust zoom, and Home fits the current frame. With **Layers → Continue at edges** enabled, releasing a pan near the outer 13% of the regional frame can request another frame centred at the camera target. An arrow step beyond the frame also requests the next region. The old model stays on screen while terrain loads. The URL updates, the regional terrain is rebuilt and local buildings can take a few seconds to return. The region is still bounded and each move may use data and recent-site storage.

## How it works

1. A frame over 5 km on either axis starts with regional terrain. Once the final context is ready, approaching a visible span of 1,450 m requests a 1,536 m square around the camera target. Zooming back past 1,900 m clears the detail. The span is estimated at the target, so an oblique view can show ground beyond the loaded square.
2. Centres normally move in 512 m steps. A 340 m margin around each centre reduces swaps when panning back and forth. A 180 ms delay coalesces target changes. Only one request runs at once. Superseded requests may finish but cannot install their results.
3. The worker uses a 4 m working grid for placement and masking. It samples the finer local terrain where available and otherwise interpolates the original regional triangles. It reads nearby building records, roads and water masks, plus the Edmonton relative surface where available. Up to two eligible neighbourhoods are cached in worker memory per regional grid. No city packets are saved to the recent-site store.
4. The viewer estimates vegetation from surface or imagery and uses mapped city trees where available. It translates local positions into the regional grid, releases the old objects and installs one neighbourhood. Hiding both layers, leaving 3D or returning to overview clears the active objects.

Returning to the active area before a pending swap completes cancels the swap and keeps the current objects. The cache favours the two most recently used eligible areas. If loading a replacement fails, the previous area stays visible with a warning and a retry control. A successful swap can still show a change at the loaded boundary.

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
