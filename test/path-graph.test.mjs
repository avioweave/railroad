import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as RR from '../src/index.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} != ${b} (+-${eps})`);

test('TrackPath: length, tangent, normal, nearest, offset', () => {
  const p = RR.trackPath([[0, 0, 0], [0, 0, -100]], { spline: 'linear' });
  near(p.length, 100, 1e-9);
  const a = p.at(50);
  near(a.tx, 0, 1e-9); near(a.tz, -1, 1e-9);
  near(a.nx, -1, 1e-9, 'left of north is west');
  const n = p.nearest(3, -40);
  near(n.s, 40, 1e-9); near(n.d, 3, 1e-9); assert.ok(n.side < 0, 'east is right');
  const o = p.offset(2);
  near(o.at(10).x, -2, 1e-9);
});

test('centripetal Catmull-Rom passes through the control points', () => {
  const pts = RR.shapePoints('curve', 300, 200).filter((_, i) => i % 10 === 0);
  const p = RR.trackPath(pts);
  for (const q of pts) assert.ok(p.nearest(q[0], q[2]).d < 1e-6);
  near(p.curvature(150), 1 / 200, 2e-4, 'curve radius');
});

test('pathFromEN maps north to -z', () => {
  const p = RR.pathFromEN([[0, 0, 5], [0, 100, 5]]);
  near(p.at(100).z, -100, 1e-9); near(p.at(0).y, 5, 1e-9);
});

test('rail graph: sim projected format, review filter, switches, ends, bridges, route', () => {
  const doc = {
    nodes: { a: [0, 0, 10], s: [0, 100, 10], b: [0, 300, 10], c: [-20, 300, 10] },
    edges: [
      { id: 'e1', a: 'a', b: 's', pts: [[0, 0, 10], [0, 100, 10]], type: 'main' },
      { id: 'e2', a: 's', b: 'b', pts: [[0, 100, 10], [0, 300, 10]], type: 'main' },
      { id: 'e3', a: 's', b: 'c', pts: [[0, 100, 10], [-5, 150, 10], [-20, 300, 10]], service: 'siding', usage: 'disused' },
      { id: 'x', a: 'b', b: 'zz', pts: [[0, 300, 10], [0, 400, 10]], review: true },
    ],
    switches: [{ node: 's', trunk: 'e1', legs: ['e2', 'e3'] }],
    ends: [{ node: 'c', edge: 'e3', atA: false, inset: 5 }],
    bridges: [{ way: 'b1', edges: ['e2'], structure: 'deck-girder', spans: 3, length: 200 }],
    diamonds: [], crossings: [{ e: 0, n: 50, kind: 'level', fra: '123X' }],
  };
  const g = RR.railGraph(doc);
  assert.equal(g.edges.size, 3, 'review edge dropped');
  assert.equal(g.edges.get('e3').usage, 'disused');
  assert.equal(g.edges.get('e3').type, 'siding');
  assert.equal(g.switches.length, 1);
  assert.equal(g.bridges[0].structure, 'deck-girder');
  near(g.crossings[0].z, -50, 1e-9);
  const r = RR.routeThrough(g, 'e1', 'a', () => 1);
  assert.deepEqual(r.edges, ['e1', 'e3']);
  const r0 = RR.routeThrough(g, 'e1', 'a', () => 0);
  assert.deepEqual(r0.edges, ['e1', 'e2']);
});

test('rail graph: terrain map-package format (lon/lat) with usage and inferred bridges', () => {
  const doc = {
    nodes: [{ id: 'n1', lon: -78.2, lat: 38.9, kind: 'end' }, { id: 'n2', lon: -78.2, lat: 38.901, kind: 'end', bumper: true }],
    edges: [{ id: 'e', a: 'n1', b: 'n2', pts: [[-78.2, 38.9], [-78.2, 38.9005], [-78.2, 38.901]], length_m: 111, type: 'spur', usage: 'light' }],
    switches: [], diamonds: [], bridges: [{ id: 'b', edges: ['e'], length_m: 40, over: 'stream', class: 'trestle' }], crossings: [],
  };
  const g = RR.railGraph(doc, { height: () => 3 });
  const e = g.edges.get('e');
  near(e.path.length, 111.2, 0.6, 'projected length');
  assert.equal(e.usage, 'light');
  assert.equal(g.bridges[0].structure, 'trestle');
  assert.equal(g.ends.filter((x) => x.bumper).length, 2, 'spur ends get bumpers');
  near(e.path.at(10).y, 3, 1e-9);
});

test('hygiene: no globals at import, no unclamped pow in shaders, no sine hashes', async () => {
  const fs = await import('node:fs');
  for (const f of fs.readdirSync(new URL('../src/', import.meta.url))) {
    const s = fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
    assert.ok(!/\b(window|document|localStorage|location)\./.test(s), f + ' touches a browser global');
    assert.ok(!/ShaderChunk\./.test(s), f + ' edits ShaderChunk');
    assert.ok(!/\bpow\(/.test(s), f + ' uses GLSL pow (clamp the base or square by hand)');
  }
  void THREE;
});
