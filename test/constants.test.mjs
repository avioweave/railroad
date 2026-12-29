import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as RR from '../src/index.js';

const IN = 0.0254, FT = 0.3048;
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} != ${b} (+-${eps})`);

test('standard gauge and its FRA limits', () => {
  near(RR.TRACK.gauge, 1.4351, 1e-4, 'gauge 4 ft 8.5 in');
  for (const c of [1, 2, 3, 4, 5]) {
    const [lo, hi] = RR.TRACK.gaugeLimits[c];
    assert.ok(lo <= RR.TRACK.gauge && RR.TRACK.gauge <= hi, 'class ' + c);
  }
  near(RR.TRACK.railOffset('136RE'), RR.TRACK.gauge / 2 + 2.9375 * IN / 2, 1e-9);
});

test('tie sizes and spacing', () => {
  near(RR.TIE_TYPES.wood.length, 8.5 * FT, 1e-9);
  near(RR.TIE_TYPES.wood.height, 7 * IN, 1e-9);
  near(RR.TIE_TYPES.wood.width, 9 * IN, 1e-9);
  near(RR.TIE_TYPES.wood.spacing, 19.5 * IN, 1e-9);
  near(RR.TIE_TYPES.concrete.spacing, 24 * IN, 1e-9);
  // 39 ft of wood-tie track holds 24 ties, comfortably above FRA class 4-5 minimum of 12 effective ties
  const per39 = Math.round((39 * FT) / RR.TIE_TYPES.wood.spacing);
  assert.equal(per39, 24);
  assert.ok(per39 >= RR.TRACK.minTiesPer39ft[5]);
});

test('rail sections', () => {
  near(RR.RAIL_SECTIONS['136RE'].height, 0.18574, 1e-4);
  near(RR.RAIL_SECTIONS['136RE'].base, 0.1524, 1e-4);
  near(RR.RAIL_SECTIONS['115RE'].height, 0.16828, 1e-4);
  const p = RR.railProfile('136RE');
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  near(Math.max(...xs) - Math.min(...xs), 6 * IN, 1e-6, 'base width');
  near(Math.max(...ys), 7.3125 * IN, 1e-6, 'height');
});

test('frog angles', () => {
  near(RR.frogAngle(10) * 180 / Math.PI, 5.7248, 1e-3, 'No. 10');
  near(RR.frogAngle(20) * 180 / Math.PI, 2.8642, 1e-3, 'No. 20');
});

test('coupler height inside 49 CFR 231.31 limits; cars inside Plate C', () => {
  assert.ok(RR.COUPLER.height >= 31.5 * IN && RR.COUPLER.height <= 34.5 * IN);
  for (const [k, s] of Object.entries(RR.ROLLING_STOCK)) {
    if (['intermodal', 'centerbeam'].includes(k)) continue;     // double stacks and centerbeams are Plate F / H cars
    assert.ok(s.height <= RR.CLEARANCE.plateC.height + 1e-6, k + ' height');
    assert.ok(s.width <= RR.CLEARANCE.plateC.width + 1e-6, k + ' width');
    assert.ok(s.truckCenters < s.len, k);
  }
});

test('crossing timing follows MUTCD 8D', () => {
  assert.ok(RR.CROSSING.flasher.flashesPerMinute >= 35 && RR.CROSSING.flasher.flashesPerMinute <= 65);
  assert.ok(RR.CROSSING.gate.delay >= 3);
  assert.ok(RR.CROSSING.gate.riseTime <= 12);
  assert.ok(RR.CROSSING.gate.height >= 3.5 * FT && RR.CROSSING.gate.height <= 4.5 * FT);
  near(RR.CROSSING.flasher.spacing, 30 * IN, 1e-9);
});

test('ACCURACY.md cites every constants table', () => {
  const doc = fs.readFileSync(new URL('../docs/ACCURACY.md', import.meta.url), 'utf8');
  for (const k of ['RAIL_SECTIONS', 'TIE_TYPES', 'TRACK', 'TURNOUTS', 'CLEARANCE', 'COUPLER', 'ROLLING_STOCK', 'CROSSING', 'HORN']) assert.ok(doc.includes(k), k);
});
