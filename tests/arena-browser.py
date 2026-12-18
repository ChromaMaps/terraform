"""Dedicated Rogers Place v2.5 browser check: roof seams, glazing, Identify, layers, zoom, compare, rebuild, fallback."""
import shutil
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1]

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 1100, 'height': 760})
    page.set_default_timeout(180000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if 'Shader Error' in m.text else None)

    # 1. Search preset for Rogers Place (53.54679, -113.49779, 510 m square)
    page.goto(URL, wait_until='domcontentloaded')
    page.wait_for_selector('#q')
    page.fill('#q', 'Rogers Place')
    page.press('#q', 'Enter')
    page.wait_for_function("location.hash.includes('53.54679,-113.49779,510,510')")
    page.click('#buildBtn')
    page.wait_for_function('window.terraform?.viewer.model?.trees && terraform.viewer.model.bld')
    page.evaluate("""async () => {
      window.m = terraform.viewer.model;
      await Promise.all([m.imagery, m.extrasReady]);
      window.origZ = m.g.z.slice();
      window.next = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))));
    }""")

    # 2. Switch to Realistic, Perspective and check smooth arena mesh & uniform
    page.click('[data-look="realistic"]')
    page.click('[data-view="persp"]')
    page.evaluate('next()')

    info = page.evaluate("""() => {
      const B = m.ctx.buildings;
      const idx = B.landmark.indexOf('arena');
      const mesh = B.meshes[idx];
      const mat = m.bld.material;
      const ao = mat.userData.arenaOrigin.value;
      const geo = m.bld.geometry;
      const nrm = geo.attributes.normal;
      const pos = geo.attributes.position;
      // Count arena vertices and check smooth roof normals exist (non-degenerate, unit length)
      let arenaVerts = 0, upVerts = 0, badNormals = 0;
      for (let i = 0; i < m.bldWho.length; i++) {
        if (m.bldWho[i] !== idx) continue;
        arenaVerts++;
        const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
        const L = Math.hypot(nx, ny, nz);
        if (!Number.isFinite(L) || Math.abs(L - 1) > 0.05) badNormals++;
        if (ny > 0.34) upVerts++;
      }
      return {
        idx,
        style: B.styles[idx],
        smooth: !!mesh?.roof?.smooth,
        replace: !!mesh?.roof?.replace,
        originOk: Math.abs(ao.x - mesh.x) < 1e-4 && Math.abs(ao.y - mesh.z) < 1e-4,
        arenaVerts,
        upVerts,
        badNormals,
        totalTris: geo.index.count / 3,
      };
    }""")
    print('Arena realistic info:', info, flush=True)
    assert info['idx'] >= 0 and info['style'] == 7
    assert info['smooth'] and info['replace'] and info['originOk']
    assert info['badNormals'] == 0 and info['upVerts'] > 300 and info['arenaVerts'] < 1200

    # 3. Verify Identify on Rogers Place (click centre of viewport where arena sits)
    page.evaluate('window.bldBefore = m.bld; window.geoBefore = m.bld.geometry;')
    box = page.locator('#view3d canvas').bounding_box()
    page.mouse.click(box['x'] + box['width'] * 0.5, box['y'] + box['height'] * 0.48)
    page.wait_for_selector('#featureCard:not([hidden])')
    card_title = page.locator('#featureCard strong').inner_text()
    card_body = page.locator('#featureCard div').inner_text()
    print('Identified:', card_title, '|', card_body, flush=True)
    assert card_title == 'Rogers Place', card_title
    assert '46.0 m' in card_body and 'Edmonton 3D 2019' in card_body, card_body
    assert 'Estimated façade' in card_body and 'Illustrative roof' in card_body and 'NRCan HRDEM 1 m' in card_body, card_body
    page.click('#closeFeature')

    # 4. Verify Zoom & pan stability (building and tree geometries stay identical, including mid-motion)
    page.evaluate('window.treeGeosBefore = m.treeSets.map(t => t.inst.geometry);')
    page.mouse.move(box['x'] + box['width'] * 0.5, box['y'] + box['height'] * 0.5)
    page.mouse.wheel(0, -140)
    page.evaluate('new Promise(requestAnimationFrame)')
    assert page.evaluate('m.treeSets.every((t, i) => t.inst.geometry === treeGeosBefore[i])'), 'Trees morphed during zoom'
    for _ in range(3):
        page.mouse.wheel(0, -140)
        page.wait_for_timeout(30)
    page.evaluate('next()')
    assert page.evaluate('m.bld === bldBefore && m.bld.geometry === geoBefore && m.treeSets.every((t, i) => t.inst.geometry === treeGeosBefore[i])')
    print('Zoom & tree stability passed', flush=True)

    # 5. Verify Layer toggles (Buildings, Trees, Reflections, Roof colour)
    page.click('#layersBtn')
    page.uncheck('input[data-layer="buildings"]')
    page.evaluate('next()')
    assert page.evaluate('!m.bld.visible')
    page.check('input[data-layer="buildings"]')
    page.uncheck('input[data-layer="trees"]')
    page.evaluate('next()')
    assert page.evaluate('m.treeSets.every(t => !t.inst.visible)')
    page.check('input[data-layer="trees"]')
    page.click('#lightOptions summary')
    page.uncheck('#reflections')
    page.evaluate('next()')
    assert page.evaluate('!m.bld.material.userData.reflectSky.value')
    page.check('#reflections')
    page.click('#closeLayers')
    page.evaluate('next()')
    assert page.evaluate('m.bld === bldBefore && m.bld.visible && m.bld.material.userData.reflectSky.value')
    print('Layer toggles passed', flush=True)

    # 6. Verify Model view restores original 2019 solid (fewer verts, flat roof) and Realistic restores smooth shell
    page.click('[data-look="model"]')
    page.evaluate('next()')
    model_tris = page.evaluate('m.bld.geometry.index.count / 3')
    page.click('[data-look="realistic"]')
    page.evaluate('next()')
    real_tris = page.evaluate('m.bld.geometry.index.count / 3')
    assert model_tris != real_tris and real_tris == info['totalTris'], (model_tris, real_tris)
    print('Model/Realistic switch passed', (model_tris, real_tris), flush=True)

    # 7. Verify Comparison mode
    if page.evaluate('!!m.mesh30'):
        page.evaluate('document.querySelector("#cmpBtn").click()')
        page.evaluate('next()')
        assert page.evaluate('m.mesh30.visible && !!m.bld.material.clippingPlanes')
        page.evaluate('document.querySelector("#cmpBtn").click()')
        page.evaluate('next()')
        assert page.evaluate('!m.mesh30.visible && !m.bld.material.clippingPlanes')
        print('Comparison passed', flush=True)

    # 8. Verify Rebuild disposes cleanly and preserves terrain
    snap1 = page.evaluate('terraform.viewer.diagnostics.snapshot()')
    page.evaluate('document.querySelector("[data-mode=map]").click()')
    page.click('#buildBtn')
    page.wait_for_function('terraform.viewer.model !== m && terraform.viewer.model?.trees && terraform.viewer.model?.bld')
    page.evaluate("""async () => {
      const m2 = terraform.viewer.model;
      await Promise.all([m2.imagery, m2.extrasReady]);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    }""")
    snap2 = page.evaluate('terraform.viewer.diagnostics.snapshot()')
    assert snap2['geometries'] <= snap1['geometries'] + 3, (snap1['geometries'], snap2['geometries'])
    assert snap2['textures'] <= snap1['textures'] + 2, (snap1['textures'], snap2['textures'])
    assert page.evaluate('origZ.every((v, i) => Object.is(v, terraform.grid.z[i]))')
    print('Rebuild & disposal passed', (snap1['geometries'], snap2['geometries']), flush=True)
    assert not errors, errors
    page.close()

    # 9. Verify Fallback when municipal tile (edm-653-11593.json) is unavailable
    fb = browser.new_page(viewport={'width': 960, 'height': 700})
    fb.set_default_timeout(180000)
    fb_errors = []
    fb.on('pageerror', lambda e: fb_errors.append(str(e)))
    fb.on('console', lambda m: fb_errors.append(m.text) if 'Shader Error' in m.text else None)
    fb.route('**/data/ab/edm-653-11593.json*', lambda route: route.abort())
    fb.goto(URL + '#53.54679,-113.49779,510,510,rect', wait_until='domcontentloaded')
    fb.click('#buildBtn')
    fb.wait_for_function('window.terraform?.viewer.model?.trees && terraform.viewer.model.bld')
    fb.evaluate("""async () => {
      const m = terraform.viewer.model;
      await Promise.all([m.imagery, m.extrasReady]);
      document.querySelector('[data-look="realistic"]').click();
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    }""")
    fb_ok = fb.evaluate("""() => {
      const m = terraform.viewer.model, B = m.ctx.buildings;
      const idx = B.landmark.indexOf('arena');
      const ao = m.bld.material.userData.arenaOrigin.value;
      return {
        idx,
        name: idx >= 0 ? B.info[idx]?.name : null,
        hasMunicipalRoof: !!(idx >= 0 && B.meshes?.[idx]?.roof),
        originFinite: Number.isFinite(ao.x) && Number.isFinite(ao.y),
      };
    }""")
    print('Fallback check:', fb_ok, flush=True)
    assert fb_ok['idx'] >= 0 and fb_ok['name'] == 'Rogers Place' and not fb_ok['hasMunicipalRoof'] and fb_ok['originFinite']
    assert not fb_errors, fb_errors
    fb.close()

    browser.close()
    print('Rogers Place v2.5 arena check passed')
