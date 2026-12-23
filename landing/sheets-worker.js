// Cuts contour sheets off the main thread, so scrolling never waits for them.
const ready = import(new URL('../contour-stack.js' + new URL(import.meta.url).search, import.meta.url));
let g = null;
onmessage = async ({ data }) => {
  if (data.g) { g = data.g; return; }
  const c = (await ready).contourSheets(g, { interval: data.iv, maxCells: data.maxCells, maxSheets: 40 });
  postMessage({ iv: data.iv, c }, [c.field.h.buffer, ...c.sheets.flatMap(s => [s.pos.buffer, s.nor.buffer, s.lines.buffer])]);
};
