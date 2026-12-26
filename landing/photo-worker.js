// Aerial photo for the Realistic look: Esri World Imagery tiles, turned onto the model's own grid, off the main thread.
// Corners of the model in web mercator metres (north-west, north-east, south-west), from terrain-core.js fromUTM.
const NW = [-12636621.788, 7084390.959], NE = [-12631788.011, 7084560.772], SW = [-12636500.814, 7080959.716], SE = [-12631669.119, 7081129.343];
const R = 20037508.342789244, W = 2048, H = Math.round(W * 2040 / 2880);
onmessage = async ({ data: { zoom } }) => {
  try {
    const size = 2 * R / 2 ** zoom, cv = new OffscreenCanvas(W, H), c = cv.getContext('2d', { willReadFrequently: false });
    if (!c) throw new Error('no 2d context');
    // mercator to picture: x = a*mx + b*my + e, y = ...
    const ux = (NE[0] - NW[0]) / W, uy = (NE[1] - NW[1]) / W, vx = (SW[0] - NW[0]) / H, vy = (SW[1] - NW[1]) / H, det = ux * vy - uy * vx;
    const at = (mx, my) => { const dx = mx - NW[0], dy = my - NW[1]; return [(dx * vy - dy * vx) / det, (dy * ux - dx * uy) / det]; };
    const xs = [NW, NE, SW, SE].map(p => p[0]), ys = [NW, NE, SW, SE].map(p => p[1]);
    const tx0 = Math.floor((Math.min(...xs) + R) / size), tx1 = Math.floor((Math.max(...xs) + R) / size), ty0 = Math.floor((R - Math.max(...ys)) / size), ty1 = Math.floor((R - Math.min(...ys)) / size), jobs = [];
    for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) jobs.push((async () => {
      const r = await fetch(`https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${y}/${x}`, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('imagery ' + r.status);
      const im = await createImageBitmap(await r.blob()), mx = x * size - R, my = R - y * size, p = at(mx, my), q = at(mx + size, my), s = at(mx, my - size), n = 256;
      c.setTransform((q[0] - p[0]) / n, (q[1] - p[1]) / n, (s[0] - p[0]) / n, (s[1] - p[1]) / n, p[0], p[1]); c.drawImage(im, 0, 0, n + .6, n + .6); im.close();
    })());
    await Promise.all(jobs);
    const sw = 480, sh = 340, small = new OffscreenCanvas(sw, sh).getContext('2d'); small.drawImage(cv, 0, 0, sw, sh);
    const roofs = small.getImageData(0, 0, sw, sh).data, image = cv.transferToImageBitmap();
    postMessage({ image, roofs, sw, sh }, [image, roofs.buffer]);
  } catch (e) { postMessage({ error: String(e) }); }
};
