import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/home/box/.cache/ms-playwright';
process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = '1';

const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require('/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core');

const UX = process.env.UX_URL || 'http://127.0.0.1:8155/';
const ROOT = process.env.QA_ROOT || '/tmp/dex145-qa/preview';
const EXPECT_QO = process.env.EXPECT_QO || 'dex145';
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

function shownBox(pageSel) {
  return `(function(){const el=document.querySelector(${JSON.stringify(pageSel)});if(!el)return false;const r=el.getBoundingClientRect();const cs=getComputedStyle(el);return r.width>8&&r.height>8&&cs.display!=='none'&&cs.visibility!=='hidden'&&!el.hidden;})()`;
}

async function boot(page, { quiet = false } = {}) {
  if (quiet) await page.addInitScript(() => { window.__udxQuietMap = true; });
  await page.goto(UX, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.body?.dataset?.ready === '1', { timeout: 45000 });
  await ev(page, () => {
    document.getElementById('navDir')?.click();
    const p = document.getElementById('panel');
    const g = document.getElementById('bGlobe');
    if (p && p.classList.contains('closed') && g) g.click();
    if (document.body.classList.contains('fltfs')) document.getElementById('bInst')?.click();
  });
  await page.waitForFunction(() => typeof window.__udxSetParent === 'function', { timeout: 20000 });
}

async function setStarbucks(page) {
  try { await page.waitForFunction(() => document.body?.dataset?.full === '1', { timeout: 20000 }); } catch {}
  await ev(page, (id) => {
    if (document.body.classList.contains('fltfs')) document.getElementById('bInst')?.click();
    window.__udxSetParent(id);
    const p = document.getElementById('panel');
    const g = document.getElementById('bGlobe');
    if (p && p.classList.contains('closed') && g) g.click();
  }, STARBUCKS, 15000);
  await page.waitForTimeout(800);
}

async function ensureMap(page) {
  const listv = await ev(page, () => document.body.classList.contains('listv'));
  if (listv) {
    await ev(page, () => document.getElementById('bGlobe')?.click());
    await page.waitForTimeout(400);
  }
}
async function ensureList(page) {
  const listv = await ev(page, () => document.body.classList.contains('listv'));
  if (!listv) {
    await ev(page, () => {
      const p = document.getElementById('panel');
      const g = document.getElementById('bGlobe');
      if (p && p.classList.contains('closed') && g) g.click();
    });
    await page.waitForTimeout(400);
  }
}

async function typeGeo(page, q) {
  await ev(page, () => {
    const gq = document.getElementById('gq');
    gq?.focus();
  });
  await page.waitForTimeout(200);
  await ev(page, (q) => {
    const gq = document.getElementById('gq');
    if (!gq) return;
    gq.value = q;
    gq.dispatchEvent(new Event('input', { bubbles: true }));
  }, q);
  await page.waitForTimeout(700);
  return ev(page, () => {
    const items = [...document.querySelectorAll('#geoMenu .mi, #geofsList .mi, #geofs .mi')].map((el) => ({
      k: el.dataset.k, label: (el.querySelector('.nm')?.innerText || el.innerText || '').trim(),
    }));
    return { items: items.slice(0, 16), n: items.length };
  });
}

async function pickGeo(page, kOrLabel) {
  const picked = await ev(page, (want) => {
    const items = [...document.querySelectorAll('#geoMenu .mi, #geofsList .mi, #geofs .mi')];
    const el = items.find((e) => e.dataset.k === want || (e.innerText || '').toLowerCase().includes(String(want).toLowerCase()));
    if (!el) return null;
    const k = el.dataset.k;
    el.click();
    return k;
  }, kOrLabel);
  await page.waitForTimeout(900);
  return picked;
}

async function inspect(page) {
  return ev(page, () => {
    const shown = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 8 && r.height > 8 && cs.display !== 'none' && cs.visibility !== 'hidden' && !el.hidden;
    };
    const lyr = window.__fm1?.report?.() || null;
    return {
      qo: document.getElementById('build')?.textContent?.trim() || '',
      listv: document.body.classList.contains('listv'),
      crumbs: (document.getElementById('crumbs')?.innerText || '').trim(),
      subN: (document.getElementById('subN')?.innerText || '').trim(),
      bLyrShown: shown(document.getElementById('bLyr')),
      lyrOpen: !!(document.getElementById('lyrRow') && !document.getElementById('lyrRow').hidden),
      lyr,
      gl: window.__fm1 ? window.__fm1.report()?.outline : null,
      pc: document.body.dataset.pcshape || '',
      extras: lyr?.extras ?? null,
      ptsTotal: window.__mapPts?.n ?? window.__mapPts?.total ?? null,
      drawMs: window.__mapPts?.stat?.ms ?? window.__clu?.stat?.ms ?? null,
      inst: (document.getElementById('instSum')?.innerText || document.getElementById('instLbl')?.innerText || '').trim(),
    };
  });
}

async function runOne({ name, browser, contextOptions }) {
  const rec = { name, issues: [], checks: {}, shots: {}, t0: Date.now() };
  const ctx = await browser.newContext(contextOptions);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await boot(page, { quiet: false });
    const qo = await ev(page, () => document.getElementById('build')?.textContent?.trim() || '');
    rec.checks.qo = qo;
    if (qo !== EXPECT_QO) rec.issues.push(`expected ${EXPECT_QO}, got ${qo}`);

    await setStarbucks(page);

    // List view: boundary button hidden
    await ensureList(page);
    const list = await inspect(page);
    rec.checks.list = list;
    rec.shots.list = await shot(page, `${name}/01-list.png`);
    if (list.bLyrShown) rec.issues.push('boundary button visible in list view');

    // Map view: button shown, menu has Postal + School district
    await ensureMap(page);
    await ev(page, () => { document.getElementById('bLyr')?.click(); });
    await page.waitForTimeout(400);
    const menu = await ev(page, () => {
      const row = document.getElementById('lyrRow');
      const btns = [...(row ? row.querySelectorAll('.lbtn') : [])]
        .filter((b) => !b.hidden && !b.classList.contains('round-slot'))
        .map((b) => ({ k: b.dataset.k, label: b.getAttribute('aria-label') || b.title, hasSvg: !!b.querySelector('svg') }));
      return { open: row && !row.hidden, labels: btns, main: document.getElementById('bLyr')?.getAttribute('aria-label') };
    });
    rec.checks.menu = menu;
    rec.shots.menu = await shot(page, `${name}/02-bound-menu.png`);
    const fm = await ev(page, () => window.__fm1?.report?.() || null);
    rec.checks.fmMenu = fm;
    const labels = [...(menu.labels || []).map((b) => (b.label || '')), ...(fm?.expanded || [])].map((t) => String(t).toLowerCase());
    if (!labels.some((s) => s.includes('postal'))) rec.issues.push('Postal missing from map boundary menu: ' + JSON.stringify({labels: menu.labels, expanded: fm?.expanded}));
    if (!labels.some((s) => s.includes('school'))) rec.issues.push('School district missing from map boundary menu: ' + JSON.stringify({labels: menu.labels, expanded: fm?.expanded}));
    const missingIco = (menu.labels || []).filter((b) => !b.hasSvg);
    if (missingIco.length) rec.issues.push('boundary buttons missing icons: ' + JSON.stringify(missingIco));

    // Kansas + schools layer
    if (typeof (await ev(page, () => typeof window.__udxEt)) === 'string' || true) {
      await ev(page, () => window.__udxEt && window.__udxEt('20'), null, 10000);
      await page.waitForTimeout(500);
      // turn on schools
      await ev(page, () => {
        const row = document.getElementById('lyrRow');
        if (row?.hidden) document.getElementById('bLyr')?.click();
      });
      await page.waitForTimeout(200);
      await ev(page, () => {
        const b = document.querySelector('#lyrRow .lbtn[data-k="schools"]');
        b?.click();
      });
      await page.waitForTimeout(1200);
      const sch = await inspect(page);
      rec.checks.schoolsKs = sch;
      rec.shots.schoolsKs = await shot(page, `${name}/03-kansas-schools.png`);
      if (!(sch.crumbs || '').includes('Kansas')) rec.issues.push('Kansas not applied under schools layer: ' + sch.crumbs);
      if ((sch.drawMs || 0) > 2000) rec.issues.push('schools layer draw slow: ' + sch.drawMs);
      if ((sch.extras || 0) < 50) rec.issues.push('expected many Kansas school shapes, extras=' + sch.extras);
    }

    // School name geo: Shawnee Mission
    await ev(page, () => window.__udxEt && window.__udxEt('us'), null, 8000);
    await page.waitForTimeout(300);
    const schMenu = await typeGeo(page, 'Shawnee Mission School District');
    rec.checks.schoolSuggest = schMenu;
    rec.shots.schoolSuggest = await shot(page, `${name}/04-school-suggest.png`);
    const schHit = (schMenu.items || []).find((it) => /shawnee mission/i.test(it.label) && String(it.k || '').startsWith('school:'));
    if (!schHit) rec.issues.push('school name did not appear in geo suggestions: ' + JSON.stringify(schMenu.items));
    else {
      await pickGeo(page, schHit.k);
      const after = await inspect(page);
      rec.checks.schoolPicked = after;
      rec.shots.schoolPicked = await shot(page, `${name}/05-school-picked.png`);
      if (!(after.crumbs || '').toLowerCase().includes('kansas') && !(after.crumbs || '').toLowerCase().includes('shawnee')) {
        rec.issues.push('picked school did not set a named area: ' + after.crumbs);
      }
      if (!after.extras && after.lyr && after.lyr.outline === false && !after.pc) {
        // outline may be in et or extras
      }
      const outlined = await ev(page, () => !!(window.__fm1?.report?.().outline || document.querySelector('#map .leaflet-overlay-pane path')));
      rec.checks.schoolOutline = outlined;
      if (!outlined) rec.issues.push('picked school has no map outline');
    }

    // ZIP 67202 Wichita
    await ev(page, () => {
      const x = document.getElementById('geoX');
      if (x) x.click();
    });
    await page.waitForTimeout(300);
    const zipMenu = await typeGeo(page, '67202');
    rec.checks.zipSuggest = zipMenu;
    rec.shots.zipSuggest = await shot(page, `${name}/06-zip-suggest.png`);
    const zipHit = (zipMenu.items || []).find((it) => String(it.k || '').startsWith('postal:') || /\b67202\b/.test(it.label));
    if (!zipHit) rec.issues.push('ZIP 67202 not in geo suggestions: ' + JSON.stringify(zipMenu.items));
    else {
      await pickGeo(page, zipHit.k);
      await page.waitForTimeout(800);
      const after = await inspect(page);
      rec.checks.zipPicked = after;
      rec.shots.zipPicked = await shot(page, `${name}/07-zip-picked.png`);
      const outlined = await ev(page, () => !!(document.body.dataset.pcshape && document.body.dataset.pcshape !== 'none' && document.body.dataset.pcshape !== 'loading') || !!(window.__pcShape && window.__pcShape.id));
      rec.checks.zipOutline = outlined;
      if (!outlined) rec.issues.push('picked ZIP has no outline (pcshape=' + after.pc + ')');
    }

    rec.errors = errors.slice(0, 10);
  } catch (e) {
    rec.issues.push('ERROR ' + (e && e.message ? e.message : String(e)));
    try { rec.shots.error = await shot(page, `${name}/error.png`); } catch {}
    rec.errors = errors.slice(0, 10);
  } finally {
    rec.ms = Date.now() - rec.t0;
    await page.close().catch(() => {});
    await ctx.close().catch(() => {});
  }
  return rec;
}

const iphone13 = devices['iPhone 13'];
const safariUA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const only = (process.env.QA_ONLY || 'chromium-1440').split(',');
const all = {
  'webkit-iphone13': { name: 'webkit-iphone13', type: 'webkit', context: { ...iphone13 } },
  'webkit-mac-1440': { name: 'webkit-mac-1440', type: 'webkit', context: { viewport: { width: 1440, height: 900 }, userAgent: safariUA, isMobile: false, hasTouch: false } },
  'webkit-mac-1024': { name: 'webkit-mac-1024', type: 'webkit', context: { viewport: { width: 1024, height: 576 }, userAgent: safariUA, isMobile: false, hasTouch: false } },
  'chromium-1440': { name: 'chromium-1440', type: 'chromium', context: { viewport: { width: 1440, height: 900 } } },
  'chromium-390': { name: 'chromium-390', type: 'chromium', context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
};
const runs = only.map((n) => all[n]).filter(Boolean);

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
    console.log(JSON.stringify({ menu: rec.checks.menu, schoolsKs: rec.checks.schoolsKs, schoolSuggest: rec.checks.schoolSuggest, schoolPicked: rec.checks.schoolPicked, zip: rec.checks.zipPicked, zipOutline: rec.checks.zipOutline }, null, 2));
  }
} finally {
  for (const b of Object.values(launched)) await b.close().catch(() => {});
}
report.finished = new Date().toISOString();
fs.writeFileSync(path.join(ROOT, 'report.json'), JSON.stringify(report, null, 2));
console.log('\n==== PREVIEW QA', report.pass ? 'PASS' : 'FAIL', '====');
report.issues.forEach((s) => console.log(' -', s));
if (!report.pass) process.exit(1);
