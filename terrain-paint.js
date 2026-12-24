import {matchesPipe} from './map-tools.js?v=5.10.1';

const OV = { water: '#9cc9e6', wetland: '#bcd8c4', stream: '#6fb0dc', road: '#b9c0c5', roadCase: '#8f989e', rail: '#7d868c', cutline: '#e6dcc4', pipeRow: '#ead6b0', pipe: '#c9782c' };
// Paint water, streams and roads (model coordinates) into a 2D context that already has the model-to-pixel transform.
export function paintLayers(t, show, L) {
  const sx = t.getTransform().a;
  const ring = (o, n) => { t.moveTo(L.pp[2 * o], L.pp[2 * o + 1]); for (let i = 1; i < n; i++) t.lineTo(L.pp[2 * (o + i)], L.pp[2 * (o + i) + 1]); t.closePath(); };
  const lines = (kinds, color, extra = 0, dash = null) => {
    t.strokeStyle = color; t.lineCap = 'round'; t.lineJoin = 'round'; t.setLineDash(dash ? dash.map(d => d / sx) : []);
    for (let i = 0; i < L.lk.length; i++) {
      if (show.marking && L.lw[i] < 7) continue;
      if (L.lk[i] === 6 && !show.allPipes && !matchesPipe(L.lprops?.[i])) continue;
      if (!kinds.includes(L.lk[i]) || L.lb?.[i]) continue;         // bridges are 3D decks, not paint
      t.lineWidth = show.marking ? Math.max(.19,1/sx) : L.lw[i] + extra; t.beginPath();
      for (let q = L.ls[i]; q < L.ls[i + 1]; q++) q === L.ls[i] ? t.moveTo(L.lp[2 * q], L.lp[2 * q + 1]) : t.lineTo(L.lp[2 * q], L.lp[2 * q + 1]);
      t.stroke();
    }
    t.setLineDash([]);
  };
  function polygons(kind) {
    for(let i=0;i<L.rpoly.length;) {
      const id=L.rpoly[i], draw=L.pk[id]===kind;
      if(draw) t.beginPath();
      do {
        if(draw) ring(L.rs[i],L.rs[i+1]-L.rs[i]);
      } while(L.rpoly[++i]===id);
      if(draw) t.fill('evenodd');
    }
  }
  if (show.landuse && show.landuse !== 'off') {                   // muted land use tints, under everything else
    const LU = { 26: '#efe9d4', 25: '#e1ead9', 27: '#d9e3d2', 28: '#ece6da', 24: '#dbe7d3', 20: '#e9e4de', 21: '#ebe2dc', 22: '#e3e1e8', 23: '#ece5d6' };
    for (const kind of [26, 25, 27, 28, 24, 20, 21, 22, 23]) {
      t.fillStyle = show.natural ? ({24:'#71875877',25:'#83925977',26:'#ae985966',27:'#415e4277',28:'#a6896f99'}[kind] || '#87847e44') : LU[kind];
      polygons(kind);
    }
  }
  if (show.water) {
    for (const kind of [11, 10]) {                                // wetlands first, open water on top
      t.fillStyle = kind === 10 ? OV.water : OV.wetland;
      polygons(kind);
    }
    lines([2], OV.stream); lines([3], OV.stream, 0, [6, 5]);
  }
  if (show.rows) lines([5], show.natural ? '#b9ae8177' : OV.cutline);
  if(show.corridors || show.allPipes) lines([6],show.natural?'#d2bb8544':'#ead6b080');
  lines([6],'#433729',-17.8); lines([6],OV.pipe,-18.6);   // corridors, then the pipe centre line (1.4 m)
  const realRoads = show.roadStyle === 'realistic' || (show.roadStyle !== 'model' && show.natural);
  if (realRoads && show.roads) {
    lines([1], '#c2bcb0', 2.4);
    lines([1], '#3b4046', 0.5);
    lines([1], '#4a4f54');
    show.marking=true;
    lines([1], '#e6d59c', 0, [4,6]);
    show.marking=false;
  } else if (show.roads) { lines([1], OV.roadCase, 2.5); lines([1], OV.road); }
  if (show.rails || show.allPipes) {
    lines([4], '#837970', .5);
    lines([4], '#d4c9b8', -1.2, [1, 3]);
  }
}
