"""Check spatial selection without requiring any city provider."""
import shutil
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    p = browser.new_page()
    p.goto(sys.argv[1], wait_until='domcontentloaded')
    result = p.evaluate("""async()=>{
      const T=await import('three');
      const {buildingGeometry}=await import('./building-mesh.js');
      const {buildingBatches}=await import('./building-batches.js');
      // Two detailed structures in different cells. The second is a landmark.
      const xs=[0,800];
      const b={base:[0,0],height:[10,10],type:[5,5],landmark:[null,'special'],
        params:new Float32Array(16),starts:[0,4,8],
        pts:xs.flatMap(x=>[x-5,-5,x+5,-5,x+5,5,x-5,5]),
        meshes:xs.map(x=>({x,z:0,p:[0,0,0,500,0,0,0,500,1000],
          f:Array(40).fill([0,1,2]).flat()}))};
      const {geo,who,top}=buildingGeometry(b,null,null,true);
      if(who.length!==6 || geo.index.count!==240) throw Error('Coplanar reuse failed');
      const crease=buildingGeometry({...b,meshes:xs.map(x=>({x,z:0,
        p:[0,0,0,500,0,0,0,500,0,0,0,500],f:[0,1,2,0,1,3]}))},null,null,true);
      if(crease.who.length!==12) throw Error('Sharp edge was merged');
      const colour=geo.attributes.rcol;
      colour.setXYZ(0,.3,.8,.2);
      if(Math.abs(colour.getY(0)-.8)>.00001) throw Error('Roof colour precision');
      const pos=geo.attributes.position;
      top.forEach((y,i)=>pos.setY(i,y));
      const original=geo.index.array.slice();
      const batches=buildingBatches(geo,who);
      const camera=new T.PerspectiveCamera(60,1,.1,3000);
      function view(x,z) {
        camera.position.set(x,5,z);
        const g=batches.select(camera,600);
        return [g.drawRange.count/3,g.userData.simplified,g.userData.culled];
      }
      const ortho=new T.OrthographicCamera(-100,100,100,-100,.1,3000);
      ortho.position.set(0,5,200);
      const far=batches.select(ortho,600).drawRange.count;
      ortho.zoom=5;
      ortho.updateProjectionMatrix();
      const near=batches.select(ortho,600).drawRange.count;
      const version=batches.select(ortho).index.version;
      if(batches.select(ortho).index.version!==version) throw Error('Redundant upload');
      view(800,300);
      if(batches.select(camera).index.version===version) throw Error('Stale visibility mask');
      const views=[view(0,30),view(0,300),view(800,300),view(0,1800),view(0,-100)];
      batches.dispose();
      return [views,far,near,original.every((v,i)=>geo.index.array[i]===v),
        original.every((v,i)=>who[v]===Math.floor(i/120))];
    }""")
    assert result == [[[40,0,1],[40,0,1],[40,0,1],[80,0,0],[0,0,2]],120,120,True,True],result
    print('Perspective, orthographic, landmark, picking and offscreen checks passed')
    browser.close()
