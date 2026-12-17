"""Regional frame, repeat build and alternate elevation source checks."""
import sys
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    p=browser.new_page(viewport={'width':900,'height':650})
    errors=[]
    p.on('pageerror',lambda e: (errors.append(str(e)),print(e,flush=True)))
    p.on('console',lambda m: print(m.text[:180],flush=True) if m.type=='error' and 'Failed to load resource' not in m.text else None)
    p.set_default_timeout(180000)
    p.on('worker',lambda worker: print('Worker',worker.url[:95],flush=True))
    p.goto(sys.argv[1]+'#53.5445,-113.495,20000,14000,rect',wait_until='domcontentloaded')
    assert p.input_value('#wNum')=='20000'
    p.evaluate("""()=>{
      window.previewSeen=false;
      new MutationObserver(()=>{if(document.querySelector('#info3d').textContent.includes('Preview')) window.previewSeen=true})
        .observe(document.querySelector('#info3d'),{childList:true,subtree:true});
    }""")
    for i in range(2):
        if i:
            p.click('[data-mode="map"]')
        print('Building',i,flush=True)
        p.evaluate("document.querySelector('#buildBtn').click()")
        p.wait_for_function('i=>window.terraform?.viewer.diagnostics.snapshot().builds===i+1 && !!terraform.viewer.model.ctx',arg=i)
        print('Context ready',flush=True)
        print(p.evaluate("""async()=>{
          const m=terraform.viewer.model;
          await m.imagery;
          window.first ??=m.g.z.slice();
          if(!first.every((v,i)=>Object.is(v,m.g.z[i]))) throw Error('Cached elevations differ');
          return [m.g.source,m.g.nx,m.g.ny,m.g.zmin,m.g.zmax,m.ctx.lines.stats.lines,m.ctx.lines.partial,m.g.fromStore,previewSeen];
        }"""),flush=True)
        assert p.evaluate('terraform.grid.nx===1000 && terraform.grid.ny===700 && terraform.grid.zmax>terraform.grid.zmin && !terraform.viewer.model.bld && terraform.viewer.model.ctx.lines.stats.lines>0')
        if i:
            assert p.evaluate("terraform.grid.fromStore==='recent'")
    # Simulate unavailability of the primary elevation provider above global zoom.
    p.context.route('https://tiles.mapterhorn.com/**',lambda route:route.abort() if int(route.request.url.split('/')[3])>=13 else route.continue_())
    p.evaluate("location.hash='34.6662,135.433,920,920,rect'")
    p.wait_for_function("document.querySelector('#wNum').value==='920'")
    p.click('[data-mode="map"]')
    p.click('#buildBtn')
    p.wait_for_function('terraform?.grid?.frame?.width===920')
    print(p.evaluate('[terraform.grid.source,terraform.grid.cell,terraform.grid.zmin,terraform.grid.zmax]'),flush=True)
    assert p.evaluate("terraform.grid.source.includes('GSI Japan') && terraform.grid.cell===10")
    assert not errors, errors
    browser.close()
