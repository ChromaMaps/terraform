// Terraform shared helpers for the page modules: DOM shortcuts, number format, toast, and the build-worker client.
export const VERSION = '5.58.0';
export const $ = id => document.getElementById(id);
const formats = [];   // one per number of decimals: making one is slow, and a drag needs several at every step
export const fmt = (v, d = 0) => (formats[d] ??= new Intl.NumberFormat('en-CA', { maximumFractionDigits: d, minimumFractionDigits: d })).format(v);
export const toast = (msg, ms = 3200) => { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), ms); };

// ---------- build worker: coverage, grid, mesh and context run off the main thread ----------
let worker;
const jobs = new Map(); let jobId = 0;
export const hooks = { extrasProgress: null };                      // set by the page: progress of the background extras
function createWorker() {
  const current=new Worker('./build-worker.js?v=5.58.0',{type:'module'});
  current.onmessage = ({ data }) => {
    if (data.extrasProgress) { hooks.extrasProgress?.(data.extrasProgress); return; }
    const job = jobs.get(data.id); if (!job) return;
    if (data.step) { job.onStep?.(...data.step); return; }
    if (data.partial) { job.onPartial?.(data.partial); return; }
    jobs.delete(data.id);
    data.ok ? job.resolve(data.result) : job.reject(new Error(data.error));
  };
  current.onerror=current.onmessageerror=e=>{
    if(current!==worker) return;
    hooks.workerFailed?.();
    current.terminate();
    worker=null;
    console.error('Worker failed',e);
    for(const j of jobs.values()) j.reject(new Error('Build worker stopped. Rebuild to retry.'));
    jobs.clear();
  };
  return current;
}
// work(cmd, frame, opts, onStep, onPartial) → Promise of the result
export const work = (cmd, f, opts, onStep, onPartial) => new Promise((resolve, reject) => {
  worker ??= createWorker();
  const id = ++jobId; jobs.set(id, { resolve, reject, onStep, onPartial });
  try { worker.postMessage({ id, cmd, frame: { ...f }, opts }); }
  catch(err) { jobs.delete(id); reject(err); }
});
