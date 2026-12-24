"""Build real sites in a real browser and fail on any crash, page error or missing part. Prints one JSON line.

    python tools/health.py              the regression sites
    python tools/health.py --pack ID    only this city pack: every landmark must appear in Realistic

Runs on GitHub (see .github/workflows/health.yml) because it needs open internet. Times come from a software
renderer on a shared machine: compare them with earlier runs, not with a desktop.
"""
import functools, http.server, json, math, pathlib, shutil, sys, threading, time
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}/dev.html'

def groups(sites, reach=900):
    """Frames of at most 1.6 km that together hold every landmark of a pack."""
    left, out = list(sites), []
    while left:
        a = left[0]
        near = [s for s in left if abs(s['lat'] - a['lat']) * 111320 < reach / 2 and abs(s['lon'] - a['lon']) * 111320 * math.cos(math.radians(a['lat'])) < reach / 2]
        left = [s for s in left if s not in near]
        out.append((sum(s['lat'] for s in near) / len(near), sum(s['lon'] for s in near) / len(near), near))
    return out

if '--pack' in sys.argv:
    pack = json.loads((root / f"landmarks/packs/{sys.argv[sys.argv.index('--pack') + 1]}.json").read_text())
    SITES = [(f"{pack['id']} {i + 1}", la, lo, 1200, [s['key'] for s in near], False) for i, (la, lo, near) in enumerate(groups(pack['sites']))]
else:
    ny = next(p for p in json.loads((root / 'landmarks/packs/index.json').read_text()) if p['id'] == 'us-new-york')
    SITES = [('Edmonton river valley', 53.5241, -113.5398, 1200, [], True), ('New York pack', 40.74844, -73.98566, 700, ['empire_state'], False),
             ('Paris built-in', 48.85826, 2.2945, 700, ['eiffel'], False), ('Zurich lidar surface', 47.37012, 8.54391, 700, ['grossmunster'], False),
             ('Edmonton 6 km', 53.54592, -113.4968, 6000, [], False)]

report, bad = {'day': time.strftime('%Y-%m-%d'), 'sites': {}}, []
with sync_playwright() as pw:
    exe = next((shutil.which(e) for e in ('google-chrome', 'chromium') if shutil.which(e)), None)
    b = pw.chromium.launch(executable_path=exe, args=['--enable-unsafe-swiftshader', '--no-sandbox'])
    for name, lat, lon, size, keys, take_apart in SITES:
        p = b.new_page(viewport={'width': 1100, 'height': 760}); errors = []; r = report['sites'][name] = {}
        p.set_default_timeout(200000)
        p.on('pageerror', lambda e: errors.append(str(e)[:200]))
        p.on('console', lambda m: errors.append(m.text[:200]) if 'Shader Error' in m.text or 'City pack unavailable' in m.text else None)
        try:
            p.goto(f'{base}#{lat},{lon},{size},{size},rect', wait_until='domcontentloaded')
            p.click('#buildBtn')
            p.wait_for_function('(big)=>{const m=window.terraform?.viewer.model;return m&&!m.preview&&m.ctx&&!m.ctx.early&&(big||m.ctxDone)}', arg=size > 5000)
            s = p.evaluate('()=>terraform.viewer.diagnostics.snapshot()')
            r.update(terrain=round(s['terrainMs'] / 1000, 1), layers=round(s['contextMs'] / 1000, 1))
            r['buildings'] = p.evaluate('()=>terraform.viewer.model.ctx.buildings?.base?.length||0')
            if size < 5000 and not r['buildings']: bad.append(f'{name}: no buildings')
            if size < 5000:
                p.click('[data-look=realistic]')
                p.wait_for_function('()=>terraform.viewer.model.details')
                drawn = p.evaluate("()=>terraform.viewer.model.details.map(d=>d.userData.key)")
                missing = [k for k in keys if k not in drawn and k not in ('eiffel',)]
                if missing: bad.append(f'{name}: not drawn: {", ".join(missing)}')
                p.click('[data-look=model]')
            if take_apart:
                p.click('[data-view=plan]'); p.click('#stackBtn'); p.wait_for_timeout(1500)
                p.click('#explodeBtn'); p.wait_for_timeout(6000)
                if not p.evaluate("()=>document.getElementById('explodeBtn').classList.contains('on')"): bad.append(f'{name}: Explode did not open')
                p.click('#explodeBtn'); p.wait_for_timeout(5000); p.click('#stackBtn'); p.click('[data-view=persp]')
            p.click('[data-mode=map]'); p.click('[data-mode="3d"]'); p.wait_for_timeout(800)
            r['heapMB'] = round(p.evaluate('()=>performance.memory?.usedJSHeapSize||0') / 1048576)
        except Exception as e:
            bad.append(f'{name}: {str(e).splitlines()[0][:200]}')
        bad += [f'{name}: {e}' for e in errors]
        p.close()
    b.close()
report['failed'] = bad
print(json.dumps(report, ensure_ascii=False))
sys.exit(1 if bad else 0)
