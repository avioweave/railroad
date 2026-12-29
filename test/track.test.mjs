import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as RR from '../src/index.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} != ${b} (+-${eps})`);
const byName = (g, n) => g.children.find((c) => c.name === n);
function instancePositions(im) {
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), out = [];
  for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); p.setFromMatrixPosition(m); out.push([p.x, p.y, p.z]); }
  return out;
}

test('tie count follows the spacing; disused track is missing some', () => {
  const p = RR.trackPath(RR.shapePoints('straight', 400));
  const L = 300;
  for (const [ties, sp] of [['wood', RR.TIE_TYPES.wood.spacing], ['concrete', RR.TIE_TYPES.concrete.spacing]]) {
    const g = RR.buildTrackPiece(p, 50, 50 + L, { tier: 'near', ties, usage: 'active' });
    const n = byName(g, 'ties').count;
    near(n, L / sp, 1.01, ties);
    assert.equal(byName(g, 'plates').count, 2 * n);
  }
  const act = byName(RR.buildTrackPiece(p, 50, 350, { usage: 'active' }), 'ties').count;
  const dis = byName(RR.buildTrackPiece(p, 50, 350, { usage: 'disused' }), 'ties').count;
  assert.ok(dis < act * 0.97 && dis > act * 0.7, `disused ${dis} of ${act}`);
});

test('seeded determinism and chunk independence', () => {
  const p = RR.trackPath(RR.shapePoints('curve', 400, 220));
  const a = instancePositions(byName(RR.buildTrackPiece(p, 0, 200, { usage: 'disused', seed: 5 }), 'ties'));
  const b = instancePositions(byName(RR.buildTrackPiece(p, 0, 200, { usage: 'disused', seed: 5 }), 'ties'));
  assert.deepEqual(a, b, 'same seed, same ties');
  const c = instancePositions(byName(RR.buildTrackPiece(p, 0, 200, { usage: 'disused', seed: 6 }), 'ties'));
  assert.notDeepEqual(a, c, 'another seed differs');
  // cut in two chunks: the same ties in the same places
  const h1 = instancePositions(byName(RR.buildTrackPiece(p, 0, 93.3, { usage: 'disused', seed: 5 }), 'ties'));
  const h2 = instancePositions(byName(RR.buildTrackPiece(p, 93.3, 200, { usage: 'disused', seed: 5 }), 'ties'));
  assert.deepEqual([...h1, ...h2], a);
});

test('rails sit at the gauge: inner railhead faces 1435 mm apart, top of rail at railTop', () => {
  const p = RR.trackPath([[0, 0, 0], [0, 0, -50]], { spline: 'linear' });
  const g = RR.buildTrackPiece(p, 0, 50, { tier: 'near' });
  const pos = byName(g, 'rails').geometry.attributes.position;
  const H = RR.trackHeights();
  let top = -Infinity; const headX = [];
  for (let i = 0; i < pos.count; i++) { top = Math.max(top, pos.getY(i)); }
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > top - 0.02) headX.push(pos.getX(i));
  near(top, RR.TRACK.railTop, 1e-6, 'top of rail');
  const inner = Math.min(...headX.filter((x) => x > 0)) - Math.max(...headX.filter((x) => x < 0));
  near(inner, RR.TRACK.gauge, 0.002, 'gauge between the railheads');
  assert.ok(H.tieTop < H.railBase && H.ballastTop < H.tieTop);
});

test('tiers: near has instanced ties, mid a tie band, far one ribbon', () => {
  const p = RR.trackPath(RR.shapePoints('curve', 300, 200));
  const names = (t) => RR.buildTrackPiece(p, 0, 96, { tier: t }).children.map((c) => c.name).sort().join(',');
  assert.equal(names('near'), 'ballast,plates,rails,ties');
  assert.equal(names('mid'), 'ballast,rails,tieband');
  assert.equal(names('far'), 'far');
  const light = RR.buildTrackPiece(p, 0, 96, { usage: 'light' }).children.map((c) => c.name);
  assert.ok(light.includes('joints') && light.includes('weeds'));
});

test('TrackLayer streams by distance and picks tiers', () => {
  const L = RR.buildTrack(RR.shapePoints('straight', 4000), { quality: 'medium', radius: 1800 });
  L.update({ x: 0, z: 0 }, { budget: Infinity });
  const st = L.stats();
  assert.ok(st.near > 0 && st.mid > 0 && st.far > 0, JSON.stringify(st));
  assert.ok(st.chunks < L.tracks[0].chunks.length, 'chunks beyond the radius are not built');
  L.update({ x: 0, z: -1900 }, { budget: Infinity });
  assert.ok(L.tracks[0].chunks[0].obj === null || L.tracks[0].chunks[0].tier !== 'near');
  L.dispose();
});

test('turnout: long switch ties under both tracks, points move, frog found', () => {
  const t = RR.createTurnout({ number: 10 });
  const sp = t.layer.sw.get('n');
  assert.ok(sp.frogD > 15 && sp.frogD < 40, 'frog ' + sp.frogD);
  // a tie near the frog on the straight leg is longer than a plain tie
  const chunk = t.layer.tracks.find((x) => x.e.id === 'straight').chunks[0].obj;
  const ties = byName(chunk, 'ties');
  const m = new THREE.Matrix4(), s = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Vector3();
  let longest = 0;
  for (let i = 0; i < ties.count; i++) { ties.getMatrixAt(i, m); m.decompose(p, q, s); longest = Math.max(longest, s.x); }
  assert.ok(longest > RR.TIE_TYPES.wood.length + 1, 'switch ties ' + longest);
  const b0 = sp.blades[0].position.clone();
  t.setPoints(1);
  assert.ok(sp.blades[0].position.distanceTo(b0) > 0.02, 'points moved');
});

test('crossover and yard ladder build with their switches', () => {
  const x = RR.createCrossover({});
  assert.equal(x.layer.sw.size, 2);
  const y = RR.createYardLadder({ tracks: 4 });
  assert.equal(y.graph.switches.length, 4);
  assert.equal(y.layer.bumpers.size, 4);
  // yard tracks end parallel to the lead
  const yt = y.graph.edges.get('yard2').path;
  near(yt.at(yt.length - 1).tx, 0, 1e-3);
});

test('trestle follows a curve: bents on the path, square to it, spaced to the span, heights from terrain', () => {
  const p = RR.trackPath(RR.shapePoints('curve', 400, 150));
  const ground = (x, z) => -12 + 0.02 * x;
  const t = RR.createTrestle(p, ground, { kind: 'timber', from: 100, to: 300 });
  assert.ok(t.bents.length >= Math.ceil(200 / RR.TRESTLE.timber.bentSpacing) + 1);
  for (let i = 0; i < t.bents.length; i++) {
    const b = t.bents[i];
    assert.ok(p.nearest(b.x, b.z).d < 1e-6, 'bent on the path');
    const a = p.at(b.s);
    near(Math.cos(b.yaw), a.tz, 1e-9); near(Math.sin(b.yaw), a.tx, 1e-9);
    near(b.height, b.y - b.ground, 1e-9);
    if (i) assert.ok(b.s - t.bents[i - 1].s <= RR.TRESTLE.timber.bentSpacing + 1e-9, 'spacing');
  }
  const st = RR.createTrestle(p, () => -30, { kind: 'steel', from: 50, to: 350 });
  assert.ok(st.bents.length >= 4 && st.bents.every((b) => b.height > 20 || b === st.bents[0] || b === st.bents.at(-1)));
});

test('bridge builder: truss and girder merge into a few meshes', () => {
  const p = RR.trackPath([[0, 0, 0], [0, 0, -240]], { spline: 'linear' });
  const g = RR.buildBridge(p, { structure: 'through-truss', spans: 4 }, () => -15);
  assert.ok(g.children.length <= 6, 'meshes ' + g.children.length);
  near(RR.deckLevel(), RR.TRACK.railTop - 0.1857 - RR.TIE_TYPES.bridge.plate - RR.TIE_TYPES.bridge.height, 1e-9);
});
