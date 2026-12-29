import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as RR from '../src/index.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} != ${b} (+-${eps})`);

test('signal aspects light the right lamps', () => {
  const s = RR.createSignal({ heads: 2, aspect: 'approach-medium' });
  assert.deepEqual(s.colors, ['yellow', 'green']);
  const lit = (h) => h.lenses.filter((l) => l.glow.visible).map((l) => l.fixed);
  assert.deepEqual(lit(s.heads[0]), ['yellow']);
  assert.deepEqual(lit(s.heads[1]), ['green']);
  s.setAspect('stop');
  assert.deepEqual(s.heads.map(lit), [['red'], ['red']]);
  s.setAspect('dark');
  assert.deepEqual(s.heads.map(lit), [[], []]);
  const sl = RR.createSignal({ type: 'searchlight', heads: 1, aspect: 'restricting' });
  assert.deepEqual(sl.colors, ['flash-red']);
  sl.update(0.1); const on = sl.heads[0].lenses[0].glow.visible;
  sl.update(0.6); assert.notEqual(sl.heads[0].lenses[0].glow.visible, on, 'flashing');
  const br = RR.createSignal({ mount: 'bridge', tracks: 3, heads: 1, aspect: 'clear' });
  assert.equal(br.heads.length, 3);
  assert.throws(() => s.setAspect('nonsense'));
});

test('crossing: flashers first, gates down after the delay, up again, hooks fire', () => {
  const c = RR.createCrossing({ tracks: 2 });
  let down = 0, up = 0;
  c.onGateDown = () => down++; c.onGateUp = () => up++;
  assert.equal(c.state, 'idle');
  c.setActive(true);
  let t = 0;
  const run = (sec) => { for (let i = 0; i < sec * 20; i++) { t += 0.05; c.update(0.05, t); } };
  run(RR.CROSSING.gate.delay - 0.2);
  assert.equal(c.gateAngle, 1, 'gates wait at least 3 s after the flashers start');
  assert.ok(c.flashers.some((f) => f.glow.visible), 'flashers on');
  run(RR.CROSSING.gate.lowerTime + 1);
  assert.equal(c.state, 'down'); assert.equal(c.gateAngle, 0); assert.equal(down, 1);
  // the arm is horizontal: its tip is at gate height
  const arm = c.gates[0].arm;
  near(arm.rotation.z, 0, 1e-9);
  c.setActive(false);
  run(RR.CROSSING.gate.riseTime);
  assert.equal(c.state, 'idle'); assert.equal(up, 1);
  assert.ok(c.flashers.every((f) => !f.glow.visible), 'flashers off');
});

test('rolling stock: dimensions, couplers, trucks', () => {
  for (const t of [...RR.CAR_TYPES, ...RR.LOCO_MODELS]) {
    const u = RR.createUnit(t, { seed: 1, load: false });
    const S = RR.ROLLING_STOCK[t];
    near(u.userData.len + RR.COUPLER.gap, S.len, 1e-9, t);
    near(u.userData.truckC * 2, S.truckCenters, 1e-9, t);
    const box = new THREE.Box3().setFromObject(u.children[0].levels[0].object);
    assert.ok(box.max.y <= S.height + 0.5 &&      // brake wheels, horns and stacks stand a little proud
       box.max.y >= S.height * 0.75, `${t} height ${box.max.y.toFixed(2)} vs ${S.height.toFixed(2)}`);
    assert.ok(box.min.y > -0.05, t + ' wheels on the rail');
    assert.ok(box.max.z - box.min.z <= S.len + 0.2, t + ' length');
  }
});

test('seeded variety: one type looks alike, numbers and graffiti differ, and repeat per seed', () => {
  const a = RR.createCar('boxcar', { seed: 1 }), b = RR.createCar('boxcar', { seed: 2 });
  const color = (u) => u.children[0].levels[0].object.children.find((m) => m.material?.color && m.name === '').material.color.getHex();
  assert.equal(color(a), color(b), 'same road, same paint');
  assert.notEqual(a.userData.number, b.userData.number);
  assert.equal(RR.createCar('boxcar', { seed: 1 }).userData.number, a.userData.number);
  const i1 = RR.decalImage({ marks: 'WCVX 123456', seed: 9, graffiti: 1 }), i2 = RR.decalImage({ marks: 'WCVX 123456', seed: 9, graffiti: 1 });
  assert.deepEqual(i1.data, i2.data, 'decal bytes repeat');
  const i3 = RR.decalImage({ marks: 'WCVX 123456', seed: 10, graffiti: 1 });
  assert.notDeepEqual(i1.data, i3.data);
});

test('consist: trucks on the rails through a curve, couplers about a meter apart', () => {
  const p = RR.trackPath(RR.shapePoints('curve', 900, 200));
  const c = RR.createConsist('road-switcher*2, boxcar, hopper, tank, caboose', { seed: 4 });
  assert.equal(c.cars.length, 6);
  c.place(p, 600, 1);
  const w = new THREE.Vector3();
  for (const u of c.cars) {
    u.updateMatrixWorld(true);
    for (const T of u.userData.trucks) {
      T.getWorldPosition(w);
      assert.ok(p.nearest(w.x, w.z).d < 0.05, 'truck center on the track centerline');
    }
  }
  for (let i = 1; i < c.cars.length; i++) {
    const A = c.cars[i - 1], B = c.cars[i];
    const fa = new THREE.Vector3(0, 0, A.userData.len / 2).applyMatrix4(A.matrixWorld);
    const fb = new THREE.Vector3(0, 0, -B.userData.len / 2).applyMatrix4(B.matrixWorld);
    near(fa.distanceTo(fb), RR.COUPLER.gap, 0.15, 'coupler gap');
  }
  assert.ok(Math.abs(c.cars[0].position.y - RR.TRACK.railTop) < 1e-9, 'y = path height + top of rail');
});

test('structures build', () => {
  for (const f of ['createWhistlePost', 'createMilepost', 'createShed', 'createDepot', 'createYardTower', 'createBungalow', 'createBumper', 'createDerail']) {
    const g = RR[f]({ mile: 52, name: 'Riverton', seed: 2 });
    const box = new THREE.Box3().setFromObject(g);
    assert.ok(!box.isEmpty() && box.max.y > 0.5, f);
  }
  const d = RR.createDepot();
  near(d.userData.platformHeight, 8 * 0.0254, 1e-9);
});
