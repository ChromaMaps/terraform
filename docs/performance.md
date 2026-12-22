# Viewer performance and device checks

## Reading the panel

Build a model, orbit it for several seconds, and open **… → Performance**. **Save diagnostics** downloads a local JSON file. Terraform sends no report. The file omits location, search history, feature names, stack traces and raw error text.

- **Terrain** runs from the build command to placement of the final elevation grid. Imagery, trees and city features can finish later.
- **Layers** measures time from the same build command to the first installed map layers. In models over 5 km this is the regional overview. Detailed neighbourhoods, trees and imagery can finish later.
- **Terrain buffers** counts the typed array storage for the primary terrain mesh, including walls, overview and movement indices. Shared buffers count once. The figure excludes textures, buildings, comparison meshes, the worker and driver allocations.
- **Orbit p95** uses the 95th percentile of the most recent 120 consecutive moving frame intervals since the last build. Lower is better. Idle gaps are excluded. A dash indicates no sample. Use at least 60 samples for device comparisons.
- **Triangles and draws** describe the most recently rendered frame. The JSON field `lastOrbit` records building counts during movement in dense scenes. The figures can differ because full detail returns at rest.
- **Geometries and textures** count resources tracked by the 3D renderer. The map and worker have separate allocations. **JS heap** is a coarse browser estimate where supported. It excludes graphics memory and can fluctuate with garbage collection.
- The last 24 event records use milliseconds since page start. A tab can retain one last stage across reloads if session storage works. An unfinished build could mean a refresh or navigation. The panel cannot diagnose an operating system process kill with certainty.

## Rendering choices

The viewer keeps full-resolution terrain and buildings available for identification. When a dense scene moves, it tests 160 m cells against the camera view. Each cell includes the complete bounds of its buildings. Only a change in visible cells requires rewriting the building index buffer. Visible buildings keep their original triangles. Picking, comparison and settled rendering use the original indices.

After two consecutive moving frame intervals over 50 ms, Terraform reduces the moving pixel ratio by up to 25%. Two consecutive intervals above 100 ms allow a reduction of up to 37.5% from the initial moving ratio. The smaller size holds for the rest of the movement. The normal still ratio returns when the view settles. This trades temporary image sharpness for fewer shaded pixels. Movement alone does not invalidate cached shadows. Changes to scene objects, lighting or tree detail still refresh shadows.

## v2.5 Rogers Place measurements

In paired Chromium software WebGL checks at 920 × 680 on Windows, rebuilding Rogers Place (`edm-28755-1`) with dihedral normal smoothing cut arena Realistic triangles from 3,316 to 975 (679 GPU vertices) with no extra draw calls or textures. In the 640 m ICE District scene (57 buildings), building triangles fell from 8,805 to 6,464, sustained moving triangles fell from 67,580 to 65,228 at 22 draw calls, and median orbit frame time over 16 samples moved from 82.0 to 79.5 ms. In the 1,250 m downtown Edmonton scene (283 buildings, 1,267 trees), building triangles fell from 25,264 to 22,923, sustained moving triangles fell from 138,949 to 136,608 at 25 draw calls, and median orbit frame times were 123.0 ms (v2.4) and 129.0 ms (v2.5) within software-rendered run variance. Physical mobile devices remain to be measured.

## v2.4 rendering and measurements

The preview skips shadows. Larger local models can initially draw with the existing motion mesh until layers arrive, interaction starts or a 1.2 second timer expires. Comparison terrain can finish in the background without redrawing the primary scene.

For wide orbits the worker checks an additional terrain index against all original elevation samples. It rejects incomplete grids, spacing over 16 m and vertical differences over 12 m. The renderer also checks the maximum difference after vertical exaggeration against 1.5 framebuffer pixels at the camera target. The apparent difference can be larger nearer the camera. When one framebuffer pixel spans over 0.75 m there, rail sleepers draw their top faces during motion. The full terrain and sleepers return at rest. Buildings use the same triangles throughout.

Two runs per version used Chromium with software WebGL at 920 × 680 in the 1,250 m downtown Edmonton site, alternating the order of v2.3 and v2.4. Each run sampled 16 Realistic orbit frames. With 283 buildings and 1,267 trees, v2.3 submitted 242,615 triangles per sustained moving frame and v2.4 submitted 138,949. Both kept 25,264 building triangles. Median frame times per run were 1,121 and 1,159 ms for v2.3 and 883 and 837 ms for v2.4. These are software-rendered timings. Physical devices will differ. Public data loading varied across runs and the overlap in timings does not support a fixed startup speedup.

## v2.3 measurements

A local Node 24 comparison used nine alternating runs per version on a 1,024 × 1,024 rectangular grid with 2 m cells and no gaps. Each run combined Horn hillshade at 1.5× exaggeration with the base terrain mesh. Median compute time was 543 ms in v2.2 and 235 ms in v2.3. Mesh arrays alone fell from 56.52 to 46.52 MiB before motion indices. The maximum absolute difference across all hillshade samples was zero on this grid. Results vary by machine and terrain.

An Edmonton check with 283 buildings and 1,267 trees in Chromium using software WebGL took 23.4 s in v2.2 and 23.5 s in v2.3 to reach the first local layers. Median frame times over six synthetic orbit samples were 1,247 ms and 1,246 ms respectively. These short checks establish comparable scene content. They do not establish a device-level frame rate or a faster live download.

## Repeatable checks

Serve the repository with range support. Set URL to the working dev.html. The Python tests use Playwright with Chromium on PATH. Run timed profiles alone. Measure on the same hardware with comparable feature counts, zoom, dimensions and browser settings.

```sh
node --test tests/*.mjs
python tests/building-batches.py "$URL"
python tests/viewer-soak.py "$URL" 20
python tests/map-fallback.py "$URL"
python tests/viewer-recovery.py "$URL"
python tests/viewer-profile.py "$URL" downtown ice
```

The soak test rebuilds the same Walterdale frame in one phone-sized browser context. It samples after trees, imagery and comparison data settle, checks elevation equality and compares final resource counts with the third build. A rise above three extra geometries or textures fails the test. A stable count alone cannot rule out memory leaks.

## Physical device matrix

Physical iPhone Safari, Android Chrome and a laptop with integrated graphics remain to be measured. Use the same downtown Edmonton and Walterdale links in the README for each device. Record browser version, device model and orientation separately.

1. Start in a fresh tab. Build, select Realistic, orbit for ten seconds and save the diagnostics.
2. Zoom to street level, pan across several blocks, stop and identify the same building twice. Check the roof stays in place and the same name appears. Repeat in Plan view.
3. Rotate the device, background the tab, return and switch comparison on and off where available. Verify the scene redraws and there are no persistent blanks.
4. Rebuild the same frame repeatedly in that tab. Save reports after builds 3, 10 and 20. Compare settled resource counts, failure events and orbit p95. Investigate sustained growth or lost interactions before raising detail limits.
