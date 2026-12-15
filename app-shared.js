// Terraform shared helpers for the page modules: DOM shortcuts, number format, toast, and the build-worker client.
export const VERSION = '0.6.15';
export const $ = id => document.getElementById(id);
export const fmt = (v, d = 0) => v.toLocaleString('en-CA', { maximumFractionDigits: d, minimumFractionDigits: d });
export const toast = (msg, ms = 3200) => { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), ms); };

// ---------- build worker: coverage, grid, mesh and context run off the main thread ----------
const worker = new Worker('./build-worker.js?v=0.6.15', { type: 'module' });
const jobs = new Map(); let jobId = 0;
export const hooks = { extrasProgress: null };                      // set by the page: progress of the background extras
worker.onmessage = ({ data }) => {
  if (data.extrasProgress) { hooks.extrasProgress?.(data.extrasProgress); return; }
  const job = jobs.get(data.id); if (!job) return;
  if (data.step) { job.onStep?.(...data.step); return; }
  if (data.partial) { job.onPartial?.(data.partial); return; }
  jobs.delete(data.id);
  data.ok ? job.resolve(data.result) : job.reject(new Error(data.error));
};
worker.onerror = e => { console.error('Worker failed', e); for (const j of jobs.values()) j.reject(new Error('The build worker stopped')); jobs.clear(); };
// work(cmd, frame, opts, onStep, onPartial) → Promise of the result
export const work = (cmd, f, opts, onStep, onPartial) => new Promise((resolve, reject) => {
  const id = ++jobId; jobs.set(id, { resolve, reject, onStep, onPartial });
  worker.postMessage({ id, cmd, frame: { ...f }, opts });
});
