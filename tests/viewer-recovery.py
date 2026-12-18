"""Phone-size Chromium smoke test for lazy materials, recovery and rebuilding."""
from playwright.sync_api import sync_playwright
import shutil
import sys

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
    p = browser.new_page(viewport={'width':390,'height':844}, device_scale_factor=2, has_touch=True)
    p.set_default_timeout(180000)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('console',lambda m: errors.append(m.text) if 'Shader Error' in m.text else None)
    p.goto(sys.argv[1]+'#53.52838,-113.50171,530,530,rect',wait_until='domcontentloaded')
    p.click('#buildBtn')
    p.wait_for_function('window.terraform?.viewer.model?.trees')
    p.evaluate("""async()=>{
      window.m=terraform.viewer.model;
      window.baseline=m.g.z.slice();
      await m.extrasReady;
      window.canvas=document.querySelector('#view3d canvas');
      window.gl=canvas.getContext('webgl2');
      window.loss=gl.getExtension('WEBGL_lose_context');
      window.next=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))));
    }""")
    for look in ['hillshade','model','realistic','imagery','model']:
        p.evaluate("""async key=>{
          document.querySelector('[data-look="'+key+'"]').click();
          await next();
          if(!m.mesh.material.map && key!=='realistic') throw Error('Missing texture '+key);
        }""",look)
    if p.evaluate('!!m.mesh30'):
        assert p.evaluate("""async()=>{
          document.querySelector('#cmpBtn').click(); await next();
          const sameMask=m.cmpZ.every((v,i)=>Number.isNaN(v)===Number.isNaN(baseline[i]));
          const shared=m.mesh.geometry.attributes.uv===m.mesh30.geometry.attributes.uv &&
            sameMask===(m.mesh.geometry.index===m.mesh30.geometry.index) && m.mesh30.visible && m.mesh30.material.map===m.mesh.material.map;
          document.querySelector('#cmpBtn').click(); await next();
          return shared && !m.mesh30.visible;
        }""")
    # A single synchronous wheel event still gets a moving frame. No
    # further input is needed for it to settle to the original resolution.
    assert p.evaluate("""async()=>{
      const c=document.querySelector('#view3d canvas');
      window.stillWidth=c.width;
      c.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,cancelable:true}));
      await new Promise(requestAnimationFrame);
      return c.width<stillWidth;
    }""")
    p.wait_for_function("document.querySelector('#view3d canvas').width===stillWidth")
    print('views passed',flush=True)
    p.evaluate("""()=>{
      window.lost=false;window.restored=false;
      canvas.addEventListener('webglcontextlost',()=>window.lost=true,{once:true});
      canvas.addEventListener('webglcontextrestored',()=>window.restored=true,{once:true});
      loss.loseContext();
    }""")
    p.wait_for_function('window.lost')
    p.evaluate('loss.restoreContext()')
    p.wait_for_function('window.restored')
    p.evaluate('next()')
    assert p.evaluate('!gl.isContextLost() && baseline.every((v,i)=>Object.is(v,m.g.z[i]))')
    assert p.evaluate("""()=>{
      const s=terraform.viewer.diagnostics.snapshot();
      return s.losses===1 && s.events.some(e=>e.kind==='graphics restored');
    }""")
    print('graphics restored',flush=True)
    p.evaluate("document.querySelector('[data-mode=map]').click()")
    p.click('#buildBtn')
    p.wait_for_function('terraform.viewer.model!==m && terraform.viewer.model?.trees')
    assert p.evaluate('m.abort.signal.aborted && baseline.every((v,i)=>Object.is(v,terraform.grid.z[i]))')
    assert not errors,errors
    print('rebuild passed')
    browser.close()
