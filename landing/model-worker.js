// Builds the model's arrays away from the page: first what the opening picture needs, then the Realistic façades.
const ready = import(new URL('model-data.js' + new URL(import.meta.url).search, import.meta.url));
const buffers = o => Object.values(o).flatMap(v => ArrayBuffer.isView(v) ? [v.buffer] : v && typeof v === 'object' && !Array.isArray(v) ? buffers(v) : []);
onmessage = async ({ data: { buf, picture, small } }) => {
  try {
    const { build, facades } = await ready, m = await build(buf, picture, small), front = facades(m.bld), { H, ...arrays } = m;
    postMessage({ model: m }, [...new Set(buffers(arrays))]); postMessage({ front }, buffers(front));
  } catch (e) { postMessage({ error: String(e) }); }
};
