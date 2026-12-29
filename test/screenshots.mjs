// README screenshots from the demo (GPU): node test/screenshots.mjs <base url of docs/> [--gpu]
// Writes docs/screenshots/*.png (convert to JPEG afterwards).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://127.0.0.1:18771/docs/';
const browser = await chromium.launch({ headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(base, { waitUntil: 'load' });
await page.waitForFunction(() => window.demo && window.demo.ready);
await page.addStyleTag({ content: '#panel, .home { display: none !important; }' });
await page.evaluate(() => window.demo.pause());
fs.mkdirSync('docs/screenshots', { recursive: true });
const shots = {
  // a freight on the timber trestle seen from the valley
  hero: () => { const d = window.demo; d.set({ layout: 'curve', trestle: 'timber', usage: 'active', consist: 'freight', season: 'fall', time: 'day' }); const t = d.W.layout.trestle; d.parkTrain(t.s1 + 40); d.look('trestle'); },
  crossing: () => { const d = window.demo; d.set({ layout: 'curve', season: 'summer', consist: 'local' }); d.parkTrain(d.W.layout.features.crossing + 14); d.W.crossing.setActive(true); for (let i = 0; i < 300; i++) d.W.crossing.update(0.05, i * 0.05); d.look('crossing'); },
  disused: () => { const d = window.demo; d.set({ usage: 'disused', season: 'summer' }); d.parkTrain(1e9); d.look('detail'); },
  steel: () => { const d = window.demo; d.set({ usage: 'active', trestle: 'steel', consist: 'coal' }); const t = d.W.layout.trestle; d.parkTrain(t.s1 + 30); d.look('trestle'); },
  yard: () => { const d = window.demo; d.set({ layout: 'yard', trestle: 'none', consist: 'local' }); d.parkTrain(330); d.look('switch'); },
  signal: () => { const d = window.demo; d.set({ layout: 'curve', trestle: 'timber', aspect: 'approach-medium', consist: 'freight' }); d.parkTrain(1e9); d.look('signal'); },
  night: () => { const d = window.demo; d.set({ time: 'night', aspect: 'clear', consist: 'passenger' }); d.parkTrain(d.W.layout.features.signal - 40); d.look('chase'); },
};
for (const [name, fn] of Object.entries(shots)) {
  await page.evaluate(`(${fn})()`);
  await page.evaluate(() => window.demo.advance(0.2, 0.05));
  await page.screenshot({ path: `docs/screenshots/${name}.png` });
  console.log('shot', name);
}
await browser.close();
