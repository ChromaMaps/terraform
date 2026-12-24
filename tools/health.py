"""Temporary check for the northern satellite source. Not for main."""
import functools, http.server, json, pathlib, shutil, sys, threading
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}/dev.html'
SITES = [('peel', 67.257, -135.24, 2000), ('dawson', 64.0665, -139.43, 2000), ('normanwells', 65.32, -126.75, 2000), ('pangnirtung', 66.16, -65.72, 2000),
         ('liard', 60.30, -123.60, 2000), ('deline', 65.05, -123.9, 4000), ('whitehorse', 60.72, -135.05, 2000), ('nahanni', 61.6, -125.75, 3000),
         ('edmonton', 53.5241, -113.5398, 1200), ('peaceriver', 56.23, -117.29, 2000), ('fsj_bc', 56.10, -120.9, 2000)]
JS = """()=>{const g=terraform.grid,z=g.z,z30=terraform.viewer.model.g.z30,nx=g.nx,ny=g.ny;
 const d=[];if(z30)for(let i=0;i<z.length;i+=37)if(z[i]===z[i]&&z30[i]===z30[i])d.push(z[i]-z30[i]);d.sort((a,b)=>a-b);const q=p=>d.length?+d[Math.floor(p*(d.length-1))].toFixed(2):null;
 const W=520,c=document.createElement('canvas');c.width=W*2+8;c.height=W;const x=c.getContext('2d');
 const draw=(a,ox)=>{const im=x.createImageData(W,W);for(let j=0;j<W;j++)for(let i=0;i<W;i++){const u=Math.min(nx-2,Math.max(1,Math.floor(i/W*nx))),v=Math.min(ny-2,Math.max(1,Math.floor(j/W*ny))),k=v*nx+u;
  const sx=-(a[k+1]-a[k-1])/(2*g.cell)*1.6,sy=(a[k+nx]-a[k-nx])/(2*g.cell)*1.6,n=Math.hypot(sx,sy,1);let s=(sx*-.5+sy*.5+.707)/n;s=Math.max(0,Math.min(1,s));const o=(j*W+i)*4;im.data[o]=im.data[o+1]=im.data[o+2]=Math.round(40+205*s);im.data[o+3]=255}x.putImageData(im,ox,0)};
 if(z30)draw(z30,0);draw(z,W+8);
 return {source:g.source,via:g.via,cell:g.cell,lidar:+(g.lidarShare||0).toFixed(2),sat:+(g.satShare||0).toFixed(2),nan:z.reduce((n,v)=>n+(v!==v),0),z:[+g.zmin.toFixed(1),+g.zmax.toFixed(1)],diff:[q(.05),q(.5),q(.95)],ms:Math.round(g.ms),info:document.getElementById('info3d').innerText.slice(0,260),img:c.toDataURL('image/jpeg',.72)}}"""
out = {}
with sync_playwright() as pw:
    exe = next((shutil.which(e) for e in ('google-chrome', 'chromium') if shutil.which(e)), None)
    b = pw.chromium.launch(executable_path=exe, args=['--enable-unsafe-swiftshader', '--no-sandbox'])
    for name, lat, lon, size in SITES:
        p = b.new_page(viewport={'width': 1100, 'height': 760}); errs = []
        p.set_default_timeout(150000); p.on('pageerror', lambda e: errs.append(str(e)[:200]))
        try:
            p.goto(f'{base}#{lat},{lon},{size},{size},rect', wait_until='domcontentloaded')
            p.wait_for_function("()=>!/Checking/.test(document.querySelector('#cov b').textContent)")
            badge = p.evaluate("()=>document.getElementById('cov').innerText"); est = p.evaluate("()=>document.getElementById('gridEst').textContent")
            p.click('#buildBtn')
            p.wait_for_function('()=>{const m=window.terraform?.viewer.model;return m&&!m.preview&&m.g.z30}')
            r = p.evaluate(JS); print(f'IMG {name} {r.pop("img")}', file=sys.stderr)
            if name in ('peel', 'liard'):
                p.wait_for_function('()=>terraform.viewer.model.ctxDone'); p.wait_for_timeout(6000)
                import base64; print(f'IMG {name}3d data:image/jpeg;base64,{base64.b64encode(p.screenshot(type="jpeg", quality=70)).decode()}', file=sys.stderr)
            out[name] = {'badge': badge, 'est': est, **r, 'errors': errs}
        except Exception as e:
            out[name] = {'failed': str(e).splitlines()[0][:200], 'errors': errs}
        print('SITE', name, json.dumps(out[name], ensure_ascii=False), file=sys.stderr); p.close()
    b.close()
print('north-2m check:', {k: v.get('source', v.get('failed')) for k, v in out.items()})
