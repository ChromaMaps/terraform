"""Exercise the regional Paris landmark, terrain switch and manual navigation at the edge."""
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
    assert not p.locator("#autoLoad").count()
    p.evaluate("window.pinned=m.bld;true")
    for i in range(4):
        click('[data-step="1,0"]')
    p.mouse.move(680,340)
    p.mouse.down(button='right')
    p.mouse.move(285,340,steps=2)
    p.mouse.up(button='right')
    p.wait_for_timeout(1000)
    assert p.evaluate("terraform.viewer.model===m && m.cityWanted.key==='0,0' && m.bld===pinned")
    assert not errors,errors
    print('Paris stayed pinned at the edge')
    browser.close()
