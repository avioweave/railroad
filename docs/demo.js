// AvioWeave Railroad demo: pick a track layout, usage, ties, season, a trestle, a signal aspect and a consist; the
// crossing gates come down as the train approaches. window.demo is the test API (see test/browser-demo.mjs).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as RR from '../src/index.js';

const $ = (id) => document.getElementById(id);
const errors = [];
addEventListener('error', (e) => errors.push(String(e.message || e)));
addEventListener('unhandledrejection', (e) => errors.push(String(e.reason?.message || e.reason)));

const canvas = $('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
} catch (e) {
  document.querySelector('.nogl').hidden = false;
  throw e;
}
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.info.autoReset = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 9000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.495;

const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a5440, 1.1);
const sun = new THREE.DirectionalLight(0xfff2dc, 2.2);
sun.position.set(-300, 420, 260);
scene.add(hemi, sun);

// ---------------------------------------------------------------------------------------------- options
const S = { layout: 'curve', usage: 'active', ties: 'wood', rail: '136RE', season: 'summer', trestle: 'timber', aspect: 'clear', sigtype: 'color-light',
  consist: 'freight', speed: 30, time: 'day', quality: 'medium', view: 'overview', running: true };
for (const [k, v] of new URLSearchParams(location.hash.slice(1))) if (k in S) S[k] = k === 'speed' ? +v : k === 'running' ? v !== '0' : v;
for (const a of Object.keys(RR.SIGNAL_ASPECTS)) { const o = document.createElement('option'); o.value = a; o.textContent = RR.SIGNAL_ASPECTS[a].name.toLowerCase(); $('aspect').append(o); }
{ const o = document.createElement('option'); o.value = 'auto'; o.textContent = 'automatic (block)'; $('aspect').prepend(o); }

// ---------------------------------------------------------------------------------------------- layouts
const SEASON = { summer: { snow: 0, leaves: 0 }, fall: { snow: 0, leaves: 0.8 }, winter: { snow: 0.85, leaves: 0 } };
const QUARTER_MILE = RR.HORN.whistlePost;

// bridge structure for each "Bridge" choice, and a depth/span-length profile matching its real scale: trestles
// cross deep valleys, a deck girder or concrete box is a short span over a creek, a through truss a river.
const BRIDGE = {
  none: null,
  timber: { structure: 'trestle', depth: 14, spanLength: 14 },
  steel: { structure: 'steel-trestle', depth: 24, spanLength: 30 },
  'deck-girder': { structure: 'deck-girder', depth: 6, spanLength: 25 },
  'through-truss': { structure: 'through-truss', depth: 11, spanLength: 70 },
  'concrete-box': { structure: 'concrete-box', depth: 4, spanLength: 9 },
};

function singleGraph(path) {
  return RR.graphFrom({ a: [path.x[0], path.y[0], path.z[0]], b: [path.x[path.n - 1], path.y[path.n - 1], path.z[path.n - 1]] },
    [{ id: 'main', a: 'a', b: 'b', path }], []);
}

// split edge `id` at arc lengths s0 < s1 into three edges; the middle one is returned (the graph is re-linked)
function splitEdge(g, id, s0, s1) {
  const e = g.edges.get(id);
  const n0 = id + '#0', n1 = id + '#1';
  const a = e.path.at(s0), b = e.path.at(s1);
  g.nodes.set(n0, { id: n0, x: a.x, y: a.y, z: a.z, kind: 'bridge_start' });
  g.nodes.set(n1, { id: n1, x: b.x, y: b.y, z: b.z, kind: 'bridge_end' });
  const pieces = [[id + '/a', e.a, n0, 0, s0], [id + '/br', n0, n1, s0, s1], [id + '/b', n1, e.b, s1, e.path.length]];
  g.edges.delete(id);
  for (const [pid, pa, pb, x0, x1] of pieces) g.edges.set(pid, { ...e, id: pid, a: pa, b: pb, path: e.path.slice(x0, x1) });
  for (const sw of g.switches) {
    const fix = (x) => (x === id ? (sw.node === e.a ? id + '/a' : id + '/b') : x);
    sw.trunk = fix(sw.trunk); sw.legs = sw.legs.map(fix);
  }
  for (const end of g.ends) if (end.edge === id) end.edge = end.node === e.a ? id + '/a' : id + '/b';
  g.link();
  return id + '/br';
}

function buildLayout() {
  let graph, start, switchNode = null, features;
  const L = S.layout;
  if (L === 'straight' || L === 'curve' || L === 's') {
    const path = RR.trackPath(RR.shapePoints(L, 1100, 320), { spline: 'none' });
    graph = singleGraph(path);
    start = { edge: 'main', node: 'a' };
    features = { milepost: 60, whistle: 120, crossing: 120 + QUARTER_MILE, signal: 300, depot: 640, shed: 1000, trestle: [790, 930], trestleEdge: 'main' };
  } else if (L === 'turnout') {
    const t = RR.turnoutGraph({ approach: 520, length: 560, number: 10 });
    graph = t.graph; start = { edge: 'approach', node: 'a' }; switchNode = 'n';
    features = { milepost: 40, whistle: null, crossing: 260, signal: 480, depot: 640, shed: 1000, trestle: [790, 930], trestleEdge: 'straight', dwarf: 530 };
  } else if (L === 'crossover') {
    const t = RR.crossoverGraph({ length: 1000, number: 10 });
    graph = t.graph; start = { edge: 't1a', node: 'a1' }; switchNode = 'A';
    features = { milepost: 40, whistle: null, crossing: 230, signal: 380, depot: 700, shed: 920, trestle: null };
  } else {
    graph = RR.yardLadderGraph({ tracks: 5, lead: 420, length: 260, number: 8 });
    start = { edge: 'lead', node: 'a' }; switchNode = 'S0';
    features = { milepost: 40, whistle: null, crossing: 210, signal: 380, tower: 470, shed: 760, trestle: null, dwarf: 430 };
  }
  const line = RR.routeThrough(graph, start.edge, start.node, () => 0).path;
  let trestle = null;
  const bridge = BRIDGE[S.trestle] ?? BRIDGE.timber;
  if (bridge && features.trestle) {
    // the trestle edge's own arc lengths: the line and the edge share the start up to the switch
    const e = graph.edges.get(features.trestleEdge);
    const off = features.trestleEdge === 'straight' ? 520 : 0;
    const [s0, s1] = features.trestle.map((s) => s - off);
    if (e && s0 > 1 && s1 < e.path.length - 1) {
      const br = splitEdge(graph, features.trestleEdge, s0, s1);
      if (start.edge === features.trestleEdge) start = { ...start, edge: features.trestleEdge + '/a' };
      const structure = bridge.structure;
      const spans = Math.max(1, Math.round((s1 - s0) / bridge.spanLength));
      const c = line.at((features.trestle[0] + features.trestle[1]) / 2);
      graph.bridges.push({ id: 'trestle', edges: [br], length: s1 - s0, structure, spans, at: [c.x, c.z] });
      // at a turnout, the diverging leg shares the same span (same arc-length offset from the switch node as the
      // straight leg): without its own bridge span it would render as plain ballast over the bridge's footprint
      if (L === 'turnout') {
        const de = graph.edges.get('diverging');
        if (de && s0 > 1 && s1 < de.path.length - 1) {
          const brD = splitEdge(graph, 'diverging', s0, s1);
          graph.bridges.push({ id: 'trestle-diverging', edges: [brD], length: s1 - s0, structure, spans, at: [c.x, c.z] });
        }
      }
      graph.link();
      trestle = { s0: features.trestle[0], s1: features.trestle[1], center: c };
    }
  }
  return { graph, start, switchNode, features, line, trestle };
}

// ---------------------------------------------------------------------------------------------- terrain
function makeGround(layout) {
  const pts = layout.line.points(20);
  const T = layout.trestle;
  const D = (BRIDGE[S.trestle] ?? BRIDGE.timber).depth, R = 66;
  const distTrack = (x, z) => { let d = Infinity; for (const p of pts) d = Math.min(d, (p[0] - x) ** 2 + (p[2] - z) ** 2); return Math.sqrt(d); };
  const ground = (x, z) => {
    let y = -0.55 + 0.18 * Math.sin(x * 0.07) * Math.cos(z * 0.05);
    const dt = distTrack(x, z);
    const ramp = Math.min(1, Math.max(0, (dt - 25) / 110));
    y += ramp * (Math.sin(x * 0.004 + 1) * Math.cos(z * 0.005) * 9 + Math.sin(x * 0.013) * Math.sin(z * 0.011) * 2.5 + 3);
    if (T) {
      const r = Math.hypot(x - T.center.x, z - T.center.z);
      const f = Math.max(0, 1 - r / R);
      y -= D * f * f * (3 - 2 * f);
      // a wide flat valley floor around the trestle (no hills in the way of the side view)
      const k = Math.min(1, Math.max(0, (r - R) / 140));
      y = Math.min(y, -0.55 - D * f * f * (3 - 2 * f) + k * 30);
    }
    return y;
  };
  // cache: the trestle and the ballast toes ask the same spots many times
  const cache = new Map();
  const fn = (x, z) => { const k = Math.round(x * 2) + ',' + Math.round(z * 2); let v = cache.get(k); if (v === undefined) { v = ground(x, z); cache.set(k, v); } return v; };
  const c = layout.line.at(layout.line.length / 2);
  const size = 2600, seg = 220;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate(c.x, 0, c.z);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3);
  const season = S.season;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = ground(x, z);
    p.setY(i, y - 0.06);
    const n = 0.5 + 0.25 * Math.sin(x * 0.0123 + z * 0.0071) + 0.25 * Math.sin(z * 0.0191 - x * 0.0057 + 1.3);
    let rgb = season === 'winter' ? [0.86, 0.88, 0.92] : season === 'fall' ? [0.42 + 0.1 * n, 0.4, 0.2] : [0.27 + 0.08 * n, 0.42 + 0.08 * n, 0.18];
    if (y < -4 && season !== 'winter') rgb = [0.36, 0.33, 0.25];
    col.set(rgb, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'ground';
  return { mesh, fn };
}

// a road across the track at the crossing (crown at the top of rail, sloping down to the ground)
function makeRoad(at, yaw, groundFn) {
  const w = RR.CROSSING ? 7.3 : 7.3, pos = [], idx = [];
  const ax = Math.cos(yaw), az = -Math.sin(yaw);      // the crossing's local x axis in world
  const tx = -Math.sin(yaw), tz = -Math.cos(yaw);
  for (let i = 0; i <= 60; i++) {
    const u = -150 + i * 5;
    const cx = at.x + ax * u, cz = at.z + az * u;
    const g = groundFn(cx, cz);
    const k = Math.min(1, Math.max(0, (Math.abs(u) - 6) / 30));
    const y = (at.y + RR.TRACK.railTop - 0.005) * (1 - k) + (g + 0.05) * k;
    for (const s of [-1, 1]) pos.push(cx + tx * s * w / 2, y, cz + tz * s * w / 2);
  }
  for (let i = 0; i < 60; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x3d3e40, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }));
  m.name = 'road';
  return m;
}

// ---------------------------------------------------------------------------------------------- the world
const W = { group: null, layer: null, layout: null, consist: null, crossing: null, signal: null, dwarf: null, rigs: [], route: null, train: { s: 0, dir: 1, wait: 0 }, clock: 0, groundFn: null };

function place(obj, line, s, side = 1) {
  const a = line.at(s);
  obj.position.set(a.x, a.y + RR.TRACK.railTop, a.z);
  obj.rotation.y = Math.atan2(-a.tx, -a.tz) + (side < 0 ? Math.PI : 0);
  return obj;
}

const CONSISTS = {
  freight: 'road-switcher*2, boxcar*3, covered-hopper*2, tank*2, gondola, flatcar, hopper*3, centerbeam, intermodal, caboose',
  local: 'road-switcher, boxcar*2, tank, gondola, caboose',
  passenger: 'road-6, coach*5',
  coal: 'road-6*2, hopper*12',
};

function disposeTree(o) { o.traverse((c) => { if (c.geometry && !c.userData.sharedGeo && c.geometry.type !== 'BoxGeometry') c.geometry.dispose(); }); }

function rebuildWorld() {
  if (W.group) { scene.remove(W.group); disposeTree(W.group); W.layer?.dispose(); W.consist?.dispose(); }
  const t0 = performance.now();
  const layout = buildLayout();
  W.layout = layout;
  const G = new THREE.Group(); G.name = 'world';
  const ground = makeGround(layout);
  W.groundFn = ground.fn;
  G.add(ground.mesh);
  const layer = RR.buildTrack(layout.graph, { usage: S.usage, ties: S.ties, rail: S.rail, quality: S.quality, season: SEASON[S.season], ground: ground.fn, seed: 7 });
  // the layout's own usage: graph edges come in active; apply the chosen usage to all of them
  for (const t of layer.tracks) t.e.usage = S.usage;
  G.add(layer.group);
  W.layer = layer;
  const f = layout.features, line = layout.line;
  // crossing with its road, a bungalow beside it, whistle post a quarter mile before
  W.crossing = RR.createCrossing({ tracks: S.layout === 'crossover' ? 2 : 1 });
  place(W.crossing.group, line, f.crossing);
  if (S.layout === 'crossover') W.crossing.group.position.add(new THREE.Vector3(line.at(f.crossing).nx * RR.TRACK.trackCenters / 2, 0, line.at(f.crossing).nz * RR.TRACK.trackCenters / 2));
  G.add(W.crossing.group);
  const ca = line.at(f.crossing);
  G.add(makeRoad(ca, W.crossing.group.rotation.y, ground.fn));
  const bung = place(RR.createBungalow({ offset: 9 }), line, f.crossing + 18); G.add(bung);
  if (f.whistle != null) G.add(place(RR.createWhistlePost(), line, f.whistle));
  G.add(place(RR.createMilepost({ mile: 52 }), line, f.milepost));
  W.signal = RR.createSignal({ type: S.sigtype, heads: 2, aspect: S.aspect === 'auto' ? 'clear' : S.aspect });
  place(W.signal.group, line, f.signal); G.add(W.signal.group);
  W.dwarf = null;
  if (f.dwarf) { W.dwarf = RR.createSignal({ type: 'dwarf', aspect: 'stop' }); place(W.dwarf.group, line, f.dwarf, -1); W.dwarf.group.rotation.y += Math.PI; G.add(W.dwarf.group); }
  if (f.depot) G.add(place(RR.createDepot({ name: 'Riverton', seed: 3 }), line, f.depot));
  if (f.shed) G.add(place(RR.createShed({ seed: 4 }), line, f.shed));
  if (f.tower) G.add(place(RR.createYardTower({ seed: 5, offset: 30 }), line, f.tower, -1));
  // consist
  W.consist = RR.createConsist(CONSISTS[S.consist], { seed: 11 });
  G.add(W.consist.group);
  for (const r of W.rigs) r.dispose();
  W.rigs = [RR.locomotiveLights(W.consist.cars[0]), RR.endOfTrainLight(W.consist.cars[W.consist.cars.length - 1])];
  for (const c of W.consist.cars) if (c.userData.kind === 'caboose') {
    const rig = new RR.LightRig(c); const m = c.userData.lamps;
    rig.add('marker:l', { pos: m.markerL, color: 0xff2a1a, size: 0.25, minPx: 4 }); rig.add('marker:r', { pos: m.markerR, color: 0xff2a1a, size: 0.25, minPx: 4 });
    W.rigs.push(rig);
  }
  W.group = G;
  scene.add(G);
  const keep = !S.running && W.train.parked ? W.train.s : null;     // a parked train stays where it was
  newRoute(true);
  if (keep != null) { W.train.s = Math.min(keep, W.route.path.length); W.consist.place(W.route.path, W.train.s, 1); }
  layer.update(camera, { budget: Infinity });
  W.buildMs = performance.now() - t0;
  applyTime();
}

function newRoute(reset) {
  W.route = RR.routeThrough(W.layout.graph, W.layout.start.edge, W.layout.start.node, (n) => W.layer.switchState(n));
  // a bumping post at the end of the route stops the train short of it
  const lastEdge = W.route.edges[W.route.edges.length - 1];
  const end = W.layout.graph.ends.find((x) => x.edge === lastEdge && x.bumper);
  W.route.stopAt = end ? W.route.path.length - end.inset - 2 : null;
  if (reset) { W.train.s = W.consist.length + 30; W.train.wait = 0; W.consist._s = null; }
  W.consist.place(W.route.path, W.train.s, 1);
}

// ---------------------------------------------------------------------------------------------- per frame
function step(dt) {
  W.clock += dt;
  const T = W.train, path = W.route.path;
  const v = S.running ? S.speed / 3.6 : 0;
  if (T.wait > 0) { T.wait -= dt; if (T.wait <= 0) newRoute(true); }
  else {
    T.s += v * dt;
    const limit = W.route.stopAt ?? Infinity;
    if (T.s >= limit) { T.s = limit; T.wait = 4; }
    else if (v > 0 && T.s > path.length - 2) newRoute(true);
  }
  W.consist.place(path, Math.min(T.s, path.length), 1);
  // crossing: warning from about 25 s out (at least 60 m) until the last car clears
  const cs = W.layout.features.crossing, d = cs - T.s;
  const on = (d > 0 && d < Math.max(60, 25 * v)) || (d <= 0 && d > -(W.consist.length + 3));
  W.crossing.setActive(on);
  W.crossing.update(dt, W.clock);
  // automatic block signal: stop while the train is in the block past the signal
  if (S.aspect === 'auto') {
    const sg = W.layout.features.signal, rear = T.s - W.consist.length;
    const asp = T.s > sg && rear < sg + 600 ? 'stop' : T.s > sg - 1500 && T.s < sg && rear < sg ? 'clear' : 'clear';
    if (W.signal.aspect !== asp) W.signal.setAspect(asp);
  }
  W.signal.update(W.clock);
  if (W.dwarf) W.dwarf.setAspect(W.layer.switchState(W.layout.switchNode) ? 'restricting' : 'stop');
  W.layer.animate(dt);
  for (const r of W.rigs) r.update(W.clock, camera, canvas.clientHeight || 800);
  if (S.view === 'chase') chase();
}

function frame(dt, draw = true) {
  step(dt);
  W.layer.update(camera);
  if (draw) {
    controls.update();
    renderer.render(scene, camera);
  }
}

// ---------------------------------------------------------------------------------------------- views
function look(name) {
  S.view = name;
  $('view').value = name;
  const line = W.layout.line, f = W.layout.features;
  const set = (pos, tgt) => { camera.position.copy(pos); controls.target.copy(tgt); camera.lookAt(tgt); controls.update(); };
  const P = (s, side = 0, up = 0, along = 0) => { const a = line.at(s); return new THREE.Vector3(a.x - a.nx * side + a.tx * along, a.y + up, a.z - a.nz * side + a.tz * along); };
  if (name === 'overview') { const a = P(line.length * 0.45); set(a.clone().add(new THREE.Vector3(95, 70, 120)), a); }
  else if (name === 'trackside') set(P(f.signal - 60, 4.2, 1.7), P(f.signal + 120, 0, 1.2));
  else if (name === 'detail') set(P(f.signal + 40, 1.6, 1.8), P(f.signal + 46, -0.2, 0.2));
  else if (name === 'crossing') { const a = line.at(f.crossing), yaw = W.crossing.group.rotation.y; const ax = Math.cos(yaw), az = -Math.sin(yaw); set(new THREE.Vector3(a.x + ax * 22 - Math.sin(yaw) * 2, a.y + 2.0, a.z + az * 22 - Math.cos(yaw) * 2), new THREE.Vector3(a.x, a.y + 1.8, a.z)); }
  else if (name === 'signal') set(P(f.signal - 22, -1.2, 2.6), P(f.signal, 2.6, 4.4));
  else if (name === 'trestle') { const t = W.layout.trestle; if (t) { const s = (t.s0 + t.s1) / 2; const c = P(s, 46, 0, -18); c.y = W.groundFn(c.x, c.z) + 3; set(c, P(s, 0, -4)); } else look('overview'); return; }
  else if (name === 'depot') set(P((f.depot ?? f.tower ?? f.signal) - 10, -28, 5), P((f.depot ?? f.tower ?? f.signal) + 2, 9, 2));
  else if (name === 'switch') { const n = W.layout.graph.nodes.get(W.layout.switchNode || ''); if (n) set(new THREE.Vector3(n.x + 6, n.y + 6.5, n.z + 12), new THREE.Vector3(n.x - 2, n.y, n.z - 26)); else look('overview'); return; }
  else if (name === 'altitude') { const a = P(line.length * 0.5); set(a.clone().add(new THREE.Vector3(500, 900, 700)), a); }
  else if (name === 'chase') chase();
}

function chase() {
  const lead = W.consist.cars[0];
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(lead.quaternion);
  const tgt = lead.position.clone().addScaledVector(fwd, 10).add(new THREE.Vector3(0, 2, 0));
  const pos = lead.position.clone().addScaledVector(fwd, 30).add(new THREE.Vector3(-fwd.z * 5.5, 3.5, fwd.x * 5.5));
  camera.position.copy(pos); controls.target.copy(tgt); camera.lookAt(tgt);
}

function applyTime() {
  const t = S.time;
  const sky = t === 'day' ? 0x9cc4e8 : t === 'dusk' ? 0x6a6f8e : 0x0e1a2e;
  scene.background = new THREE.Color(sky);
  scene.fog = new THREE.Fog(sky, 900, 5200);
  hemi.intensity = t === 'day' ? 1.1 : t === 'dusk' ? 0.55 : 0.16;
  sun.intensity = t === 'day' ? 2.2 : t === 'dusk' ? 0.8 : 0.05;
  sun.color.set(t === 'dusk' ? 0xffb27a : 0xfff2dc);
  for (const r of W.rigs) r.enabled = t !== 'day' || true;
}

// ---------------------------------------------------------------------------------------------- UI
function syncUI() {
  for (const k of ['layout', 'usage', 'ties', 'rail', 'season', 'trestle', 'aspect', 'sigtype', 'consist', 'time', 'quality', 'view']) $(k).value = S[k];
  $('speed').value = S.speed; $('speedOut').textContent = `${S.speed} km/h`;
  $('run').textContent = S.running ? 'Pause train' : 'Run train';
  $('throw').disabled = !W.layout?.switchNode;
  $('trestle').disabled = !W.layout?.features.trestle;
}
function writeHash() {
  const p = new URLSearchParams();
  for (const k of ['layout', 'usage', 'ties', 'rail', 'season', 'trestle', 'aspect', 'consist', 'time', 'quality', 'view']) p.set(k, S[k]);
  history.replaceState(null, '', '#' + p);
}
function set(o) {
  const rebuild = ['layout', 'usage', 'ties', 'rail', 'trestle', 'quality', 'consist', 'sigtype'].some((k) => k in o && o[k] !== S[k]);
  const firstBuild = !W.group;
  Object.assign(S, o);
  // only snap the camera to a canned view on the very first build or an explicit view change: rebuilding the
  // world for any other control (layout, usage, ties, season, ...) must preserve the user's OrbitControls view
  if (rebuild || firstBuild) { rebuildWorld(); if (firstBuild) look(S.view); }
  if ('season' in o) { W.layer.setSeason(SEASON[S.season]); if (!rebuild) rebuildWorld(); }
  if ('aspect' in o && S.aspect !== 'auto') W.signal.setAspect(S.aspect);
  if ('time' in o) applyTime();
  if ('view' in o) look(S.view);
  syncUI(); writeHash();
}
for (const k of ['layout', 'usage', 'ties', 'rail', 'season', 'trestle', 'aspect', 'sigtype', 'consist', 'time', 'quality', 'view'])
  $(k).addEventListener('change', () => set({ [k]: $(k).value }));
$('speed').addEventListener('input', () => { S.speed = +$('speed').value; $('speedOut').textContent = `${S.speed} km/h`; });
$('run').addEventListener('click', () => { S.running = !S.running; W.train.parked = !S.running; syncUI(); });
$('throw').addEventListener('click', () => { const n = W.layout.switchNode; if (n) W.layer.setSwitch(n, W.layer.switchState(n) ? 0 : 1); });

function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

function statsText() {
  const st = W.layer.stats(), info = renderer.info.render;
  return `chunks near ${st.near} / mid ${st.mid} / far ${st.far}, ties ${st.ties}\n` +
    `switches ${st.switches}, bridges ${st.bridges}, bumpers ${st.bumpers}\n` +
    `draw calls ${info.calls}, triangles ${(info.triangles / 1000).toFixed(0)}k\n` +
    `crossing ${W.crossing.state}, signal ${W.signal.aspect}`;
}

// ---------------------------------------------------------------------------------------------- start
let paused = false, last = performance.now(), statT = 0;
function loop(now) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (!paused) {
    frame(dt);
    statT += dt;
    if (statT > 0.5) { statT = 0; $('stats').textContent = statsText(); }
  }
  requestAnimationFrame(loop);
}

resize();
set({});
look(S.view);
syncUI();
window.demo = {
  ready: true, errors, S, W, RR, THREE, scene, camera, renderer,
  set, look,
  /** stop the train with its front at arc length s of the route (out of the way of a view) */
  parkTrain(s) { S.running = false; W.train.parked = true; W.train.s = Math.min(s, W.route.path.length - 3); W.train.wait = 0; W.consist.place(W.route.path, W.train.s, 1); syncUI(); },
  pause() { paused = true; }, resume() { paused = false; last = performance.now(); },
  /** run the simulation for `seconds` with step dt (no drawing), then draw once */
  advance(seconds, dt = 1 / 30) { const n = Math.max(1, Math.round(seconds / dt)); for (let i = 0; i < n; i++) frame(dt, false); W.layer.update(camera, { budget: Infinity }); controls.update(); renderer.render(scene, camera); },
  render() { W.layer.update(camera, { budget: Infinity }); controls.update(); renderer.render(scene, camera); return renderer.info.render.calls; },
  stats() { return { ...W.layer.stats(), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, crossing: W.crossing.state, gateAngle: W.crossing.gateAngle, aspect: W.signal.aspect, colors: W.signal.colors, train: W.train.s, buildMs: W.buildMs }; },
};
setTimeout(() => requestAnimationFrame(loop), 300);
