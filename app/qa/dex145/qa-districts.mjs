import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/home/box/.cache/ms-playwright';
process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = '1';
const require = createRequire(import.meta.url);
const { chromium } = require('/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core');
const UX = process.env.UX_URL || 'http://127.0.0.1:8155/';
const ROOT = process.env.QA_ROOT || '/tmp/dex145-qa/districts';
const STARBUCKS = 'wikidata:Q37158';
fs.mkdirSync(ROOT, { recursive: true });
const withT = (p, ms, l) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout '+l)), ms))]);

const browser = await chromium.launch({ headless: true, executablePath: '/usr/bin/google-chrome-stable' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const rec = { issues: [], checks: {} };
try {
  await page.goto(UX, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.body?.dataset?.ready === '1', { timeout: 45000 });
  await withT(page.evaluate(() => { document.getElementById('navDir')?.click(); }), 5000, 'nav');
  await page.waitForFunction(() => typeof window.__udxSetParent === 'function' && typeof window.__udxEt === 'function', { timeout: 20000 });
  try { await page.waitForFunction(() => document.body?.dataset?.full === '1', { timeout: 20000 }); } catch {}
  await withT(page.evaluate((id) => window.__udxSetParent(id), STARBUCKS), 10000, 'setParent');
  await page.waitForTimeout(800);

  const snap = () => page.evaluate(() => ({
    qo: document.getElementById('build')?.textContent?.trim() || '',
    crumbs: (document.getElementById('crumbs')?.innerText || '').trim(),
    subN: (document.getElementById('subN')?.innerText || '').trim(),
    pts: window.__mapPts?.n ?? window.__mapPts?.total ?? null,
    catBtn: (document.getElementById('catBtn')?.innerText || '').trim(),
    thCatLogo: !!(document.querySelector('#thCat img') && document.getElementById('thCat')?.getBoundingClientRect().width > 2),
    rk: [...document.querySelectorAll('#locList .rk, #list .rk')].filter(el => { const r=el.getBoundingClientRect(); return r.width>2 && (el.innerText||'').trim(); }).map(el => el.innerText.trim()).slice(0,5),
    hamburger: !!(document.getElementById('thCat')?.querySelector('svg') && !document.getElementById('thCat')?.querySelector('img') && document.getElementById('thCat')?.getBoundingClientRect().width>2),
    child: /child or subsidiary/i.test(document.getElementById('subLbl')?.innerText || ''),
  }));

  rec.checks.afterSbux = await withT(snap(), 8000, 'snap1');
  const cases = [
    ['cd:0101', 'AL-01'],
    ['cd:0612', 'CA-12'],
    ['sldu:01001', 'AL SD-01'],
    ['sldl:06001', 'CA HD-01'],
  ];
  rec.checks.districts = [];
  for (const [k, label] of cases) {
    const t0 = Date.now();
    await withT(page.evaluate((k) => window.__udxEt(k), k), 8000, 'et '+k);
    await page.waitForTimeout(600);
    const st = await withT(snap(), 8000, 'snap '+k);
    rec.checks.districts.push({ k, label, ms: Date.now()-t0, ...st });
    if (!(st.crumbs||'').length) rec.issues.push(label+' empty crumbs');
  }
  // clear geo
  await withT(page.evaluate(() => document.getElementById('geoX')?.click()), 4000, 'clear');
  await page.waitForTimeout(400);
  rec.checks.afterClear = await withT(snap(), 8000, 'clear-snap');

  console.log(JSON.stringify(rec, null, 2));
  fs.writeFileSync(path.join(ROOT, 'report.json'), JSON.stringify(rec, null, 2));
} catch (e) {
  rec.issues.push(String(e && e.message || e));
  console.error(e);
  fs.writeFileSync(path.join(ROOT, 'report.json'), JSON.stringify(rec, null, 2));
  process.exit(1);
} finally {
  await browser.close();
}
if (rec.issues.length) process.exit(1);
