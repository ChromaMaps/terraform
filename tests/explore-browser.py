"""Exercise the regional Paris landmark, terrain switch and automatic frame crossing."""
import shutil
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    p=browser.new_page(viewport={'width':920,'height':680})
    p.set_default_timeout(180000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text) if 'Shader Error' in m.text else None)
    p.goto(sys.argv[1]+'#48.85826,2.29450,5200,5200,rect',wait_until='domcontentloaded')
    def click(sel):
        p.evaluate('s=>document.querySelector(s).click()',sel)
    click('#buildBtn')
    p.wait_for_function('window.terraform?.viewer.model?.ctx')
    p.evaluate('window.m=terraform.viewer.model;true')
    click('[data-view=plan]')
    click('#cityZoom')
    p.wait_for_function('m.cityActive || m.cityFailed')
    assert p.evaluate("m.structs.some(o=>o.userData.name==='Eiffel Tower')")
    print('Paris',p.evaluate('m.cityStats'))
    click('[data-look=realistic]')
    click('#fineTerrain')
    p.wait_for_function('m.cityFine===false && !m.patchMesh')
    click("[data-mode=explore]")
    click("#autoLoad")
    for i in range(4):
        click('[data-step="1,0"]')
    p.mouse.move(680,340)
    p.mouse.down(button='right')
    p.mouse.move(285,340,steps=2)
    p.mouse.up(button='right')
    p.wait_for_function('terraform.viewer.model!==m && !!terraform.viewer.model.ctx')
    p.wait_for_function('!!terraform.viewer.model.cityActive')
    assert p.evaluate("terraform.grid.frame.lon>2.32 && !terraform.viewer.model.patchMesh && !m.patchMesh && !m.cityActive")
    assert not errors,errors
    print('Continued east',p.evaluate('[location.hash,terraform.viewer.model.cityStats]'))
    browser.close()
