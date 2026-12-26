import {test} from 'node:test';
import assert from 'node:assert/strict';
import {regional,regionPlan,gsiHeight,mapLimited,GSI_LAYERS,gsiTileSpan,nzTopoSheets,dsmCandidates,dsmCoverage,wcsDsmUrl} from '../regional.js';
import {evictions} from '../site-store.js';

test('regional boundary keeps the original city mode through 5 km',()=>{
  assert.equal(regional({width:5000,height:5000}),false);
  assert.equal(regional({width:500,height:5001}),true);
});
test('regional high, standard, mobile and preview grids stay inside budget',()=>{
  for (const lat of [-80,0,53.54,84]) for (const max of [640,1024,1280,2048]) {
    const f={lat,width:20000,height:20000};
    const a=regionPlan(f,max), preview=regionPlan(f,max,true);
    assert.ok(a.nx<=Math.min(max,1600) && a.ny===a.nx);
    assert.ok(preview.nx<=160 && a.nx>preview.nx);
    assert.ok(2**a.zoom*20000/(40075017*Math.cos(lat*Math.PI/180))<=4);
  }
});
test('GSI signed centimetres preserve sea level, negative heights and missing samples',()=>{
  assert.equal(gsiHeight(0,0,0),0);
  assert.equal(gsiHeight(0,1,0),2.56);
  assert.equal(gsiHeight(255,255,255),-.01);
  assert.ok(Number.isNaN(gsiHeight(128,0,0)));
});
test('GSI lidar cascade respects the 64-tile budget across site sizes',()=>{
  assert.deepEqual(GSI_LAYERS.map(l=>[l.id,l.z,l.res,l.lidar]),[
    ['gsi1',17,1,true],
    ['gsi5',15,5,true],
    ['gsi',14,10,false],
  ]);
  const small={lat:35.68,lon:139.77,width:1000,height:1000};
  const large={lat:35.68,lon:139.77,width:2500,height:2500};
  assert.ok(gsiTileSpan(small,17)<=64);
  assert.ok(gsiTileSpan(large,17)>64);
  assert.ok(gsiTileSpan(large,15)<=64);
});
test('NZTopo50 sheet lookup matches Auckland, Wellington, Christchurch and skips I/O',()=>{
  // Auckland Sky Tower (NZTM2000 ~1757227, 5920207) -> BA32
  assert.deepEqual(nzTopoSheets(1756500,5919500,1758000,5921000),['BA32']);
  // Wellington CBD (NZTM2000 ~1748800, 5427900) -> BQ31
  assert.deepEqual(nzTopoSheets(1748000,5427000,1749500,5428500),['BQ31']);
  // Christchurch CBD (NZTM2000 ~1570500, 5180100) -> BX24
  assert.deepEqual(nzTopoSheets(1570000,5179500,1571000,5180500),['BX24']);
  // Row boundary BH -> BJ (skips BI)
  assert.deepEqual(nzTopoSheets(1757000,5657000,1758000,5659000),['BH32','BJ32']);
  // Seam spanning 2x2 sheets
  assert.deepEqual(nzTopoSheets(1755500,5945500,1756500,5946500),['AZ31','AZ32','BA31','BA32']);
  // Out of NZ range
  assert.deepEqual(nzTopoSheets(0,0,1000,1000),[]);
});
test('global DSM provider selection prioritizes national extents and avoids out-of-bounds calls',()=>{
  assert.deepEqual(dsmCandidates({lat:52.37,lon:4.89}),['nl']);             // Amsterdam
  assert.deepEqual(dsmCandidates({lat:48.858,lon:2.294}),['fr']);           // Paris
  assert.deepEqual(dsmCandidates({lat:59.91,lon:10.75}),['no']);            // Oslo
  assert.deepEqual(dsmCandidates({lat:46.20,lon:6.14}),['ch','fr']);        // Geneva border: CH first, FR fallback
  assert.deepEqual(dsmCandidates({lat:50.85,lon:5.69}),['nl','be','fr']);   // Maastricht border: NL -> BE -> FR
  assert.deepEqual(dsmCandidates({lat:50.94,lon:6.96}),['de_nrw','fr']);   // Cologne: NRW directly (skips NL)
  assert.deepEqual(dsmCandidates({lat:52.38,lon:9.73}),['de_ni']);         // Hanover: Lower Saxony directly
  assert.deepEqual(dsmCandidates({lat:50.09,lon:14.42}),['cz']);           // Prague: Czechia CUZK DMP OK
  assert.deepEqual(dsmCandidates({lat:51.22,lon:4.41}),['be']);            // Antwerp: Flanders directly (skips NL)
  assert.deepEqual(dsmCandidates({lat:-36.85,lon:174.76}),['nz']);          // Auckland
  assert.deepEqual(dsmCandidates({lat:53.54,lon:-113.49}),[]);              // Edmonton (uses NRCan HRDEM)
  assert.deepEqual(dsmCandidates({lat:35.68,lon:139.77}),[]);               // Tokyo (no open DSM)
  assert.match(wcsDsmUrl('nl',[121000,487000,121800,487800],400,400),/coverageId=dsm_05m.*scaleSize=X\(400\),Y\(400\)/);
  assert.match(wcsDsmUrl('be',[152000,211700,152800,212500],400,400),/coverage=DHMVII_DSM_1m.*crs=EPSG:31370/);
  assert.match(wcsDsmUrl('de_nrw',[356100,5644800,356900,5645600],400,400),/COVERAGEID=nw_dom.*SCALESIZE=x\(400\),y\(400\)/);
  assert.match(wcsDsmUrl('de_ni',[551600,5802600,552400,5803400],400,400),/COVERAGEID=ni_dom1.*SCALESIZE=x\(400\),y\(400\)/);
  assert.match(wcsDsmUrl('cz',[1604000,6460000,1605000,6461000],400,400),/dmp\/ImageServer\/exportImage.*bboxSR=3857.*pixelType=F32/);
  assert.match(wcsDsmUrl('cz_1g',[1604000,6460000,1605000,6461000],400,400),/dmp1g\/ImageServer\/exportImage/);
  assert.match(wcsDsmUrl('fr',[647800,6861800,648600,6862600],400,400),/IGNF_LIDAR-HD_MNS.*crs=EPSG:2154/);
  assert.match(wcsDsmUrl('fr_hi',[2.288,48.854,2.300,48.862],400,400),/bbox=48\.854,2\.288,48\.862,2\.3/);
  assert.match(wcsDsmUrl('no',[261600,6648000,262400,6648800],400,400),/coverage=nhm_dom_topo_25833.*crs=EPSG:25833/);
  assert.deepEqual(dsmCoverage({lat:53.54,lon:-113.49},true),{dsm:'NRCan HRDEM',dsmRes:null});
  assert.deepEqual(dsmCoverage({lat:47.37,lon:8.54},false),{dsm:'swisstopo swissSURFACE3D',dsmRes:0.5});
  assert.deepEqual(dsmCoverage({lat:50.94,lon:6.96},false),{dsm:'Geobasis NRW DOM1',dsmRes:1});
  assert.deepEqual(dsmCoverage({lat:52.38,lon:9.73},false),{dsm:'LGLN Niedersachsen DOM1',dsmRes:1});
  assert.deepEqual(dsmCoverage({lat:50.09,lon:14.42},false),{dsm:'ČÚZK DMP OK 0.5 m',dsmRes:0.5});
  assert.deepEqual(dsmCoverage({lat:51.22,lon:4.41},false),{dsm:'Digitaal Vlaanderen DHMV II',dsmRes:1});
  assert.deepEqual(dsmCoverage({lat:48.858,lon:2.294},false),{dsm:'IGN LiDAR HD MNS',dsmRes:0.5});
  assert.deepEqual(dsmCoverage({lat:-36.85,lon:174.76},false),{dsm:'LINZ 1 m DSM',dsmRes:1});
  assert.deepEqual(dsmCoverage({lat:35.68,lon:139.77},false),{dsm:'',dsmRes:null});
});
test('tile queue preserves result order while limiting concurrent work',async()=>{
  let active=0,peak=0;
  const results=await mapLimited([4,1,3,2],2,async n=>{
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setTimeout(resolve,n));
    active--;
    return n*2;
  });
  assert.equal(peak,2);
  assert.deepEqual(results,[8,2,6,4]);
});
test('recent site eviction respects pins, byte budget and newest oversized site',()=>{
  const rows=Array.from({length:11},(_,key)=>({key,usedAt:key,bytes:12,pinned:key===0}));
  assert.deepEqual(evictions(rows),[2,1]);
  assert.deepEqual(evictions(rows,24),[8,7,6,5,4,3,2,1]);
  assert.deepEqual(evictions(rows,1),[9,8,7,6,5,4,3,2,1]);
});

import {overviewIndices} from '../render-budget.js';
import {meshArrays} from '../terrain-mesh.js';
test('regional display simplifies slopes with complete seams and upward faces',()=>{
  const nx=17,ny=9,z=Float32Array.from({length:nx*ny},(_,i)=>i%nx+Math.floor(i/nx));
  const idx=overviewIndices({nx,ny,z},16*8*6);
  assert.equal(idx.length,64*3);
  let area=0;
  for(let i=0;i<idx.length;i+=3) {
    const [a,b,c]=idx.slice(i,i+3);
    const dx=k=>k%nx-a%nx,dy=k=>Math.floor(k/nx)-Math.floor(a/nx);
    const cross=dy(b)*dx(c)-dx(b)*dy(c);
    assert.ok(cross>0);
    area+=cross/2;
  }
  assert.equal(area,128);
  for(let j=0;j<ny;j++) assert.ok(idx.includes(j*nx+8));
});

test('rough blocks and holes retain their original triangles',()=>{
  const g={nx:25,ny:9,cell:20,zmin:0,zmax:40,z:new Float32Array(225)};
  g.z[28]=40;
  g.z[37]=NaN;
  const before=g.z.slice(),full=meshArrays(g).index;
  const idx=overviewIndices(g,full.length);
  assert.ok(idx.includes(28) && !idx.includes(37));
  assert.equal(full.length-idx.length,288);
  assert.deepEqual(g.z,before);
  assert.equal(overviewIndices({nx:4,ny:4,z:new Float32Array(16)},54),null);
});

test('northern Canada uses the 2 m satellite surface only without lidar, and never calls it lidar',async()=>{
  const {readFileSync}=await import('node:fs');
  const core=readFileSync(new URL('../terrain-core.js',import.meta.url),'utf8').replace(/\r\n/g,'\n'), app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  const pick=(name,end)=>core.slice(core.indexOf(name),core.indexOf(end,core.indexOf(name))+end.length).replace('export ','');
  const inNorth=new Function(pick('export const inNorth','-58;')+'return inNorth')();
  assert.ok(inNorth({lat:67.6,lon:-135.9}) && inNorth({lat:66.2,lon:-65.7}));
  assert.ok(!inNorth({lat:53.52,lon:-113.54}) && !inNorth({lat:65,lon:-150}) && !inNorth({lat:65,lon:25}));
  const share=new Function(pick('export function shareInside','/ points.length;\n}')+'return shareInside')();
  const box={type:'Polygon',coordinates:[[[0,0],[2,0],[2,2],[0,2],[0,0]],[[.5,.5],[1,.5],[1,1],[.5,1],[.5,.5]]]};
  assert.equal(share([[1.5,1.5],[3,3]],[box]),.5);
  assert.equal(share([[.75,.75]],[box]),0);                          // inside the hole
  assert.equal(share([[1.5,1.5]],[]),0);
  assert.match(core,/lidarCells < z\.length \* SAT_BELOW/);
  assert.match(app,/'Satellite 2 m'/);
  assert.match(app,/Polar Geospatial Center/);
});

import {lzw} from '../cog-lite.js';
test('cog-lite lzw rejects corrupt out-of-range codes cleanly',()=>{
  // 9-bit code 256 (100000000) then 9-bit code 300 (100101100) -> 0x80, 0x4b, 0x00
  const badFirst=new Uint8Array([0x80,0x4b,0x00]);
  assert.throws(()=>lzw(badFirst,4),/Invalid LZW code/);
  // 9-bit 256 (100000000), 65 (001000001), 300 (100101100) -> 0x80, 0x10, 0x65, 0x80
  const badGap=new Uint8Array([0x80,0x10,0x65,0x80]);
  assert.throws(()=>lzw(badGap,4),/Invalid LZW code/);
});

test('cog-lite evicts failed block promises and build-worker preserves bcTiles and preview isolation',async()=>{
  const {readFileSync}=await import('node:fs');
  const cog=readFileSync(new URL('../cog-lite.js',import.meta.url),'utf8');
  const bw=readFileSync(new URL('../build-worker.js',import.meta.url),'utf8');
  const tc=readFileSync(new URL('../terrain-core.js',import.meta.url),'utf8');
  assert.match(cog,/bp\.catch\(\(\)\s*=>\s*\{\s*if\s*\(this\.blocks\.get\(idx\)\s*===\s*bp\)\s*this\.blocks\.delete\(idx\);/);
  assert.match(cog,/Unsupported GeoTIFF transform/);
  assert.match(bw,/'bcTiles'/);
  assert.match(bw,/preview:\s*true/);
  assert.match(bw,/z30P\.catch\(\(\)\s*=>\s*\{\}\)/);
  assert.match(tc,/if\s*\(!preview\)\s*warmed\?\.groundStop\?\.abort\(\)/);
  assert.match(tc,/Math\.floor\(n\s*\/\s*nx\)\s*!==\s*row/);
});
