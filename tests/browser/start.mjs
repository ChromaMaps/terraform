// Opens the landing page and the 3D tool in a real browser and fails on any script error or missing piece. No internet:
// libraries come from npm, everything else is refused, and tests/browser/worker.js builds a small made-up site.
//   npm i --no-save three@0.170.0 proj4@2.12.1 maplibre-gl@4.7.1 playwright-core@1.56.1 && node tests/browser/start.mjs
// Uses the installed Chrome, or the browser named in CHROME.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../../', import.meta.url)), npm = join(root, 'node_modules');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer(async (q, a) => {
  try { const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replaceAll('\\', '/'), body = await readFile(join(root, p === '/build-worker.js' ? 'tests/browser/worker.js' : p === '/' ? 'index.html' : p)); a.writeHead(200, { 'content-type': TYPE[extname(p)] || 'application/octet-stream' }); a.end(body); }
  catch { a.writeHead(404); a.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`, js = body => ({ contentType: 'text/javascript', body });
const proj4 = `const module={exports:{}},exports=module.exports;${await readFile(join(npm, 'proj4/dist/proj4-src.js'), 'utf8')}\nexport default module.exports;`;
async function library(route) {
  const u = route.request().url(); let m;
  if (u.startsWith(base) || /^(data|blob):/.test(u)) return route.continue();
  if (m = u.match(/npm\/three@[\d.]+\/([^?]+)/)) return route.fulfill(js(await readFile(join(npm, 'three', m[1]), 'utf8')));
  if (m = u.match(/maplibre-gl@[\d.]+\/([^?]+)/)) return route.fulfill({ contentType: TYPE[extname(m[1])], body: await readFile(join(npm, 'maplibre-gl', m[1]), 'utf8') });
  if (/npm\/proj4@/.test(u)) return route.fulfill(js(proj4));
  if (/npm\/.*\+esm/.test(u)) return route.fulfill(js('export class PMTiles{} export class FileSource{} export class VectorTile{} export default class{}'));
  return route.abort();
}

const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
async function check(name, path, steps, before) {
  const t = Date.now(), errors = [], context = await browser.newContext({ reducedMotion: 'reduce',  viewport: { width: 1200, height: 800 } });
  await context.route('**/*', library);
  const page = await context.newPage(); page.setDefaultTimeout(60000);
  page.on('pageerror', e => errors.push(e.message));
  // Shader mistakes and errors the app catches only reach the console. Refused downloads are expected here.
  page.on('console', m => { if (m.type() === 'error' && !/Failed to fetch|AJAXError|NetworkError/.test(m.text()) && /THREE|[Ss]hader|TypeError|ReferenceError|RangeError|is not (a function|defined)/.test(m.text())) errors.push(m.text().slice(0, 400)); });
  let step = 'opening the page';
  if (before) await page.addInitScript(before);
  try { await page.goto(base + path); await steps(page, s => { step = s; }); await page.waitForTimeout(1000); }
  catch (e) { errors.push(`Stopped at: ${step}. ${e.message.split('\n')[0]}`); }
  await context.close(); if (errors.length) failed++;
  console.log(`${errors.length ? 'FAIL' : 'ok  '} ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)${[...new Set(errors)].slice(0, 6).map(e => `\n     ${e}`).join('')}`);
}
const menu = (page, name) => page.click(`#menus [data-tab=${name}]`), shut = page => page.keyboard.press('Escape');
const expect = (ok, text) => { if (!ok) throw Error(text); };

await check('landing page', 'index.html', async (page, at) => {
  at('drawing the 3D model'); await page.waitForSelector('canvas');
  await page.waitForFunction(() => { const c = document.querySelector('canvas'); return c.width > 100 && c.height > 100; });
  at('building the valley'); await page.waitForFunction(() => window.stageReady && !document.body.classList.contains('failed'));
  at('jumping to a map'); await page.click('[data-go="4"]'); await page.waitForFunction(() => document.querySelector('.say.on h2')?.textContent === 'Flood');
  expect(await page.locator('#groups li').count() === 13, 'the map list is not complete');
  at('scrolling to the end'); await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
});
await check('3D tool', 'dev.html#54.40200,-116.80600,600,600,rect', async (page, at) => {
  at('pressing Build model'); await page.click('#buildBtn');
  await page.evaluate(async () => { const v = document.querySelector('link[href*="styles.css"]').href.split('=')[1]; (await import(`./smooth.js?v=${v}`)).motion.always = true; });   // no graphics card here, and the fades are tested too
  at('building the terrain'); await page.waitForFunction(() => window.terraform?.viewer.model?.mesh);
  at('adding buildings, roads and pipelines'); await page.waitForFunction(() => window.terraform.viewer.model.ctxDone && window.terraform.viewer.model.pipes);
  const m = await page.evaluate(() => { const v = window.terraform.viewer.model; return { buildings: v.ctx.buildings.base.length, drawn: !!v.bld, pipes: v.pipes.groups.size, crossings: v.pipes.cross.map(c => c.kind).sort().join() }; });
  expect(m.buildings === 6 && m.drawn, `expected 6 drawn buildings, got ${JSON.stringify(m)}`);
  expect(m.pipes === 1 && m.crossings === 'road,stream', `expected 1 pipeline with a road and a stream crossing, got ${JSON.stringify(m)}`);
  at('selecting the pipeline'); await menu(page, 'look'); await page.click('[data-view=plan]'); await shut(page); await page.waitForTimeout(1500);
  const c = await page.locator('canvas:visible').last().boundingBox(); await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
  await page.waitForFunction(() => /12345/.test(document.querySelector('#pipeInfo:not(.hidden)')?.textContent || ''), null, { timeout: 10000 });
  await page.click('#pipeClose');
  await menu(page, 'look');
  for (const look of ['realistic', 'hillshade', 'model']) { at(`switching to the ${look} look`); await page.click(`[data-look=${look}]`); await page.waitForTimeout(1500); }
  at('opening the section'); await shut(page); await page.click('#secTog'); await page.waitForTimeout(1500); await page.click('#secClose');
  at('opening every menu'); for (const t of ['light', 'out', 'look']) { await menu(page, t); await page.waitForSelector(`[data-pane=${t}]:visible`); expect(!await page.locator('[data-pane=ground]').isVisible(), `${t} did not take the place of the list`); } await shut(page);
  at('folding the groups of the list'); await page.waitForSelector('[data-pane=ground] [data-map=slope]:visible'); expect(!await page.locator('[data-map=bedrock]').isVisible(), 'Geology starts open'); await page.click('[data-pane=geology] .foldH'); await page.waitForSelector('[data-map=bedrock]:visible'); await page.click('[data-pane=geology] .foldH'); await page.waitForSelector('[data-map=bedrock]', { state: 'hidden' });
  expect(await page.evaluate(() => !performance.getEntriesByType('resource').some(e => /insar/i.test(e.name) && !e.name.includes('.js'))), 'the list fetched a map nobody pressed');
  at('colouring the ground by slope'); await page.click('[data-map=slope]'); await page.waitForSelector('[data-map=slope].on'); await page.waitForSelector('[data-pane=ground] #anaPnl:visible'); await page.waitForSelector('#mapKey:has-text("Slope angle")'); await page.waitForSelector('[data-pane=ground] .foldH:has-text("Slope angle")'); await page.click('[data-map=slope]'); await page.waitForFunction(() => !window.terraform.viewer.maps.shown());
  at('a map that could not be fetched says so'); await page.click('[data-map=insar]'); await page.waitForSelector('[data-map=insar].failed:has-text("Try again")'); expect(await page.evaluate(() => !window.terraform.viewer.maps.shown()), 'a map that failed is marked as on');
  at('maps under the model'); await page.click('[data-wall=both]'); await page.waitForSelector('.big[data-k=meet] canvas'); await page.click('.big[data-k=twi] .tk'); await page.click('.big[data-k=insar] .tk');
  await page.click('.big[data-k=meet] .im'); await page.waitForSelector('#mapKey:has-text("of the ground")'); expect(await page.evaluate(() => window.terraform.viewer.maps.shown() === 'meet' && document.querySelector('#view3d').getBoundingClientRect().bottom < innerHeight - 200), 'the model did not make room for the maps');
  at('changing a map'); await page.click('.big[data-k=twi] .nm'); await page.click('[data-put=slope]'); await page.waitForFunction(() => document.querySelector('.big').dataset.k === 'twi' && document.querySelector('#mapSet').value === 'mine');
  at('all maps'); await page.click('[data-wall=all]'); await page.waitForSelector('.big[data-k=slope].ok'); await page.click('.big[data-k=slope] .im'); await page.waitForFunction(() => document.body.dataset.wall === 'both' && window.terraform.viewer.maps.shown() === 'slope'); await page.click('[data-wall=model]'); await page.click('[data-off]');
  at('comparing with 30 m'); await menu(page, 'look'); await page.click('[data-view=persp]'); await menu(page, 'compare'); await page.waitForSelector('.cut:visible'); await page.click('#cmpBtn'); await page.waitForSelector('.sunpuck:visible');
  at('dropping a file on the model');
  await page.setInputFiles('#ownPick', { name: 'points.csv', mimeType: 'text/csv', buffer: Buffer.from('Depth,Longitude,Site,Latitude\n12,-116.8066,BH-01,54.4012\n4,-116.70,BH-99,54.35\n') });
  await page.waitForSelector('#panel .ownRow:has-text("1 of 2 places")'); await shut(page);
  at('turning north'); await page.click('#compass'); await page.waitForFunction(() => /rotate\((-?0(\.0\d*)?(e-\d+)?|-?\d(\.\d+)?e-\d+)rad\)/.test(document.querySelector('#compass svg').style.transform));
  at('turning the sun'); await page.focus('.sunpuck'); await page.keyboard.press('ArrowRight'); await page.waitForFunction(() => +document.querySelector('#azimuth').value === 325);
  for (const k of ['contours', 'layers']) { at(`pulling apart into ${k}`); if (!(await page.locator('.kind').isVisible())) await menu(page, 'pull'); await page.waitForSelector('.kind:visible'); await page.click(`[data-kind=${k}]`); await page.waitForTimeout(1500); }
  at('putting it back together'); await page.click('#pullTog'); await page.waitForSelector('.sunpuck:visible');
  at('sinking the buildings and raising them again'); await page.waitForTimeout(2500); await shut(page);
  const flip = on => page.evaluate(on => { const c = document.querySelector('[data-layer=buildings]'); c.checked = on; c.onchange(); }, on);
  await flip(false); await page.waitForFunction(() => !window.terraform.viewer.model.bld.visible); await flip(true); await page.waitForFunction(() => window.terraform.viewer.model.bld.visible);
  at('painting a layer in the background'); await page.evaluate(() => document.querySelector('input[data-layer=water]').click()); await page.waitForFunction(() => window.terraform.viewer.model.mesh.material.map?.isDataTexture && !document.querySelector('.veil')); await page.evaluate(() => document.querySelector('input[data-layer=water]').click()); await page.waitForTimeout(3000);
  at('dissolving between looks'); await menu(page, 'look'); await page.click('[data-look=hillshade]'); await page.waitForSelector('.veil', { state: 'attached' }); await page.waitForFunction(() => window.terraform.viewer.getViewState().look === 'hillshade' && !document.querySelector('.veil'));
  at('pressing two looks at once'); await page.evaluate(() => { document.querySelector('[data-look=model]').click(); document.querySelector('[data-look=realistic]').click(); document.querySelector('[data-look=model]').click(); }); await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.terraform.viewer.getViewState().look === 'model' && document.querySelector('[data-look=model]').classList.contains('on')), 'the last look pressed did not win');
  at('every layer off and on'); const lines = on => page.waitForFunction(async on => { const v = document.querySelector('link[href*="map-tools.js"]').href; return (await import(v)).pipes.visible === on && document.querySelector('.pipeOptions [name=visible]').checked === on; }, on, { timeout: 15000 });
  await page.click('#layersAllOff'); await lines(false); await page.waitForFunction(() => !/ on$/.test(document.querySelector('[data-pane=built] .foldH em').textContent)); await page.click('#layersAllOn'); await lines(true); await page.click('[data-layer=labels]');
  at('side by side with colour by change'); await page.evaluate(() => { document.querySelector('#cmpBtn').click(); document.querySelector('[data-look=change]').click(); }); await page.waitForFunction(() => window.terraform.viewer.getViewState().look === 'change' && window.terraform.viewer.model.mesh.material.clippingPlanes?.length === 1);
  await page.evaluate(() => { document.querySelector('[data-look=change]').click(); document.querySelector('#cmpBtn').click(); }); await page.waitForFunction(() => window.terraform.viewer.getViewState().look !== 'change' && !window.terraform.viewer.model.mesh.material.clippingPlanes);
  at('switches a view leaves out'); const grey = (k, on) => page.waitForFunction(([k, on]) => document.querySelector(k).disabled === on, [k, on]), press = q => page.evaluate(q => document.querySelector(q).click(), q);
  await press('[data-view=plan]'); await grey('[data-layer=trees]', true); await grey('[data-layer=water]', false); await press('[data-view=persp]'); await grey('[data-layer=trees]', false);
  at('a second press turns it off'); await shut(page); for (const [t, b] of [['pull', '#pullTog'], ['compare', '#cmpBtn']]) { await press(`#menus [data-tab=${t}]`); await page.waitForFunction(b => document.querySelector(b).classList.contains('on'), b); await press(`#menus [data-tab=${t}]`); await page.waitForFunction(b => !document.querySelector(b).classList.contains('on') && document.querySelector('#panel').dataset.open === 'list', b); }
  await grey('[data-layer=trees]', false); await page.waitForTimeout(2500);
  at('turning the model by hand'); await shut(page); await page.mouse.move(c.x + c.width * .6, c.y + c.height * .5); await page.mouse.down(); await page.mouse.move(c.x + c.width * .7, c.y + c.height * .5, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(800);
  at('building again with a map on'); await page.click('[data-map=slope]'); await page.waitForSelector('[data-map=slope].on'); await page.evaluate(() => { window.first = window.terraform.viewer.model; }); await page.click('#stat [data-mode=map]'); await page.click('#buildBtn'); await page.waitForFunction(() => window.terraform.viewer.model !== window.first && window.terraform.viewer.model?.ctxDone);
  expect(await page.evaluate(() => !window.terraform.viewer.maps.shown() && !document.querySelector('.kit') && window.terraform.viewer.maps.model === window.terraform.viewer.model), 'the menus still show the first model');
  expect(await page.evaluate(() => { const v = window.terraform.viewer.getViewState(); return Math.abs(v.tx) < 400 && Math.abs(v.tz) < 400 && Number.isFinite(v.px); }), 'the view left the model');
  at("another site's link in the same tab"); await page.evaluate(() => { location.hash = '#54.41000,-116.80600,900,900,rect'; }); await page.waitForFunction(() => !document.body.classList.contains('mode3d') && document.querySelector('#wNum').value === '900');
});
// The map gets its style a moment after the page is up. Ground can be pressed and a file added before that.
// Edmonton lies near the line between two UTM zones. Dragging across updates the zone while the map stays true-north (0°).
await check('Dragging the frame over a zone line', 'dev.html#53.54000,-113.99500,3000,3000,rect', async (page, at) => {
  at('waiting for the frame'); await page.waitForSelector('.frameBox .rim[d]', { state: 'attached' }); await page.waitForTimeout(1500);
  const c = await page.locator('.centre').boundingBox(), x = c.x + 90, y = c.y + 90;
  at('dragging'); await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 12; i++) { await page.mouse.move(x - i * 15, y); await page.waitForTimeout(30); }
  await page.mouse.up(); await page.waitForTimeout(500);
  at('checking'); expect(/11N/.test(await page.textContent('#utm')), 'the frame did not cross into zone 11');
});
await check('Ground and a file before the map is ready', 'dev.html#54.40200,-116.80600,600,600,rect', async (page, at) => {
  at('pressing Ground early'); await page.waitForFunction(() => window.early, null, { polling: 50 });
  await page.setInputFiles('#ownPick', { name: 'points.csv', mimeType: 'text/csv', buffer: Buffer.from('Longitude,Site,Latitude\n-116.8066,BH-01,54.4012\n') });
  at('listing the file'); await page.waitForFunction(() => /points/.test(document.body.textContent), null, { polling: 100 });
  expect(await page.evaluate(() => document.querySelector('[data-peek=ground]').classList.contains('on')), 'Ground is not marked as on'); await page.waitForTimeout(4000);
  at('asking for the UTM zone'); await page.setInputFiles('#ownPick', { name: 'far.csv', mimeType: 'text/csv', buffer: Buffer.from('Site,Easting,Northing\nA,300000,5500000\n') });
  await page.waitForSelector('#askZone:visible'); await page.click('#askZoneList button:nth-child(3)'); await page.waitForFunction(() => /zone 12/.test(document.querySelector('#toast').textContent), null, { polling: 100 });
}, () => {
  const raf = window.requestAnimationFrame.bind(window), t0 = Date.now(); window.requestAnimationFrame = f => Date.now() - t0 < 4000 ? setTimeout(() => raf(f), 1500) : raf(f);
  const t = setInterval(() => { const b = document.querySelector('[data-peek=ground]'); if (b?.onclick) { clearInterval(t); b.click(); window.early = true; } }, 5);
});
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
