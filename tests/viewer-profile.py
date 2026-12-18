"""Run with a range-capable local server. Example: python tests/viewer-profile.py http://localhost:8099/new/dev.html walterdale ice downtown"""
import shutil,sys,time,json
from playwright.sync_api import sync_playwright
sites={'walterdale':'53.52838,-113.50171,530,530','ice':'53.54592,-113.4968,640,640','downtown':'53.5445,-113.495,1250,1250','calgary':'51.046,-114.063,750,750'}
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    for site in sys.argv[2:] or sites:
        page=b.new_page(viewport={'width':920,'height':680})
        page.set_default_timeout(180000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if 'Shader Error' in m.text else None)
        page.add_init_script("""window.tris=0;window.calls=0;
          for(const fn of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
            const proto=WebGL2RenderingContext.prototype, old=proto[fn];
            proto[fn]=function(...a){
              if(this.canvas.closest('#view3d') && a[0]===4){
                calls++;tris+=a[fn.includes('Elements')?1:2]/3*(fn.includes('Instanced')?a.at(-1):1)
              }
              return old.apply(this,a)
            }
          }""")
        page.goto(sys.argv[1]+'#'+sites[site]+',rect',wait_until='domcontentloaded')
        start=time.monotonic()
        page.click('#buildBtn')
        page.wait_for_function('window.terraform?.viewer.model?.ctx?.buildings?.pts')
        print(site,'context seconds',round(time.monotonic()-start,2),flush=True)
        page.evaluate("""async()=>{const m=terraform.viewer.model;window.base=m.g.z.slice();
          await Promise.all([m.imagery,m.extrasReady]); document.querySelector('[data-look=realistic]').click()}""")
        page.wait_for_function('terraform.viewer.model.trees')
        result=page.evaluate("""async()=>{
          const m=terraform.viewer.model,canvas=document.querySelector('#view3d canvas'),gl=canvas.getContext('webgl2');
          const frame=()=>new Promise(r=>requestAnimationFrame(r));
          await frame();await frame();
          const event=(type,x)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId:71,clientX:x,clientY:260,button:0,buttons:1,pointerType:'mouse',isPrimary:true}));
          // Synthetic movement without requiring native pointer capture.
          const capture=canvas.setPointerCapture,release=canvas.releasePointerCapture;
          canvas.setPointerCapture=canvas.releasePointerCapture=()=>{};
          const original=m.bld?.geometry, width=canvas.width;
          window.terrain=m.mesh.geometry;
          window.sleepers=m.sleepers?.geometry;
          window.blocks=original;
          event('pointerdown',350);
          const samples=[];
          for(let i=1;i<=16;i++){
            window.tris=window.calls=0;
            let start=performance.now();event('pointermove',350+12*i);await frame();gl.finish();
            samples.push([Math.round(performance.now()-start),Math.round(tris),calls,canvas.width]);
          }
          event('pointerup',422);
          canvas.setPointerCapture=capture;canvas.releasePointerCapture=release;
          if (original!==m.bld?.geometry) throw Error('Picking geometry changed');
          window.stillWidth=width;
          const stats=terraform.viewer.diagnostics.snapshot();
          return {terrainMs:stats.terrainMs,contextMs:stats.contextMs,orbit:m.orbitStats,grid:[m.g.nx,m.g.ny],trees:m.treeSets.reduce((s,t)=>s+(t.trunk?0:t.list.length),0),buildings:m.ctx.buildings.stats.total,samples}
        }""")
        print(site,json.dumps(result),flush=True)
        assert page.evaluate('base.every((v,i)=>Object.is(v,terraform.grid.z[i]))')
        page.wait_for_function("document.querySelector('#view3d canvas').width===stillWidth")
        assert page.evaluate("""()=>{
          const m=terraform.viewer.model;
          return !m.starting && m.mesh.geometry===terrain && m.sleepers?.geometry===sleepers &&
            m.bld?.geometry===blocks && !window.terraform.viewer.model.preview;
        }""")
        if site=='downtown' and result.get('orbit'):
            assert result['orbit']['cells']>1
            assert result['orbit']['triangles']<=result['orbit']['full']
        assert not errors,errors
        page.close()
    b.close()
