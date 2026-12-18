"""Run with Python Playwright, a dev.html URL and an optional build count."""
import shutil
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
    p = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True)
    p.set_default_timeout(180000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('console', lambda m: errors.append(m.text) if 'Shader Error' in m.text else None)
    p.goto(sys.argv[1]+'#53.52838,-113.50171,530,530,rect', wait_until='domcontentloaded')
    samples = []
    for i in range(int(sys.argv[2]) if len(sys.argv)>2 else 20):
        if i:
            p.evaluate("document.querySelector('[data-mode=map]').click()")
        p.click('#buildBtn')
        p.wait_for_function('n=>window.terraform?.viewer.diagnostics.snapshot().builds===n && terraform.viewer.model.trees',arg=i+1)
        s = p.evaluate("""async()=>{
          const {model:m,diagnostics}=terraform.viewer;
          await Promise.all([m.extrasReady,m.imagery]);
          window.baseline ??= m.g.z.slice();
          if(!baseline.every((v,i)=>Object.is(v,m.g.z[i]))) throw Error('Terrain changed');
          const frame=()=>new Promise(r=>requestAnimationFrame(r));
          await frame();await frame();
          return diagnostics.snapshot();
        }""")
        samples.append(s)
        assert s["terrainBytes"]>0 and s["contextMs"]>=s["terrainMs"]
        print({k:v for k,v in s.items() if k!='events'}, flush=True)
        assert not (errors or s['failures'] or s['losses']), errors
    for key in ['geometries','textures']:
        assert samples[-1][key]<=samples[min(2,len(samples)-1)][key]+3, key
    p.click('#moreBtn')
    p.click('#performancePanel summary')
    with p.expect_download() as download:
        p.click('#performancePanel button')
    import json
    report = json.loads(download.value.path().read_text())
    assert report['builds']==len(samples) and len(report['events'])<=24
    print('Soak and diagnostics export passed')
    browser.close()
