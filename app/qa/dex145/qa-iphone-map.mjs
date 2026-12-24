import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/home/box/.cache/ms-playwright';
process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = '1';

const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require('/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core');

const UX = process.env.UX_URL || 'https://ultredex.ultredex.workers.dev/';
const ROOT = process.env.QA_ROOT || '/tmp/dex145-qa/iphone-map';
const EXPECT_QO = process.env.EXPECT_QO || 'dex144';
const STARBUCKS = 'wikidata:Q37158';
fs.mkdirSync(ROOT, { recursive: true });

const withTimeout = (p, ms, label) => Promise.race([
  p,
  new Promise((_, rej) => setTimeout(() => rej(new Error('timeout ' + label + ' ' + ms + 'ms')), ms)),
]);

async function shot(page, file) {
  const dest = path.join(ROOT, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await withTimeout(page.screenshot({ path: dest, fullPage: false, timeout: 8000, animations: 'disabled' }), 10000, 'shot ' + file);
  return dest;
}

async function ev(page, fn, arg, ms = 8000) {
  return withTimeout(page.evaluate(fn, arg), ms, 'eval');
}

async function runOne({ name, browser, contextOptions }) {
  const rec = { name, issues: [], checks: {}, shots: {}, t0: Date.now() };
  const ctx = await browser.newContext({
    ...contextOptions,
    // no __udxQuietMap
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    const tNav = Date.now();
    await page.goto(UX, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => document.body?.dataset?.ready === '1', { timeout: 45000 });
    const qo = await ev(page, () => document.getElementById('build')?.textContent?.trim() || '');
    rec.checks.qo = qo;
    if (qo !== EXPECT_QO) rec.issues.push(`expected ${EXPECT_QO}, got ${qo}`);

    await ev(page, () => {
      document.getElementById('navDir')?.click();
      const p = document.getElementById('panel');
      const g = document.getElementById('bGlobe');
      if (p && p.classList.contains('closed') && g) g.click();
    });
    await page.waitForFunction(() => typeof window.__udxSetParent === 'function' && typeof window.__udxEt === 'function', { timeout: 20000 });
    try { await page.waitForFunction(() => document.body?.dataset?.full === '1', { timeout: 25000 }); } catch {}

    // US Starbucks map
    const tUs = Date.now();
    await ev(page, (id) => { window.__udxSetParent(id); }, STARBUCKS, 15000);
    // ensure map view
    await ev(page, () => {
      if (document.body.classList.contains('listv')) document.getElementById('bGlobe')?.click();
    });
    await ev(page, () => { if (window.__udxEt) window.__udxEt('us'); }, null, 10000);
    await page.waitForTimeout(1500);
    const us = await ev(page, () => {
      const pts = window.__mapPts || window.__clu || {};
      return {
        crumbs: (document.getElementById('crumbs')?.innerText || '').trim(),
        subN: (document.getElementById('subN')?.innerText || '').trim(),
        clusters: window.__clu?.n ?? window.__clu?.bub?.length ?? null,
        clu: window.__clu || null,
        ptsTotal: window.__mapPts?.n ?? window.__mapPts?.total ?? null,
        drawMs: window.__mapPts?.stat?.ms ?? window.__clu?.stat?.ms ?? null,
        zoom: window.x?.getZoom?.() ?? null,
        ready: document.body.dataset.ready,
      };
    }, null, 8000);
    rec.checks.us = { ...us, ms: Date.now() - tUs };
    rec.shots.us = await shot(page, `${name}/01-us-map.png`);
    const usN = us.ptsTotal || (typeof us.clu?.n === 'number' ? us.clu.n : null);
    // 16760 starbucks or cluster count
    if (!us.clu && us.ptsTotal == null) rec.issues.push('US map produced no cluster/point stats');
    if ((us.drawMs || 0) > 2000) rec.issues.push(`US draw slow: ${us.drawMs}ms`);

    // Kansas
    const tKs = Date.now();
    await ev(page, () => window.__udxEt('20'), null, 10000);
    await page.waitForTimeout(800);
    const ks = await ev(page, () => ({
      crumbs: (document.getElementById('crumbs')?.innerText || '').trim(),
      subN: (document.getElementById('subN')?.innerText || '').trim(),
      clu: window.__clu || null,
      ptsTotal: window.__mapPts?.n ?? window.__mapPts?.total ?? null,
      drawMs: window.__mapPts?.stat?.ms ?? window.__clu?.stat?.ms ?? null,
      zoom: window.x?.getZoom?.() ?? null,
      outline: !!document.querySelector('#map path, #map canvas'),
    }), null, 8000);
    rec.checks.kansas = { ...ks, etMs: Date.now() - tKs };
    rec.shots.kansas = await shot(page, `${name}/02-kansas.png`);
    if (Date.now() - tKs > 15000) rec.issues.push(`Kansas apply took ${Date.now() - tKs}ms (possible freeze)`);
    if ((ks.drawMs || 0) > 2000) rec.issues.push(`Kansas draw slow: ${ks.drawMs}ms`);
    if (!(ks.crumbs || '').includes('Kansas')) rec.issues.push(`Kansas crumbs missing: ${ks.crumbs}`);

    // zoom out — crumbs stay Kansas, viewport shows more state clusters
    if (page.viewportSize() && page.viewportSize().width >= 390) {
      await ev(page, () => { try { window.x.setZoom(4, { animate: false }); } catch {} }, null, 5000);
      await page.waitForTimeout(800);
      const zo = await ev(page, () => ({
        crumbs: (document.getElementById('crumbs')?.innerText || '').trim(),
        clu: window.__clu || null,
        ptsTotal: window.__mapPts?.n ?? null,
        drawMs: window.__mapPts?.stat?.ms ?? window.__clu?.stat?.ms ?? null,
        zoom: window.x?.getZoom?.() ?? null,
      }), null, 8000);
      rec.checks.zoomOut = zo;
      rec.shots.zoomOut = await shot(page, `${name}/03-kansas-zoomout.png`);
      if (!(zo.crumbs || '').includes('Kansas')) rec.issues.push(`zoom-out dropped Kansas pin: ${zo.crumbs}`);
    }

    rec.checks.navMs = Date.now() - tNav;
    rec.errors = errors.slice(0, 8);
  } catch (e) {
    rec.issues.push('ERROR ' + (e && e.message ? e.message : String(e)));
    try { rec.shots.error = await shot(page, `${name}/error.png`); } catch {}
    rec.errors = errors.slice(0, 8);
  } finally {
    rec.ms = Date.now() - rec.t0;
    await page.close().catch(() => {});
    await ctx.close().catch(() => {});
  }
  return rec;
}

const iphone13 = devices['iPhone 13'];
const safariUA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

const runs = [
  { name: 'webkit-iphone13', type: 'webkit', context: { ...iphone13 } },
];
if (process.env.QA_EXTRA === '1') {
  runs.push(
    { name: 'webkit-mac-1440', type: 'webkit', context: { viewport: { width: 1440, height: 900 }, userAgent: safariUA, isMobile: false, hasTouch: false } },
    { name: 'webkit-mac-1024', type: 'webkit', context: { viewport: { width: 1024, height: 576 }, userAgent: safariUA, isMobile: false, hasTouch: false } },
    { name: 'chromium-1440', type: 'chromium', context: { viewport: { width: 1440, height: 900 } } },
    { name: 'chromium-390', type: 'chromium', context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  );
}

const report = { ux: UX, expectQo: EXPECT_QO, started: new Date().toISOString(), runs: {}, pass: true, issues: [] };
const launched = {};
try {
  for (const r of runs) {
    if (!launched[r.type]) {
      const engine = r.type === 'webkit' ? webkit : chromium;
      const opts = { headless: true };
      if (r.type === 'chromium') opts.executablePath = '/usr/bin/google-chrome-stable';
      launched[r.type] = await engine.launch(opts);
    }
    console.log('\n==== starting', r.name, '====');
    const rec = await runOne({ name: r.name, browser: launched[r.type], contextOptions: r.context });
    report.runs[r.name] = rec;
    if (rec.issues.length) report.pass = false;
    report.issues.push(...rec.issues.map((s) => `${r.name}: ${s}`));
    console.log('==', r.name, rec.issues.length ? 'FAIL' : 'PASS', rec.ms, 'ms ==');
    rec.issues.forEach((s) => console.log(' -', s));
    console.log('checks', JSON.stringify({ us: rec.checks.us, kansas: rec.checks.kansas, zoomOut: rec.checks.zoomOut }, null, 2));
  }
} finally {
  for (const b of Object.values(launched)) await b.close().catch(() => {});
}
report.finished = new Date().toISOString();
fs.mkdirSync(ROOT, { recursive: true });
fs.writeFileSync(path.join(ROOT, 'report.json'), JSON.stringify(report, null, 2));
console.log('\n==== IPHONE/MAP QA', report.pass ? 'PASS' : 'FAIL', '====');
if (report.issues.length) report.issues.forEach((s) => console.log(' -', s));
if (!report.pass) process.exit(1);
