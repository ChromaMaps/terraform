// Paints roads, water, rails and land use into the ground's picture, away from the page, so a layer switch never holds the
// view. The picture goes back in strips: the page hands one a frame to the graphics card (see paintAway in viewer3d.js).
import { paintLayers } from './terrain-paint.js?v=5.51.3';

const kept = new Map();                                              // the site's lines and ponds, sent once
onmessage = async ({ data: d }) => {
  if (d.site) { kept.clear(); kept.set(d.id, d.site); return; }
  const { id, job, W, H, width, depth, base, show, pipes, strips, premultiply } = d, site = kept.get(id);
  if (!site) { postMessage({ job, error: 'stale site' }); return; }
  try {
    const cv = new OffscreenCanvas(W, H), c = cv.getContext('2d', { willReadFrequently: true });
    if (base) { c.fillStyle = base; c.fillRect(0, 0, W, H); }
    if (show.water && site.ponds) {
      const { mask, nx, ny } = site.ponds, p = new OffscreenCanvas(nx, ny), x = p.getContext('2d'), im = x.createImageData(nx, ny);
      for (let k = 0; k < mask.length; k++) if (mask[k]) { im.data[4 * k] = 0x8f; im.data[4 * k + 1] = 0xc2; im.data[4 * k + 2] = 0xe4; im.data[4 * k + 3] = 255; }
      x.putImageData(im, 0, 0); c.drawImage(p, 0, 0, W, H);
    }
    c.setTransform(W / width, 0, 0, H / depth, W / 2, H / 2);
    paintLayers(c, show, { ...site.lines, shown: pipes });
    // Row 0 of a texture is its lower edge, so each strip is turned over and counted from below.
    for (let n = 0; n < strips; n++) {
      const y0 = Math.floor(n * H / strips), y1 = Math.floor((n + 1) * H / strips);
      const bitmap = await createImageBitmap(cv, 0, y0, W, y1 - y0, { imageOrientation: 'flipY', premultiplyAlpha: premultiply ? 'premultiply' : 'none', colorSpaceConversion: 'none' });
      postMessage({ job, bitmap, y: H - y1, last: n === strips - 1 }, [bitmap]);
    }
  } catch (e) { postMessage({ job, error: String(e) }); }
};
