import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTerrainAnalysis, slopeColour, twiColour, aspectName } from '../terrain-analysis.js';

test('computeTerrainAnalysis measures exact 45-degree plane slope and higher TWI in a valley channel', () => {
  // 21x21 V-shaped valley tilted south, 45-degree walls
  const nx = 21, ny = 21, cell = 10, z = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    z[j * nx + i] = Math.abs(i - 10) * cell - j * 0.5;
  }
  const g = { nx, ny, cell, z, zmin: -10, zmax: 100 };
  const a = computeTerrainAnalysis(g, 64);
  const wall = a.sampleLocal(-50, 0);
  const thalweg = a.sampleLocal(0, 80);
  assert.ok(wall && Math.abs(wall.deg - 45) < 1.5, `expected ~45 deg wall, got ${wall?.deg}`);
  assert.equal(wall.aspect, 'E');
  assert.ok(thalweg && thalweg.twi > wall.twi + 2, `valley channel TWI (${thalweg?.twi}) should exceed wall (${wall?.twi})`);
});

test('slopeColour and twiColour mask below thresholds and return valid RGBA', () => {
  assert.equal(slopeColour(4.9, 5), null);
  assert.ok(slopeColour(30, 5)[0] > 200);
  assert.equal(twiColour(7.5, 8), null);
  assert.ok(twiColour(12, 8)[2] > 100);
  assert.equal(aspectName(0), 'N');
  assert.equal(aspectName(225), 'SW');
});
