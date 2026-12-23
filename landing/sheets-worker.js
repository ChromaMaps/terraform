// Cuts contour sheets off the main thread, so scrolling never waits for them.
import { contourSheets } from '../contour-stack.js';
let g = null;
onmessage = ({ data }) => {
  if (data.g) { g = data.g; return; }
  const c = contourSheets(g, { interval: data.iv, maxCells: data.maxCells, maxSheets: 40 });
  postMessage({ iv: data.iv, c }, [c.field.h.buffer, ...c.sheets.flatMap(s => [s.pos.buffer, s.nor.buffer, s.lines.buffer])]);
};
