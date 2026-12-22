"""Draw the landmarks of a city pack to one small picture, so a person or Claude can check the shapes.

    npm i --no-save three@0.170.0
    python tools/landmark-shot.py us-new-york [key] [--out sheet.jpg]

Each landmark gets two views: from the south-east at an angle, and from the south at eye level. The red pole is 100 m
tall (10 m for landmarks under 40 m) and the ground square is 200 m (40 m). North is up the page in the angled view.
"""
import functools, http.server, json, pathlib, sys, threading, shutil
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
args = sys.argv[1:]
out = args[args.index('--out') + 1] if '--out' in args else 'landmark-sheet.jpg'
args = [a for i, a in enumerate(args) if a != '--out' and (i == 0 or args[i - 1] != '--out')]
pack = json.loads((root / f'landmarks/packs/{args[0]}.json').read_text())
sites = [s for s in pack['sites'] if len(args) < 2 or s['key'] == args[1]]

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/'
W, H = 420, 380
PAGE = f'''<!doctype html><meta charset="utf-8"><script type="importmap">{{"imports":{{"three":"{url}node_modules/three/build/three.module.js","three/addons/":"{url}node_modules/three/examples/jsm/"}}}}</script>
<style>body{{margin:0;background:#e8eef0;font:13px system-ui;display:grid;grid-template-columns:repeat(2,{W}px);width:{W*2}px}}canvas{{display:block}}p{{grid-column:1/3;margin:0;padding:5px 9px;background:#102832;color:#fff}}</style>
<script type="module">
import * as THREE from 'three';
import {{ build }} from '{url}landmarks/packs/{pack['id']}.js';
const r = new THREE.WebGLRenderer({{ antialias: true, preserveDrawingBuffer: true }}); r.setSize({W}, {H}); r.shadowMap.enabled = true;
for (const s of {json.dumps(sites)}) {{
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xe8eef0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9a90, 1.6)); const g = new THREE.Group(); scene.add(g); let tris = 0;
  const add = (geo, x, y, z, color, m) => {{ const o = new THREE.Mesh(geo.translate(x, y, z), new THREE.MeshStandardMaterial({{ color, roughness: m?.r ?? .5, metalness: m?.m ?? 0 }})); o.castShadow = o.receiveShadow = true; g.add(o); tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3; }};
  const extra = []; const ok = build(s.key, add, extra); extra.forEach(o => g.add(o));
  const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), R = Math.max(10, b.getBoundingSphere(new THREE.Sphere()).radius), small = s.height < 40;
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.4); sun.position.set(c.x - R * 1.4, R * 2.2, c.z + R * 1.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, {{ left: -R * 1.6, right: R * 1.6, top: R * 1.6, bottom: -R * 1.6, far: R * 7 }}); sun.shadow.normalBias = R * .004; sun.target.position.copy(c); scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(small ? 40 : 200, small ? 40 : 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({{ color: 0xc4cbbd }})); ground.position.y = -.05; ground.receiveShadow = true; scene.add(ground);
  const ph = small ? 10 : 100, pole = new THREE.Mesh(new THREE.CylinderGeometry(R * .008, R * .008, ph), new THREE.MeshBasicMaterial({{ color: 0xd03020 }})); pole.position.set(b.max.x + R * .12, ph / 2, c.z); scene.add(pole);
  const cam = new THREE.PerspectiveCamera(28, {W} / {H}, R * .02, R * 20), p = document.createElement('p'), sz = b.getSize(new THREE.Vector3());
  p.textContent = `${{s.name}} · ${{ok ? '' : 'NOT DRAWN · '}}${{sz.x.toFixed(0)}} × ${{sz.z.toFixed(0)}} m, top ${{b.max.y.toFixed(1)}} m (listed ${{s.height}}) · ${{Math.round(tris).toLocaleString()}} triangles`; document.body.append(p);
  for (const d of [[.75, .62, 1], [0, .06, 1.2]]) {{
    cam.position.copy(c).addScaledVector(new THREE.Vector3(...d).normalize(), R * 4.5); cam.lookAt(c); r.render(scene, cam);
    const cv = document.createElement('canvas'); cv.width = {W}; cv.height = {H}; cv.getContext('2d').drawImage(r.domElement, 0, 0, {W}, {H}); document.body.append(cv);
  }}
}}
window.done = true;
</script>'''
with sync_playwright() as pw:
    exe = next((e for e in ('google-chrome', 'chromium') if shutil.which(e)), None)
    b = pw.chromium.launch(executable_path=shutil.which(exe) if exe else None, args=['--enable-unsafe-swiftshader', '--no-sandbox'])
    p = b.new_page(viewport={'width': W * 2, 'height': 400}); errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.route('**/sheet.html', lambda r: r.fulfill(body=PAGE, content_type='text/html'))
    p.goto(url + 'sheet.html')
    try: p.wait_for_function('window.done', timeout=60000)
    except Exception: sys.exit('Could not draw: ' + '; '.join(errors or ['timed out']))
    p.screenshot(path=out, full_page=True, type='jpeg', quality=80)
    print('\n'.join(p.locator('p').all_inner_texts())); print('Saved', out)
    b.close()
