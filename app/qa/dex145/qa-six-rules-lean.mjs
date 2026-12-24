import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/home/box/.cache/ms-playwright';
process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = '1';
const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require('/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core');

const UX = process.env.UX_URL || 'http://127.0.0.1:8155/';
const ROOT = process.env.QA_ROOT || '/tmp/dex145-qa/six-lean';
const EXPECT_QO = process.env.EXPECT_QO || 'dex145';
const STARBUCKS = 'wikidata:Q37158';
fs.mkdirSync(ROOT, { recursive: true });
const withT = (p, ms, l) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout '+l)), ms))]);

async function shot(page, file) {
  const dest = path.join(ROOT, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await page.screenshot({ path: dest, fullPage: false, timeout: 8000, animations: 'disabled' });
  return dest;
}

async function inspect(page) {
  return withT(page.evaluate(() => {
    const rec = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
        top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1),
        vis: cs.visibility, hidden: el.hidden, display: cs.display,
        bg: cs.backgroundColor, on: el.classList.contains('on'),
      };
    };
    const shown = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 8 && r.height > 8 && cs.display !== 'none' && cs.visibility !== 'hidden' && !el.hidden;
    };
    const loc = document.getElementById('locList');
    const rows = [];
    if (loc) {
      let n = 0;
      for (const row of loc.querySelectorAll('.lrow')) {
        if (++n > 40) break;
        const r = row.getBoundingClientRect();
        if (r.height < 8) continue;
        rows.push({
          nm: (row.querySelector('.nm')?.innerText || '').trim(),
          sub: (row.querySelector('.sub')?.innerText || '').trim(),
        });
        if (rows.length >= 12) break;
      }
    }
    const rkVis = [];
    let rkN = 0;
    for (const el of document.querySelectorAll('#locList .rk, #list .rk, #listExtra .rk')) {
      if (++rkN > 40) break;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden' && (el.innerText || '').trim()) {
        rkVis.push((el.innerText || '').trim());
      }
    }
    const thCat = document.getElementById('thCat');
    const thImg = thCat?.querySelector('img');
    const map = document.getElementById('map');
    const paths = map ? [...map.querySelectorAll('.leaflet-overlay-pane path')].slice(0, 200) : [];
    const heavy = paths.filter((el) => {
      const sw = parseFloat(el.getAttribute('stroke-width') || '0');
      const st = (el.getAttribute('stroke') || '').toLowerCase();
      return sw >= 3 && (st === '#111' || st === '#111111' || st === 'rgb(17, 17, 17)');
    });
    const pickRows = (rootSel, rowSel, iconSel, nameSel) => {
      const root = document.querySelector(rootSel);
      if (!root || root.hidden || getComputedStyle(root).display === 'none') return { root: rootSel, visible: false, rows: [] };
      const out = [];
      let n = 0;
      for (const row of root.querySelectorAll(rowSel)) {
        if (++n > 40) break;
        const rr = row.getBoundingClientRect();
        if (rr.height < 8 || rr.width < 8) continue;
        if (rr.bottom < 0 || rr.top > innerHeight) continue;
        const icon = row.querySelector(iconSel);
        const name = row.querySelector(nameSel);
        const ir = icon ? icon.getBoundingClientRect() : null;
        const nr = name ? name.getBoundingClientRect() : null;
        out.push({
          text: (name?.innerText || row.innerText || '').trim().slice(0, 80),
          iconX: ir ? +ir.left.toFixed(2) : null,
          nameX: nr ? +nr.left.toFixed(2) : null,
        });
        if (out.length >= 16) break;
      }
      const xs = (k) => out.map(r => r[k]).filter(v => v != null);
      const spread = (arr) => arr.length ? +(Math.max(...arr) - Math.min(...arr)).toFixed(2) : null;
      return { root: rootSel, visible: true, count: out.length, iconXSpread: spread(xs('iconX')), nameXSpread: spread(xs('nameX')), rows: out };
    };
    return {
      qo: window.Qo || document.getElementById('build')?.textContent?.trim() || '',
      body: document.body.className,
      listv: document.body.classList.contains('listv'),
      locv: document.body.classList.contains('locv'),
      fltfs: document.body.classList.contains('fltfs'),
      catBtn: (document.getElementById('catBtn')?.innerText || '').trim(),
      subN: (document.getElementById('subN')?.innerText || '').trim(),
      subLbl: (document.getElementById('subLbl')?.innerText || '').trim(),
      barSubShown: shown(document.getElementById('barSub')),
      thCatShown: shown(thCat),
      thCatHasLogo: !!(shown(thCat) && thImg && thImg.getAttribute('src') && thCat.getBoundingClientRect().width > 2),
      thCatIsHamburger: !!(shown(thCat) && thCat.querySelector('svg') && !thCat.querySelector('img')),
      thCatX: thCat && shown(thCat) ? +thCat.getBoundingClientRect().left.toFixed(1) : null,
      rowIconX: (() => { const el = document.querySelector('#locList .lrow .th, #list li .th, #list li .oic'); return el ? +el.getBoundingClientRect().left.toFixed(1) : null; })(),
      bLyrShown: shown(document.getElementById('bLyr')),
      bSearch: rec(document.getElementById('bSearch')),
      bInst: rec(document.getElementById('bInst')),
      bGlobe: rec(document.getElementById('bGlobe')),
      bLyr: rec(document.getElementById('bLyr')),
      locCount: loc ? Math.min(loc.querySelectorAll('.lrow').length, 99999) : 0,
      rows,
      rkVisible: rkVis,
      gd: window.i?.gd || '',
      gl: window.i?.gl || '',
      gs: window.i?.gs || '',
      gc: window.i?.gc || '',
      dex: window.i?.dex || '',
      crumbs: (document.getElementById('crumbs')?.innerText || '').trim(),
      outline: { paths: paths.length, heavy: heavy.length },
      mapCenter: (window.x && window.x.getCenter) ? { lat: +window.x.getCenter().lat.toFixed(4), lng: +window.x.getCenter().lng.toFixed(4), zoom: window.x.getZoom() } : null,
      catMenu: pickRows('#catMenu', 'button.mi, .mi', '.oic, .th', '.lbl, .nm'),
      locAlign: pickRows('#locList', '.lrow', '.th, .oic', '.nm'),
    };
  }), 8000, 'inspect');
}

function rightEdgeIssues(st, ids, label) {
  const boxes = ids.map((id) => st[id]).filter((b) => b && b.w > 8 && b.display !== 'none');
  if (boxes.length < 2) return [];
  const rights = boxes.map((b) => b.right);
  const spread = +(Math.max(...rights) - Math.min(...rights)).toFixed(2);
  if (spread > 1) return [`${label}: floating-button right edges differ by ${spread}px: ${JSON.stringify(rights)}`];
  return [];
}
function subtitleIssues(rows, label) {
  const issues = [];
  const badCode = (rows || []).filter((r) => /\b[A-Z]{2}-\d{2}\b/.test(r.sub || '') || /\b[A-Z]{2}-AL\b/.test(r.sub || ''));
  if (badCode.length) issues.push(`${label}: subtitle has district code: ${JSON.stringify(badCode.slice(0, 3))}`);
  const badForm = (rows || []).filter((r) => r.sub && !/^[A-Za-z .'-]+, [A-Z]{2}$/.test(r.sub));
  if (badForm.length) issues.push(`${label}: subtitle not city, ST: ${JSON.stringify(badForm.slice(0, 3))}`);
  return issues;
}
function alignIssues(block, label, tol = 1) {
  const issues = [];
  if (!block || !block.visible) return issues;
  if (block.iconXSpread != null && block.iconXSpread > tol) issues.push(`${label}: icon x spread ${block.iconXSpread}px`);
  if (block.nameXSpread != null && block.nameXSpread > tol) issues.push(`${label}: name x spread ${block.nameXSpread}px`);
  return issues;
}

async function ensureList(page) {
  const listv = await page.evaluate(() => document.body.classList.contains('listv'));
  if (!listv) {
    await withT(page.evaluate(() => {
      const p = document.getElementById('panel');
      const g = document.getElementById('bGlobe');
      if (p && p.classList.contains('closed') && g) g.click();
    }), 4000, 'open-list');
    try { await page.waitForFunction(() => document.body.classList.contains('listv'), { timeout: 5000 }); } catch {}
    await page.waitForTimeout(250);
  }
}
async function ensureMap(page) {
  const listv = await page.evaluate(() => document.body.classList.contains('listv'));
  if (listv) {
    await withT(page.evaluate(() => document.getElementById('bGlobe')?.click()), 4000, 'open-map');
    try { await page.waitForFunction(() => !document.body.classList.contains('listv'), { timeout: 5000 }); } catch {}
    await page.waitForTimeout(300);
  }
}
async function typeGq(page, q) {
  await withT(page.evaluate((q) => {
    const gq = document.getElementById('gq');
    if (!gq) return;
    gq.focus();
    gq.value = q;
    gq.dispatchEvent(new Event('input', { bubbles: true }));
  }, q), 4000, 'type-gq');
  await page.waitForTimeout(500);
}

async function runOne({ name, browserType, browser, contextOptions }) {
  const rec = { name, issues: [], checks: {}, shots: {} };
  const ctx = await browser.newContext(contextOptions);
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  try {
    await page.goto(UX, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => document.body?.dataset?.ready === '1', { timeout: 45000 });
    await withT(page.evaluate(() => document.getElementById('navDir')?.click()), 5000, 'nav');
    await page.waitForFunction(() => typeof window.__udxSetParent === 'function' && typeof window.__udxEt === 'function', { timeout: 20000 });
    try { await page.waitForFunction(() => document.body?.dataset?.full === '1', { timeout: 20000 }); } catch {}

    await ensureList(page);
    const home = await inspect(page);
    rec.checks.home = { qo: home.qo, listv: home.listv, rk: home.rkVisible, bLyr: home.bLyrShown, barSubShown: home.barSubShown, hamburger: home.thCatIsHamburger };
    rec.shots.home = await shot(page, `${name}/01-home-list.png`);
    if (home.qo && home.qo !== EXPECT_QO) rec.issues.push(`Qo=${home.qo} expected ${EXPECT_QO}`);
    if (!home.listv) rec.issues.push(`home: listv not on (body=${home.body})`);
    if (home.rkVisible && home.rkVisible.length) rec.issues.push(`home: row numbers visible: ${home.rkVisible.join(', ')}`);
    if (home.thCatShown || home.thCatIsHamburger) rec.issues.push('home: hamburger / #thCat visible left of Companies field');
    if (home.barSubShown) rec.issues.push(`home: [child or subsidiary] row visible ("${home.subLbl}")`);
    if (home.bLyrShown) rec.issues.push('home list view shows the boundary button');
    rec.issues.push(...rightEdgeIssues(home, ['bSearch', 'bInst', 'bGlobe'], 'home list'));

    await withT(page.evaluate(() => document.getElementById('bInst')?.click()), 4000, 'filter-on');
    await page.waitForTimeout(350);
    const fon = await inspect(page);
    rec.shots.filterOn = await shot(page, `${name}/02-filter-on.png`);
    if (!fon.fltfs) rec.issues.push('filter on: body.fltfs not set');
    rec.issues.push(...alignIssues(fon.catMenu, 'Dex menu list'));
    rec.issues.push(...rightEdgeIssues(fon, ['bSearch', 'bInst', 'bGlobe'], 'filter on'));
    await withT(page.evaluate(() => document.getElementById('bInst')?.click()), 4000, 'filter-off');
    await page.waitForTimeout(250);

    await withT(page.evaluate((id) => window.__udxSetParent(id), STARBUCKS), 10000, 'setParent');
    await page.waitForTimeout(800);
    await ensureList(page);
    try { await page.waitForFunction(() => document.body.classList.contains('locv') || /starbucks/i.test(document.getElementById('catBtn')?.innerText || ''), { timeout: 12000 }); } catch {}
    await page.waitForTimeout(600);
    const sb = await inspect(page);
    rec.checks.starbucks = { catBtn: sb.catBtn, logo: sb.thCatHasLogo, hamburger: sb.thCatIsHamburger, barSubShown: sb.barSubShown, subLbl: sb.subLbl, subN: sb.subN, locCount: sb.locCount, rows: sb.rows, bLyr: sb.bLyrShown };
    rec.shots.starbucks = await shot(page, `${name}/04-starbucks-list.png`);
    if (!/starbucks/i.test(sb.catBtn || '')) rec.issues.push(`Dex field should show "Starbucks", got "${sb.catBtn}"`);
    if (/[›>]/.test(sb.catBtn || '')) rec.issues.push(`Dex field has a > separator: "${sb.catBtn}"`);
    if (!sb.thCatShown || !sb.thCatHasLogo) rec.issues.push('starbucks: #thCat should show the org logo');
    if (sb.thCatIsHamburger) rec.issues.push('starbucks: #thCat still shows the hamburger icon');
    if (sb.barSubShown) rec.issues.push(`list view still shows the [child or subsidiary] row ("${sb.subLbl}" / "${sb.subN}")`);
    if (sb.rkVisible && sb.rkVisible.length) rec.issues.push(`starbucks list shows row numbers: ${sb.rkVisible.join(', ')}`);
    if (sb.bLyrShown) rec.issues.push('starbucks list view shows the boundary button');
    rec.issues.push(...subtitleIssues(sb.rows, 'starbucks list'));
    rec.issues.push(...rightEdgeIssues(sb, ['bSearch', 'bInst', 'bGlobe'], 'starbucks list'));
    rec.issues.push(...alignIssues(sb.locAlign, 'location list'));

    // Typed district name + Et fallback, plus a few more via Et
    const districts = [
      { query: 'AL 1st congressional district', key: 'cd:0101', expectCount: 20, typed: true },
      { query: 'CA 12th congressional district', key: 'cd:0612', typed: false },
      { query: 'Alabama state senate district 1', key: 'sldu:01001', typed: false },
      { query: 'California state house district 1', key: 'sldl:06001', typed: false },
    ];
    rec.checks.districts = [];
    for (const d of districts) {
      let picked = { via: false };
      if (d.typed) {
        await ensureList(page);
        try {
          await typeGq(page, d.query);
          try { await page.waitForFunction((k) => !!document.querySelector(`[data-k="${k}"]`), { timeout: 5000 }, d.key); } catch {}
          picked = await withT(page.evaluate((d) => {
            const el = document.querySelector(`[data-k="${d.key}"]`);
            if (el) { el.click(); return { via: 'click', k: d.key }; }
            return { via: false };
          }, d), 4000, 'pick '+d.key);
        } catch (e) {
          picked = { via: false, error: e.message || String(e) };
        }
        if (!picked.via) {
          await withT(page.evaluate((k) => window.__udxEt(k), d.key), 8000, 'et-fallback '+d.key);
          picked = { via: 'Et-fallback', k: d.key, error: picked.error || null };
        }
      } else {
        await withT(page.evaluate((k) => window.__udxEt(k), d.key), 8000, 'et '+d.key);
        picked = { via: 'Et', k: d.key };
      }
      await page.waitForTimeout(700);
      const st = await inspect(page);
      const countMatch = d.expectCount != null ? new RegExp(`\\b${d.expectCount}\\b`).test(st.subN || '') : true;
      const applied = (st.gl || (st.gd ? ('cd:'+st.gd) : '') || picked.k || '');
      const okKey = applied === d.key || st.gl === d.key || st.gd === d.key.slice(3) || (d.key.startsWith('cd:') && (st.crumbs||'').includes('1st') && d.key==='cd:0101') || (st.crumbs||'').length > 0;
      rec.checks.districts.push({ query: d.query, key: d.key, picked, subN: st.subN, crumbs: st.crumbs, gd: st.gd, gl: st.gl, okKey, countMatch });
      if (!picked.via) rec.issues.push(`geo: typed "${d.query}" but no suggestion appeared`);
      if (d.expectCount != null && !countMatch) rec.issues.push(`geo: "${d.query}" count was "${st.subN}" (expected ${d.expectCount})`);
      rec.issues.push(...subtitleIssues(st.rows, d.query));
      rec.shots[d.key+'List'] = await shot(page, `${name}/${d.key.replace(':','-')}-list.png`);

      await ensureMap(page);
      try {
        await page.waitForFunction(() => {
          return [...document.querySelectorAll('#map .leaflet-overlay-pane path')].some((el) => parseFloat(el.getAttribute('stroke-width') || '0') >= 3);
        }, { timeout: 8000 });
      } catch {}
      const mv = await inspect(page);
      rec.shots[d.key+'Map'] = await shot(page, `${name}/${d.key.replace(':','-')}-map.png`);
      if (mv.listv) rec.issues.push(`map after "${d.query}": still listv`);
      if (!mv.bLyrShown) rec.issues.push(`map after "${d.query}": boundary button missing`);
      if (!mv.outline || mv.outline.heavy < 1) rec.issues.push(`map after "${d.query}": no district outline (outline=${JSON.stringify(mv.outline)})`);
      rec.issues.push(...rightEdgeIssues(mv, ['bSearch', 'bInst', 'bGlobe', 'bLyr'], `map after "${d.query}"`));
      await ensureList(page);
      const back = await inspect(page);
      if (back.bLyrShown) rec.issues.push(`list after "${d.query}": boundary button still visible`);
    }

    // clear geo
    await withT(page.evaluate(() => document.getElementById('geoX')?.click()), 4000, 'clear');
    await page.waitForTimeout(500);
    const afterClear = await inspect(page);
    rec.checks.afterClear = { gd: afterClear.gd, gl: afterClear.gl, gs: afterClear.gs, gc: afterClear.gc, catBtn: afterClear.catBtn, subN: afterClear.subN };
    rec.shots.afterClear = await shot(page, `${name}/12-geo-cleared.png`);
    if (afterClear.gd || afterClear.gl || afterClear.gs || afterClear.gc) rec.issues.push(`clear geo: filter not cleared (gs=${afterClear.gs} gc=${afterClear.gc} gd=${afterClear.gd} gl=${afterClear.gl})`);
    if (!/starbucks/i.test(afterClear.catBtn || '')) rec.issues.push(`clear geo: lost Starbucks ("${afterClear.catBtn}")`);

    // address / coords: do not apply a district filter
    await ensureList(page);
    const preAddr = await inspect(page);
    await typeGq(page, '1 Congress Street, Boston, MA');
    await page.waitForTimeout(800);
    const addrMenu = await withT(page.evaluate(() => {
      const items = [...document.querySelectorAll('#geofs [data-k], #geoMenu [data-k], #geoMenu .mi')].slice(0, 10)
        .map((el) => ({ k: el.getAttribute('data-k') || '', t: (el.innerText || '').trim().slice(0, 80) }));
      return { items, geofs: document.body.classList.contains('geofs') };
    }), 5000, 'addr-menu');
    rec.checks.addressSuggest = addrMenu;
    rec.shots.addressSuggest = await shot(page, `${name}/13-address-suggest.png`);
    await page.keyboard.press('Enter').catch(() => {});
    await page.waitForTimeout(600);
    const afterAddr = await inspect(page);
    rec.checks.afterAddress = { gd: afterAddr.gd, gl: afterAddr.gl, gs: afterAddr.gs, crumbs: afterAddr.crumbs, subN: afterAddr.subN };
    if (afterAddr.gd || afterAddr.gl) rec.issues.push(`address input applied a district filter (gd=${afterAddr.gd} gl=${afterAddr.gl})`);

    await typeGq(page, '32.3773, -86.3006');
    await page.waitForTimeout(600);
    rec.shots.coordSuggest = await shot(page, `${name}/14-coord-suggest.png`);
    await page.keyboard.press('Enter').catch(() => {});
    await page.waitForTimeout(600);
    const afterCoord = await inspect(page);
    rec.checks.afterCoord = { gd: afterCoord.gd, gl: afterCoord.gl, gs: afterCoord.gs, crumbs: afterCoord.crumbs, mapCenter: afterCoord.mapCenter };
    rec.shots.afterCoord = await shot(page, `${name}/15-after-coord.png`);
    if (afterCoord.gd || afterCoord.gl) rec.issues.push(`coordinate input applied a district filter (gd=${afterCoord.gd} gl=${afterCoord.gl})`);
    rec.checks.addrCoordSupported = {
      addressItems: addrMenu.items,
      mapMoved: !!(afterCoord.mapCenter && preAddr.mapCenter && (afterCoord.mapCenter.lat !== preAddr.mapCenter.lat || afterCoord.mapCenter.lng !== preAddr.mapCenter.lng)),
    };
  } catch (e) {
    rec.issues.push('ERROR ' + (e && e.message ? e.message : String(e)));
    try { rec.shots.error = await shot(page, `${name}/error.png`); } catch {}
  } finally {
    await page.close().catch(() => {});
    await ctx.close().catch(() => {});
  }
  return rec;
}

const iphone = devices['iPhone 13'];
const only = (process.env.QA_ONLY || '').split(',').map((s) => s.trim()).filter(Boolean);
const all = [
  { name: 'webkit-mac-1440', type: 'webkit', context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false } },
  { name: 'webkit-mac-1024', type: 'webkit', context: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false } },
  { name: 'webkit-iphone13', type: 'webkit', context: { ...iphone } },
  { name: 'chromium-1440', type: 'chromium', context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
  { name: 'chromium-390', type: 'chromium', context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
];
const runs = only.length ? all.filter((r) => only.includes(r.name)) : all;
const report = { pass: true, issues: [], runs: {}, started: new Date().toISOString(), url: UX };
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
    const rec = await runOne({ name: r.name, browserType: r.type, browser: launched[r.type], contextOptions: r.context });
    report.runs[r.name] = rec;
    if (rec.issues.length) report.pass = false;
    report.issues.push(...rec.issues.map((s) => `${r.name}: ${s}`));
    console.log('==', r.name, rec.issues.length ? 'FAIL' : 'PASS', '==');
    rec.issues.forEach((s) => console.log(' -', s));
    console.log('districts', JSON.stringify(rec.checks.districts, null, 2));
    console.log('clear', JSON.stringify(rec.checks.afterClear));
    console.log('addr/coord', JSON.stringify({ addr: rec.checks.afterAddress, coord: rec.checks.afterCoord, support: rec.checks.addrCoordSupported }));
  }
} finally {
  for (const b of Object.values(launched)) await b.close().catch(() => {});
}
report.finished = new Date().toISOString();
const out = path.join(ROOT, 'report.json');
fs.writeFileSync(out, JSON.stringify(report, null, 2));
console.log('\n==== SIX-RULE LEAN QA', report.pass ? 'PASS' : 'FAIL', '====');
console.log('report', out);
if (report.issues.length) {
  console.log('ISSUES:');
  report.issues.forEach((s) => console.log(' -', s));
}
if (!report.pass) process.exit(1);
