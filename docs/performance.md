# Viewer performance and device checks

## Reading the panel

Build a model, orbit it for several seconds, and open **… → Performance**. **Save diagnostics** downloads a local JSON file. Terraform sends no report. The file omits location, search history, feature names, stack traces and raw error text.

- **Terrain** runs from the build command to placement of the final elevation grid. Imagery, trees and city features can finish later.
- **Orbit p95** uses the 95th percentile of the most recent 120 consecutive moving frame intervals since the last build. Lower is better. Idle gaps are excluded. A dash indicates no sample. Use at least 60 samples for device comparisons.
- **Triangles and draws** describe the most recently rendered frame. The JSON field `lastOrbit` records building counts during movement in dense scenes. The figures can differ because full detail returns at rest.
- **Geometries and textures** count resources tracked by the 3D renderer. The map and worker have separate allocations. **JS heap** is a coarse browser estimate where supported. It excludes graphics memory and can fluctuate with garbage collection.
- The last 24 event records use milliseconds since page start. A tab can retain one last stage across reloads if session storage works. An unfinished build could mean a refresh or navigation. The panel cannot diagnose an operating system process kill with certainty.

## Rendering choices

The viewer keeps full-resolution terrain and buildings available for identification. When a dense scene moves, it tests 160 m cells against the camera view. Each cell includes the complete bounds of its buildings. Only a change in visible cells requires rewriting the building index buffer. Visible buildings keep their original triangles. Picking, comparison and settled rendering use the original indices.

After two consecutive moving frame intervals over 50 ms, Terraform reduces the moving pixel ratio by up to 25% for the rest of that movement. The normal still ratio returns when the view settles. This trades temporary image sharpness for fewer shaded pixels. Movement alone does not invalidate cached shadows. Changes to scene objects, lighting or tree detail still refresh shadows.

## Repeatable checks

Serve the repository with range support. Set URL to the working dev.html. The Python tests use Playwright with Chromium on PATH. Run timed profiles alone. Measure on the same hardware with comparable feature counts, zoom, dimensions and browser settings.

```sh
node --test tests/*.mjs
python tests/building-batches.py "$URL"
python tests/viewer-soak.py "$URL" 20
python tests/viewer-recovery.py "$URL"
python tests/viewer-profile.py "$URL" downtown ice
```

The soak test rebuilds the same Walterdale frame in one phone-sized browser context. It samples after trees, imagery and comparison data settle, checks elevation equality and compares final resource counts with the third build. A rise above three extra geometries or textures fails the test. A stable count alone cannot rule out memory leaks.

## Physical device matrix

Physical iPhone Safari, Android Chrome and a laptop with integrated graphics remain to be measured. Use the same downtown Edmonton and Walterdale links in the README for each device. Record browser version, device model and orientation separately.

1. Start in a fresh tab. Build, select Realistic, orbit for ten seconds and save the diagnostics.
2. Zoom to street level, pan across several blocks, stop and identify the same building twice. Check the detailed roof returns and the same name appears. Repeat in Plan view.
3. Rotate the device, background the tab, return and switch comparison on and off where available. Verify the scene redraws and there are no persistent blanks.
4. Rebuild the same frame repeatedly in that tab. Save reports after builds 3, 10 and 20. Compare settled resource counts, failure events and orbit p95. Investigate sustained growth or lost interactions before raising detail limits.
