"""Regional streaming, identification, layer controls and geometry cleanup in Edmonton."""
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
    p.goto(sys.argv[1]+'#53.54592,-113.4968,6000,6000,rect',wait_until='domcontentloaded')
    def click(selector):
        p.evaluate("s=>document.querySelector(s).click()",selector)
    click('#buildBtn')
    p.wait_for_function('!!window.terraform?.viewer.model?.ctx')
    assert p.evaluate("""()=>{
      window.m=terraform.viewer.model; window.original=m.g.z.slice(); window.oldIndex=m.m.index.slice();
      return !m.ctx.buildings?.base && m.g.nx===300
    }""")
    print('Overview ready')
    print('Terrain indices',p.evaluate('[m.useOverview,m.m.overview?.length,m.m.index.length]'))
    click('[data-view=plan]')
    p.evaluate('new Promise(r=>requestAnimationFrame(()=>r(true)))')
    click('#cityZoom')
    p.wait_for_function('!!m.cityActive || m.cityFailed')
    print(p.evaluate('[m.cityStats,m.cityActive,cityState.textContent]'))
    assert p.evaluate('!m.useOverview && !!m.bld && m.cityStats.trees>0')
    coords=p.evaluate("""()=>{
      window.first=m.bld; window.released=false;
      first.geometry.addEventListener('dispose',()=>window.released=true);
      const B=m.ctx.buildings,b=B.info.findIndex(i=>i?.name?.startsWith('Stantec Tower'));
      if(b<0) throw Error('Stantec Tower missing');
      let x=0,z=0;
      for(let i=B.starts[b];i<B.starts[b+1];i++){ x+=B.pts[2*i]; z+=B.pts[2*i+1]; }
      const scale=innerWidth/960/(B.starts[b+1]-B.starts[b]);
      return [innerWidth/2+x*scale,innerHeight/2+z*scale];
    }""")
    print(coords)
    p.mouse.click(*coords)
    print(p.evaluate('featureCard.textContent.slice(0,160)'))
    assert 'Stantec Tower' in p.inner_text('#featureCard strong')
    click('#closeFeature')
    click('[data-layer=buildings]')
    assert p.evaluate('!m.bld.visible')
    click('[data-layer=buildings]')
    assert p.evaluate('m.bld.visible && cityInfo.textContent.includes("Edmonton")')
    p.mouse.move(700,320)
    p.mouse.down(button='right')
    p.mouse.move(220,320,steps=2)
    p.mouse.up(button='right')
    p.wait_for_function("!cityHere.hidden")
    assert p.evaluate("m.bld===first && m.cityActive==='0,0'")
    click("#cityHere")
    p.wait_for_function("m.cityActive && m.cityActive!=='0,0' || m.cityFailed")
    print(p.evaluate('[m.cityStats,m.cityActive,released]'))
    assert p.evaluate('released && !!m.bld && m.bld!==first')
    p.evaluate('window.savedTrees=m.treeSets; window.savedBuilding=m.bld;true')
    click('[data-layer=trees]')
    p.wait_for_function('m.treeSets.every(s=>!s.inst.visible)')
    click('[data-layer=trees]')
    p.wait_for_function('m.treeSets.every(s=>s.inst.visible)')
    p.wait_for_timeout(350)
    assert p.evaluate('m.treeSets===savedTrees && m.bld===savedBuilding && m.cityStats.trees>0')
    click('[data-look=realistic]')
    p.evaluate('new Promise(r=>requestAnimationFrame(()=>r(true)))')
    click('#cityZoom')
    p.wait_for_function('!m.cityActive && !m.cityWanted')
    assert p.evaluate('!m.patchMesh && oldIndex.every((v,i)=>v===m.m.index[i]) && !m.bld && !m.treeSets?.length && original.every((v,i)=>Object.is(v,m.g.z[i]))')
    assert not errors
    print('Overview restored, terrain unchanged')
    browser.close()
