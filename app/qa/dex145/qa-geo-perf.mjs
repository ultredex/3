import { createRequire } from 'module';
import fs from 'fs';
process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/home/box/.cache/ms-playwright';
process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = '1';
const require = createRequire(import.meta.url);
const { chromium } = require('/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core');
const UX = process.env.UX_URL || 'http://127.0.0.1:8155/';
const withT = (p, ms, l) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout '+l)), ms))]);
const browser = await chromium.launch({ headless: true, executablePath: '/usr/bin/google-chrome-stable' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
try {
  await page.goto(UX, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.body?.dataset?.ready === '1', { timeout: 45000 });
  await page.evaluate(() => document.getElementById('navDir')?.click());
  await page.waitForFunction(() => typeof window.__udxSetParent === 'function' && typeof window.__udxEt === 'function', { timeout: 20000 });
  try { await page.waitForFunction(() => document.body?.dataset?.full === '1', { timeout: 20000 }); } catch {}
  await page.evaluate((id) => window.__udxSetParent(id), 'wikidata:Q37158');
  await page.waitForTimeout(800);
  async function typeAndTime(q) {
    const t0 = Date.now();
    const r = await withT(page.evaluate((q) => {
      const t0 = performance.now();
      const gq = document.getElementById('gq');
      gq.focus(); gq.value = q;
      gq.dispatchEvent(new Event('input', { bubbles: true }));
      const ms1 = +(performance.now()-t0).toFixed(1);
      const keys = [...document.querySelectorAll('#geofs [data-k], #geoMenu [data-k]')].slice(0,8)
        .map(el => ({k:el.getAttribute('data-k'), t:(el.innerText||'').trim().slice(0,70)}));
      return { ms1, n: keys.length, keys };
    }, q), 5000, 'type '+q);
    await page.waitForTimeout(600);
    const r2 = await withT(page.evaluate(() => {
      const keys = [...document.querySelectorAll('#geofs [data-k], #geoMenu [data-k]')].slice(0,12)
        .map(el => ({k:el.getAttribute('data-k'), t:(el.innerText||'').trim().slice(0,70)}));
      return { n: keys.length, keys };
    }), 5000, 'reread '+q);
    return { query: q, wall: Date.now()-t0, ...r, later: r2 };
  }
  const out = { qo: await page.evaluate(() => document.getElementById('build')?.textContent?.trim()) };
  out.shawnee = await typeAndTime('Shawnee Mission School District');
  out.al01type = await typeAndTime('AL 1st congressional district');
  const t0 = Date.now();
  await withT(page.evaluate(() => window.__udxEt('cd:0101')), 8000, 'et');
  await page.waitForTimeout(400);
  out.afterEt = { wall: Date.now()-t0, ...(await page.evaluate(() => ({ crumbs: (document.getElementById('crumbs')?.innerText||'').trim(), subN: (document.getElementById('subN')?.innerText||'').trim() }))) };
  out.zip = await typeAndTime('67202');
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync('/tmp/dex145-qa/geo-perf.json', JSON.stringify(out, null, 2));
} finally {
  await browser.close();
}
