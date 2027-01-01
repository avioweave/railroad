// Headless browser check of the demo: every layout / usage / season / trestle / view renders non-blank with no
// console errors or warnings, the crossing gates come down and the signal shows the chosen aspect.
// Usage: node test/browser-demo.mjs <base url of docs/> [out dir] [--gpu] [--quick]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');      // honors NODE_PATH

const base = process.argv[2] || 'http://127.0.0.1:18771/docs/';
const out = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : 'test/out';
const gpu = process.argv.includes('--gpu'), quick = process.argv.includes('--quick');
fs.mkdirSync(out, { recursive: true });
const args = gpu ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ headless: true, args });
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const problems = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|Automatic fallback to software|GL Driver Message/.test(m.text())) problems.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
await page.goto(base + '#view=overview', { waitUntil: 'load' });
await page.waitForFunction(() => window.demo && window.demo.ready, null, { timeout: 120000 }).catch((e) => { console.log(problems.join('\n')); throw e; });
await page.evaluate(() => window.demo.pause());
const glinfo = await page.evaluate(() => { const gl = window.demo.renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
console.log('renderer:', glinfo);

const shots = [];
async function shot(name, setup, seconds = 0.5) {
  const t0 = Date.now();
  const st = await page.evaluate(async ([s, sec]) => {
    const d = window.demo;
    d.set(s);
    if (s.view) d.look(s.view);
    d.advance(sec, 1 / 20);
    // non-blank: count distinct colors and how many pixels differ from the sky
    const c = d.renderer.domElement, gl = d.renderer.getContext();
    const w = c.width, h = c.height, px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const sky = d.scene.background;
    let diff = 0, black = 0; const cols = new Set();
    for (let i = 0; i < px.length; i += 4 * 97) {
      const r = px[i], g = px[i + 1], b = px[i + 2];
      if (Math.abs(r - sky.r * 255) + Math.abs(g - sky.g * 255) + Math.abs(b - sky.b * 255) > 30) diff++;
      if (r + g + b < 12) black++;
      cols.add((r >> 4) * 256 + (g >> 4) * 16 + (b >> 4));
    }
    return { ...d.stats(), diff, black, ncolors: cols.size, samples: Math.floor(px.length / (4 * 97)) };
  }, [setup, seconds]);
  const file = path.join(out, name + '.png');
  await page.screenshot({ path: file });
  shots.push({ name, ms: Date.now() - t0, ...st });
  const bad = st.ncolors < 12 || st.diff < st.samples * 0.2;
  console.log(`${bad ? 'BLANK?' : 'ok    '} ${name.padEnd(26)} calls ${String(st.calls).padStart(4)} tris ${String(Math.round(st.triangles / 1000)).padStart(5)}k near ${st.near} mid ${st.mid} far ${st.far} colors ${st.ncolors} ${Date.now() - t0} ms`);
  if (bad) problems.push('blank-looking frame: ' + name);
  return st;
}

const park = (where) => page.evaluate((w) => { const d = window.demo; d.parkTrain(w === 'end' ? 1e9 : w); }, where);
await page.evaluate(() => window.demo.set({ layout: 'curve' }));
await park('end');
await shot('01-overview-curve', { layout: 'curve', usage: 'active', trestle: 'timber', season: 'summer', time: 'day', view: 'overview' });
await shot('02-detail-active-wood', { view: 'detail' });
await shot('03-detail-concrete', { ties: 'concrete', view: 'detail' });
await shot('04-detail-light', { ties: 'wood', usage: 'light', view: 'detail' });
await shot('05-detail-disused', { usage: 'disused', view: 'detail' });
await shot('06-trackside-disused', { view: 'trackside' });
await shot('07-trestle-timber', { usage: 'active', view: 'trestle' });
await shot('08-trestle-steel', { trestle: 'steel', view: 'trestle' });
await shot('08b-bridge-deck-girder', { trestle: 'deck-girder', view: 'trestle' });
await shot('08c-bridge-through-truss', { trestle: 'through-truss', view: 'trestle' });
await shot('08d-bridge-concrete-box', { trestle: 'concrete-box', view: 'trestle' });
await shot('08e-rail-115RE', { trestle: 'timber', rail: '115RE', view: 'detail' });
await shot('08f-rail-90ASCE', { rail: '90ASCE', view: 'detail' });
await shot('08g-rail-136RE', { rail: '136RE', view: 'detail' });
// crossing: run the train toward it until the gates are down
await page.evaluate(() => { const d = window.demo; d.set({ trestle: 'timber', view: 'crossing', aspect: 'clear' }); d.S.running = true; d.W.train.s = d.W.layout.features.crossing - 300; });
const cross = await shot('09-crossing-gates', { view: 'crossing' }, 24);
if (cross.crossing !== 'down' && cross.crossing !== 'warning') problems.push('crossing did not activate: ' + cross.crossing);
await park('end');
const sig = await shot('10-signal-approach-medium', { aspect: 'approach-medium', view: 'signal' });
if (sig.colors[0] !== 'yellow' || sig.colors[1] !== 'green') problems.push('signal colors wrong: ' + sig.colors);
await shot('11-signal-searchlight-stop', { sigtype: 'searchlight', aspect: 'stop', view: 'signal' });
await shot('12-depot', { sigtype: 'color-light', aspect: 'clear', view: 'depot' });
await page.evaluate(() => { const d = window.demo; d.S.running = true; });
await shot('13-chase', { view: 'chase' }, 2);
if (!quick) {
  await page.evaluate(() => window.demo.set({ layout: 'turnout' }));
  await park(300);
  await shot('14-turnout', { layout: 'turnout', view: 'switch' });
  await page.evaluate(() => { const d = window.demo; d.W.layer.setSwitch(d.W.layout.switchNode, 1); });
  await shot('15-turnout-thrown', { view: 'switch' }, 5);
  await page.evaluate(() => window.demo.set({ layout: 'crossover' }));
  await park(300);
  await shot('16-crossover', { layout: 'crossover', view: 'switch' });
  await page.evaluate(() => window.demo.set({ layout: 'yard' }));
  await park(300);
  await shot('17-yard', { layout: 'yard', view: 'switch' });
  await shot('18-yard-overview', { view: 'overview' });
  await page.evaluate(() => window.demo.set({ layout: 'curve' }));
  await park(200);
  await shot('19-winter', { layout: 'curve', season: 'winter', view: 'trackside' });
  await shot('20-fall', { season: 'fall', view: 'detail' });
  await page.evaluate(() => { window.demo.S.running = true; });
  await shot('21-night-chase', { season: 'summer', time: 'night', view: 'chase' }, 1);
  await shot('22-altitude', { time: 'day', view: 'altitude' });
  await shot('23-s-curve-passenger', { layout: 's', consist: 'passenger', view: 'chase' }, 3);
  await shot('24-low-quality', { quality: 'low', consist: 'freight', view: 'overview' });
}
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ renderer: glinfo, shots, problems }, null, 1));
await browser.close();
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
console.log(`all ${shots.length} views ok, no console errors`);
