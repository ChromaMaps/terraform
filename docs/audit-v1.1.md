# Terraform v1.1 performance and reliability audit

## Code inventory

Keep a single repository. The viewer, page, worker and data formats change together. Smaller modules give reviewers narrower diffs and isolate geometry tests from browser setup.

| Physical lines | v1.0.0 (42397cf) | v1.1.0 |
| --- | ---: | ---: |
| Application | 6,305 | 6,606 |
| Tests | 607 | 838 |
| Data tools and benchmarks | 339 | 339 |
| Total | 7,251 | 7,783 |

Counted with `wc -l`, including comments and blank lines. Application includes root JS, CSS and HTML except the generated two-line ab-index.js. Tests include MJS, HTML and Python. Tools include tracked scripts. Excludes documentation, data packs and remote dependencies.

| Review area | Entry point | Change |
| --- | --- | --- |
| Build and navigation | app.js | Moved page logic out of dev.html, which shrank from 745 to 217 lines |
| Rendering | viewer3d.js | Reduced from 2,002 to 1,538 lines. Owns scene state, controls and rendering |
| Geometry | terrain-mesh.js, building-mesh.js, bridge-mesh.js, landmark-mesh.js | Separate terrain topology, structures, spans and landmark construction |
| Vegetation and surfaces | tree-placement.js, terrain-paint.js | Yield during canopy scans and group polygon rings in one pass |
| File access | request-cache.js, read-range.js | Bound request retention, evict failed promises and stream partial reads |
| Rendering limits | render-budget.js | Select backing resolution and temporary terrain connectivity |

## What changed and how to check it

1. **Slow camera movement.** Rendering the entire grid while dragging dominated test frames. During orbit the viewer draws fewer terrain triangles and simpler trees at a lower pixel density. The temporary mesh skips coarse cells containing missing elevations. At rest the full mesh returns within the device pixel budget. Comparison stays detailed. Reduced detail can briefly open small gaps along irregular boundaries.
2. **Memory pressure.** Limit display and overlay sizes, create some textures on first use, clean up replaced resources and cancel obsolete imagery. Comparison grids share UVs and only share indices for identical missing-cell masks. At 2,048 × 2,048 with complete coverage this avoids about 128 MiB of typed arrays per comparison (8 bytes per vertex plus 24 per quad). This is a size calculation, not a measured peak memory reduction.
3. **Stalled builds.** Full terrain can finish ahead of a slow preview. Failed workers reject outstanding requests and restart on the next request. Range reads stop after the requested bytes, even on full-file HTTP 200 responses. Servers ignoring Range still transfer the prefix. Some downloads can still be slow.
4. **Graphics failures.** Pause rendering on context loss and redraw on restoration. The browser must grant restoration. Rebuilding after a failure and toggling layer and view modes are covered by the browser checks.
5. **Repeated CPU work.** Bridge interpolation uses a forward pass. Surface painting preserves courtyard rings without scanning the whole collection per polygon. Tree placement yields to input and checks for stale work.

## Edmonton measurements

Development A/B against 42397cf, prior to the final comparison-buffer optimization. Realistic view, Chromium with software WebGL (SwiftShader), 920 × 680 CSS pixels, device scale 1. Each run used a fresh browser context. Synthetic orbit sampled six movements with a frame wait and GL finish. Median of the last five rounded intervals. Triangle counts cover submitted GL triangles including instancing. Moving canvas width changed from 920 to 736 pixels. Both builds produced the same grid dimensions, building totals and tree counts per site.

| Site | Grid | Moving triangles before → after | Median interval before → after | Reduction | Build to building context before → after |
| --- | --- | ---: | ---: | ---: | ---: |
| Walterdale | 530² | 683,298 → 103,950 | 2,508 → 567 ms | 77% | 29.79 → 20.66 s |
| ICE District | 640² | 1,002,433 → 171,741 | 4,371 → 909 ms | 79% | 25.93 → 16.66 s |
| Downtown Edmonton | 625² | 1,007,058 → 314,834 | 3,496 → 1,230 ms | 65% | 25.05 → 20.66 s |

One cold run per site and version. Network and server load affect build times. The context timer ends when building data is present and excludes some later work. Software rendering still lags, especially downtown. Measure on target devices before setting frame-rate targets. These samples cannot establish production crash rates.

## Reproduce

Serve the checkout over HTTP with byte-range support. Browser scripts require Python Playwright, Chromium on PATH and access to the public data providers. Point URL at the served dev.html. Use Node 22 or newer for module tests.

```sh
node --test tests/*.mjs
URL=http://localhost:8099/dev.html
python tests/viewer-profile.py "$URL" walterdale ice downtown
python tests/viewer-recovery.py "$URL"
python tests/realistic-browser.py "$URL" walterdale ice usj paris
```

Run profiles separately from other browser tests. The recovery check emulates a 390 × 844 viewport at 2× scale, switches materials, checks comparison when available, forces WebGL loss and restoration, rebuilds and checks elevation values. The automated suite covers selected scenes and failure modes.

## Next release priorities

1. Profile physical iOS, Android and integrated desktop GPUs. Repeat cold and cached builds, measure 95th-percentile interaction latency, then track memory over 20 rebuilds and multiple comparison surveys. Browser emulation cannot establish mobile thermal or memory limits.
2. Profile the remaining downtown building and road draws. Evaluate spatial batches and distance-based building detail with settled screenshots and picking checks. Keep measured roof geometry at rest.
3. Split controls and picking out of viewer3d.js, then split provider adapters from context-core.js. Add deterministic offline fixtures for missing providers. Keep live-source timing tests separate from merge checks so an outage cannot masquerade as a code regression.
