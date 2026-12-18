"""Direct Explore, fixed geometry, manual neighbourhood selection and mode exit."""
import sys, shutil
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    p=b.new_page(viewport={'width':960,'height':700})
    p.set_default_timeout(180000)
    errors=[]
    p.on('pageerror',lambda e:(errors.append(str(e)),print(e)))
    p.on('console',lambda m:print(m.text[:350]) if m.type=='error' else None)
    p.goto(sys.argv[1]+'#53.54592,-113.4968,640,640,rect',wait_until='domcontentloaded')
    def click(s):
        p.evaluate('s=>document.querySelector(s).click()',s)
    def render():
        p.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
    if 'explore=1' not in sys.argv[1]: click('[data-mode=explore]')
    p.wait_for_function('window.terraform?.viewer.model?.cityActive')
    print('Loaded',p.evaluate('terraform.viewer.model.cityStats'))
    assert p.evaluate("""()=>{
      window.m=terraform.viewer.model;window.first=m.bld;
      return document.body.classList.contains('exploring') && !autoLoad.checked && !locator.hidden;
    }""")
    click('[data-look=realistic]')
    render()
    p.evaluate('window.first=m.bld;window.initial=m.cityActive;window.roof=m.fittings;true')
    if len(sys.argv)>2: p.screenshot(path=sys.argv[2]+'/desktop21.png')
    for _ in range(3): click('[aria-label="Zoom out"][data-scale]')
    render()
    assert p.evaluate("m.bld===first && m.cityActive===initial && m.fittings===roof && !m.useOverview")
    print('Zoom preserved mesh')
    p.evaluate("""()=>{const r=miniMap.getBoundingClientRect();miniMap.dispatchEvent(new MouseEvent('click',{clientX:r.left+r.width*.59,clientY:r.top+r.height*.5}))}""")
    render()
    p.wait_for_timeout(650)
    assert p.evaluate('m.bld===first && !loadHere.disabled && m.cityWanted.key===initial')
    click('#loadHere')
    p.wait_for_function("m.cityActive==='512,0'")
    print('Loaded east',p.evaluate('m.cityStats'))
    p.set_viewport_size({'width':390,'height':844})
    render()
    if len(sys.argv)>2: p.screenshot(path=sys.argv[2]+'/phone21.png')
    click('#autoLoad')
    click('[data-mode="3d"]')
    assert p.evaluate("!autoLoad.checked && locator.hidden && m===terraform.viewer.model")
    click('[data-mode=map]')
    assert p.input_value('#wNum')=='640'
    assert not errors,errors
    print('Explore passed')
    b.close()
