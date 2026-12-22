// The one job for this run, and nothing else, so a run never has to read the whole queue.
//   node automation/next.mjs            print the next job
//   node automation/next.mjs done ID "what changed, in one line"
//   node automation/next.mjs try ID "why it did not work"     (parked after two tries)
//   node automation/next.mjs upgrade    (used when the queue is empty) the pack with the fewest landmarks
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const at = n => new URL(n, import.meta.url), read = n => JSON.parse(readFileSync(at(n)));
const q = read('queue.json'), [cmd, id, note = ''] = process.argv.slice(2), today = new Date().toISOString().slice(0, 10);
const save = () => writeFileSync(at('queue.json'), '{\n "note":' + JSON.stringify(q.note) + ',\n "items":[\n' + q.items.map(i => '  ' + JSON.stringify(i)).join(',\n') + '\n ]\n}\n');
if (cmd === 'done' || cmd === 'try') {
  const i = q.items.find(x => x.id === id); if (!i) { console.error('No such job: ' + id); process.exit(1); }
  if (cmd === 'done') Object.assign(i, { status: 'done', day: today, note: note.slice(0, 200) });
  else { i.tries = (i.tries || 0) + 1; i.note = note.slice(0, 200); i.day = today; if (i.tries >= 2) i.status = 'parked'; }
  save(); console.log(`${id}: ${i.status || 'will be tried again'}`);
} else {
  const open = q.items.filter(i => !i.status), job = cmd !== 'upgrade' && open[0];
  if (!job) {
    const packs = read('../landmarks/packs/index.json').map(p => [p.id, read(`../landmarks/packs/${p.id}.json`).sites.length]).sort((a, b) => a[1] - b[1]);
    console.log(JSON.stringify({ kind: 'upgrade', pack: packs[0]?.[0], landmarks: packs[0]?.[1] }));
  } else {
    const out = { ...job, left: open.length };
    if (job.kind === 'city') {
      const { landmarks } = await import('../building-data.js'), pack = `../landmarks/packs/${job.id.replace(/-2$/, '')}.json`;
      out.pack = job.id.replace(/-2$/, ''); if (existsSync(at(pack))) out.inPack = read(pack).sites.map(s => s.name);
      out.builtInWorldwide = landmarks.map(l => l[1]).join(', ');
    }
    if (job.kind === 'lidar') out.sources = read('sources.json').sources.filter(s => s.country === job.country || s.country === 'Global').map(({ id, name, status, why }) => ({ id, name, status, why }));
    console.log(JSON.stringify(out, null, 1));
  }
}
