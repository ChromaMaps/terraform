"""Run against a locally served dev build with Playwright and Chromium.

python tests/realistic-browser.py http://localhost:3000/dev.html calgary valley
Optional TERRAFORM_SCREENSHOTS directory captures identical camera positions.
"""
import os
import shutil
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

SITES = {
    'civic': '53.5455,-113.4902,1050,900',
    'river': '53.5326,-113.5108,1250,1250',
    'ice': '53.54592,-113.4968,640,640',
    'walterdale': '53.52838,-113.50171,530,530',
    'golden': '37.81976,-122.47856,2200,2200',
    'usj': '34.6662,135.433,920,920',
    'osaka': '34.656203,135.430971,410,410',
    'london': '51.50334,-0.11968,430,430',
    'paris': '48.85826,2.29450,600,600',
    'calgary': '51.046,-114.062,740,740',
    'valley': '53.53345,-113.512,800,800',
    'edmonton': '53.535,-113.47728,500,500',
    'arena': '53.54679,-113.49779,500,500',
    'library': '51.04552,-114.05507,500,500',
    'rural': '53.725,-114.12,750,750',
    'rockies': '51.425,-116.177,750,750',
    'toronto': '43.64256,-79.38709,500,500',
}


def check_scene(browser, url, name):
    page = browser.new_page(viewport={'width': 1060, 'height': 710})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if 'Shader Error' in m.text else None)
    page.goto(url + '#' + SITES[name] + ',rect', wait_until='domcontentloaded')
    page.locator('#buildBtn').click()
    page.wait_for_function('window.terraform?.viewer.model?.ctx', timeout=180000)
    page.evaluate('window.baseline = terraform.grid.z.slice()')
    assert page.evaluate('!!terraform.viewer.model.ctx.buildings.stats')
    assert page.locator('#nearby').count() == 0
    if name == 'usj':
        assert page.locator('#rideMenu option').count() == 5
        page.select_option('#rideMenu','0')
        page.click('#fitRide')
        assert page.evaluate('terraform.viewer.model.rides.owners.every(o=>o.route===terraform.viewer.model.rides.routes[0])')
        assert page.locator('[data-view="plan"]').evaluate('e=>e.classList.contains("on")')
        page.click('#hideRides')
        assert not page.evaluate('terraform.viewer.model.rides.ink.visible')
        page.click('#layersBtn')
        page.click('#rideToggle')
        page.click('#closeLayers')
        assert page.evaluate('terraform.viewer.model.rides.ink.visible')
        page.select_option('#rideMenu','')
        page.click('[data-view="persp"]')
    if name in ('osaka', 'london'):
        wheels = page.evaluate('''()=>terraform.viewer.model.structs.filter(o=>o.userData.wheelKey).map(o=>{
          const frame=o.children[0].geometry;
          frame.computeBoundingBox();
          return [o.userData.cabins,o.children.length,frame.boundingBox.max.y];
        })''')
        assert len(wheels)==1 and wheels[0][:2]==[60 if name=='osaka' else 32,2]
        assert wheels[0][2] >= (110 if name=='osaka' else 130)
    for mode in ('realistic', 'model'):
        page.locator(f'[data-look="{mode}"]').click()
        page.wait_for_function('document.querySelector("#vx").value === "' +
                               ('1' if mode == 'realistic' else '1.5') + '"')
        page.evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))')
        if directory := os.environ.get('TERRAFORM_SCREENSHOTS'):
            page.screenshot(path=Path(directory) / f'{name}-{mode}.png')
        assert page.evaluate('baseline.every((v,i) => Object.is(v,terraform.grid.z[i]))')
        if mode == 'realistic':
            if name == 'civic':
                assert page.evaluate('''()=>{
                  const b=terraform.viewer.model.ctx.buildings;
                  return Object.entries({museum:13,hall:14,gallery:15,bell:16})
                    .every(([key,style])=>b.styles[b.landmark.indexOf(key)]===style);
                }''')
            if name == 'river':
                assert page.evaluate('''()=>{
                  const m=terraform.viewer.model;
                  return m.railDecks.length>0 && m.rails[0].geometry.attributes.normal.getY(0)>0 &&
                    [...m.bridges,...m.rails].every(o=>o.geometry.attributes.position.array.every(Number.isFinite));
                }''')
            if name == 'ice':
                assert page.evaluate('''()=>{
                  const m=terraform.viewer.model,b=m.ctx.buildings;
                  return m.ctx.survey>0 && b.stats.municipal>20 && m.transit.visible &&
                    b.meshes.filter(x=>x?.roof).length===2 &&
                    ['Rogers Place','Stantec Tower','JW Marriott'].every(n=>b.info.some(x=>x?.name.startsWith(n)));
                }''')
            if name == 'walterdale':
                assert page.evaluate('terraform.viewer.model.walter.visible')
            if name == 'calgary':
                assert page.evaluate('terraform.viewer.model.ctx.buildings.stats.municipal>50')
            if name == 'usj':
                assert page.evaluate('terraform.viewer.model.ctx.buildings.stats.plateau > 300')
                page.check('#track3d')
                assert page.evaluate('terraform.viewer.model.rides.models.children.length === 21')
                page.select_option('#rideMenu', '0')
                assert page.evaluate('terraform.viewer.model.rides.models.children.filter(o=>o.visible).length === 3')
                page.select_option('#rideMenu', '')
                page.uncheck('#track3d')
                assert page.evaluate('terraform.viewer.model.rides.ink.visible')
                page.check('#track3d')
            if name == 'golden':
                assert page.evaluate('terraform.viewer.model.suspension.visible')
            if name == 'paris':
                page.mouse.click(530, 355)
                page.locator('#featureCard').wait_for()
                assert 'Eiffel Tower' in page.locator('#featureCard').inner_text()
                assert not page.locator('.pipeOptions').is_visible()
            page.locator('#layersBtn').click()
            for key in ('rails', 'tunnels', 'crossings', 'roads'):
                control = page.locator(f'[data-layer="{key}"]')
                control.click()
                if key == 'roads' and name=='walterdale':
                    assert page.evaluate('!terraform.viewer.model.walter.visible')
                if key == 'rails' and name=='ice':
                    assert page.evaluate('!terraform.viewer.model.transit.visible')
                if key == 'rails':
                    assert page.evaluate('!(terraform.viewer.model.rails || []).some(o=>o.visible)')
                control.click()
            page.locator('#lightOptions summary').click()
            page.locator('#shadows').select_option('low')
            page.locator('#daylight').select_option('high')
            page.locator('#layersBtn').click()
            if page.locator('#cmpBtn').is_enabled():
                page.locator('#moreBtn').click()
                page.locator('#cmpBtn').click()
                page.locator('#cmpBtn').click()
                page.locator('#moreBtn').click()
    if name == 'golden':
        assert page.evaluate('!terraform.viewer.model.suspension.visible')
    if name == 'usj':
        assert page.evaluate('!terraform.viewer.model.rides.models.children.some(o=>o.visible)')
    assert not errors, errors
    print(name, 'passed')
    page.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'))
        for site in sys.argv[2:] or SITES:
            check_scene(browser, sys.argv[1], site)
        browser.close()
