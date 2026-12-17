"""Run against dev.html with Playwright and Chromium. Optional screenshot output folder."""
import shutil
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1000, 'height':720})
    page.set_default_timeout(180000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda m: errors.append(m.text) if 'Shader Error' in m.text else None)
    page.goto(sys.argv[1]+'#53.54592,-113.4968,640,640,rect', wait_until='domcontentloaded')
    page.click('#buildBtn')
    page.wait_for_function('window.terraform?.viewer.model?.trees && terraform.viewer.model.bld')
    page.evaluate("""async()=>{
      window.m=terraform.viewer.model;
      await Promise.all([m.imagery,m.extrasReady]);
      window.original=m.g.z.slice();
      window.frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))));
    }""")
    page.click('[data-look="realistic"]')
    page.evaluate("""async()=>{
      await frame();
      window.geo=m.bld.geometry;
      window.positions=geo.attributes.position.array.slice();
    }""")
    if len(sys.argv)>2:
        page.screenshot(path=Path(sys.argv[2])/'ice15.png')
    page.mouse.click(565,252)
    page.wait_for_selector('#featureCard:not([hidden])')
    name=page.locator('#featureCard strong').inner_text()
    assert name and 'Unnamed' not in name, name
    print('Identified', name, flush=True)
    page.click('#closeFeature')
    page.click('#layersBtn')
    page.click('#lightOptions summary')
    page.uncheck('#reflections')
    page.select_option('#daylight','high')
    page.evaluate('frame()')
    assert page.evaluate("""()=>{
      const s=terraform.viewer.diagnostics.snapshot();
      return !m.bld.material.userData.reflectSky.value && !s.reflections &&
        s.view==='realistic' && s.daylight==='high' && geo===m.bld.geometry &&
        positions.every((v,i)=>Object.is(v,geo.attributes.position.array[i]));
    }""")
    page.check('#reflections')
    page.select_option('#daylight','low')
    page.click('#closeLayers')
    page.evaluate('frame()')
    assert page.evaluate('m.bld.material.userData.reflectSky.value')
    page.click('[data-look="model"]')
    page.evaluate('frame()')
    assert page.evaluate("original.every((v,i)=>Object.is(v,m.g.z[i])) && document.querySelector('#lightOptions').classList.contains('hidden')")
    assert not errors, errors
    print('Materials, lighting, picking and terrain passed')
    browser.close()
