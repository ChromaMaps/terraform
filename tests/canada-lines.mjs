import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeSkPipe,osmPipe,FEDERAL,alreadyMapped,osmWanted,regulatedHere,onStream,qcStream,chnStream,touches,AREAS,canadaWater,skPipelines} from '../canada-lines.js';

test('Saskatchewan records keep licence, owner, status, substance and name',()=>{
  const p=normalizeSkPipe({LICENCENUMBER:'PL-13013',LICENCETYPE:'Pipeline',OWNERNAME:'WHITECAP RESOURCES INC.',PIPELINENAME:'Rafferty CO2',SEGMENTNUMBER:1,SEGMENTSTATUS:'Operating',SUBSTANCE:'Miscellaneous Gases',SUBSTANCEQUALIFIER:'Carbon Dioxide - Gas',SEGMENTCONSTRUCTIONDATE:'2013-05-01'});
  assert.deepEqual([p.lic,p.line,p.st,p.sub,p.qual,p.built,p.src],['PL-13013','1','Operating','Miscellaneous Gases','Carbon Dioxide - Gas','2013-05-01','SK']);
  assert.equal(normalizeSkPipe(null),null);
});
test('OpenStreetMap: oil and gas mainlines only, never water, plant piping or planned lines',()=>{
  assert.equal(osmPipe({substance:'oil',usage:'transmission',operator:'Enbridge'},'Enbridge Line 3 Replacement','w1').sub,'Crude oil');
  assert.equal(osmPipe({diameter:'12 in.',location:'underground'},'Line 21 (Norman Wells Pipeline)','w2').sub,'Not listed');
  assert.equal(osmPipe({substance:'gasoline',operator:'X'},'','w3').sub,'Refined products');
  for(const [t,n] of [[{substance:'water',usage:'transmission'},'Main'],[{substance:'sewage',operator:'City'},''],[{},''],[{substance:'gas'},''],[{substance:'gas',operator:'Domtar',location:'overground'},''],[{substance:'oil',usage:'transmission',proposed:'yes'},'P']])
    assert.equal(osmPipe(t,n,'w'),null,JSON.stringify(t));
});
test('where a regulator publishes lines, only federal mainlines are added, and not twice',()=>{
  assert.ok(regulatedHere([-113.4,53.5,-113.3,53.6]) && regulatedHere([-104.6,50.4,-104.5,50.5]) && !regulatedHere([-97.6,49,-97.5,49.1]));
  for(const n of ['Enbridge Lakehead Pipeline','Trans Mountain Pipeline','Alliance Pipeline','Line 21 (Norman Wells Pipeline)','TC Energy']) assert.match(n,FEDERAL);
  for(const n of ['ATCO Pipelines','Pembina','FortisBC']) assert.doesNotMatch(n,FEDERAL);
  const line=[[-113.4,53.5],[-113.39,53.5]], m=1/110540, off=d=>line.map(([x,y])=>[x,y+d*m]);
  assert.equal(alreadyMapped(line,'Enbridge',[{coords:off(20),owner:'ENBRIDGE PIPELINES INC.'}]),true);
  assert.equal(alreadyMapped(line,'Enbridge',[{coords:off(20),owner:'PEMBINA'}]),false);
  assert.equal(alreadyMapped(line,'Enbridge',[{coords:off(80),owner:'Enbridge'}]),false);
  assert.equal(alreadyMapped(line,'',[{coords:line,owner:''}]),false);
});
test('OpenStreetMap lines stay inside Canada and its near border',()=>{
  assert.ok(osmWanted([-97.6,49,-97.5,49.1]) && osmWanted([-82.4,42.9,-82.3,43]) && !osmWanted([-104,47,-103.9,47.1]) && !osmWanted([2,48,2.1,48.1]));
});
test('watercourse codes: connectors through lakes are not streams',()=>{
  assert.deepEqual([onStream({WATERCOURSE_TYPE:'Stream',PERMANENCY:'Permanent'}),onStream({WATERCOURSE_TYPE:'Stream',PERMANENCY:'Intermittent'}),onStream({WATERCOURSE_TYPE:'Virtual Flow'})],['stream','intermittent',null]);
  assert.deepEqual([qcStream({TYPECE:10,FONCTION:1,PERENNITE:'P'}),qcStream({TYPECE:10,FONCTION:1,PERENNITE:'ZI'}),qcStream({TYPECE:21,FONCTION:2,PERENNITE:'P'}),qcStream({TYPECE:10,FONCTION:2,PERENNITE:'P'})],['stream','intermittent',null,null]);
  assert.deepEqual([chnStream({feature_type:1}),chnStream({feature_type:2}),chnStream({feature_type:6})],['stream',null,null]);
});
test('no request leaves for a site outside the covered provinces, and a dead service gives nothing',async()=>{
  const real=globalThis.fetch; let calls=0;
  globalThis.fetch=async()=>{calls++;throw new Error('down');};
  try {
    assert.deepEqual(await canadaWater([-113.4,53.5,-113.3,53.6]),[]); assert.deepEqual(await skPipelines([-113.4,53.5,-113.3,53.6]),[]); assert.equal(calls,0);
    assert.deepEqual(await canadaWater([-79.4,43.6,-79.3,43.7]),[]); assert.deepEqual(await skPipelines([-103,49.1,-102.9,49.2]),[]); assert.ok(calls>0);
  } finally { globalThis.fetch=real; }
  assert.ok(touches([-79.4,43.6,-79.3,43.7],AREAS.on));
});
test('credits required by the licences are shown, and OpenStreetMap lines carry a warning',()=>{
  const app=readFileSync(new URL('../app.js',import.meta.url),'utf8'), vu=readFileSync(new URL('../viewer-utilities.js',import.meta.url),'utf8');
  for(const re of [/Government of Saskatchewan Standard Unrestricted Use Data Licence \(Version 2\.0\)/,/Open Government Licence – Ontario/,/Gouvernement du Québec, GRHQ \(CC BY 4\.0\)/,/Canadian Hydrospatial Network \(OGL – Canada\)/]) assert.match(app,re);
  assert.match(vu,/Not for locating a pipe/);
});
test('Quebec GRHQ-HR lakes are kept even without streams, and skPipelines signals total failure when requested',async()=>{
  const real=globalThis.fetch;
  globalThis.fetch=async(url)=>{
    if(String(url).includes('GRHQ_HR_REST/MapServer/0')) return new Response(JSON.stringify({features:[]}),{status:200});
    if(String(url).includes('GRHQ_HR_REST/MapServer/1')) return new Response(JSON.stringify({features:[{geometry:{type:'Polygon',coordinates:[[[-73.6,45.5],[-73.5,45.5],[-73.5,45.6],[-73.6,45.5]]]},properties:{TOPONYME:'Lac Test'}}]}),{status:200});
    if(String(url).includes('GRHQ_WMS')) throw new Error('should not fall back when GRHQ_HR has water');
    throw new Error('down');
  };
  try {
    const qc=await canadaWater([-73.6,45.5,-73.5,45.6]);
    assert.equal(qc.length,1);
    assert.equal(qc[0].src,'Quebec GRHQ-HR (lidar)');
    assert.equal(await skPipelines([-103,49.1,-102.9,49.2],{nullOnFail:true}),null);
  } finally { globalThis.fetch=real; }
});
test('context-core guards provincial water polygons, keeps baseTile in tileCache, and evicts failed regional queries',()=>{
  const cc=readFileSync(new URL('../context-core.js',import.meta.url),'utf8');
  assert.match(cc,/const hasProvWater = hydro\.some/);
  assert.match(cc,/if \(wa && !hasProvWater\)/);
  assert.match(cc,/const baseTile = \(z, x, y\) => \{\r?\n  const key = `base\/\$\{z\}\/\$\{x\}\/\$\{y\}`;\r?\n  if \(!tileCache\.has\(key\)\)/);
  assert.match(cc,/return got\.some\(Boolean\) \? got\.flatMap\(l => l \|\| \[\]\) : null;/);
});
