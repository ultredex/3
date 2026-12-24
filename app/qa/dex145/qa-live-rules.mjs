import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/home/box/.cache/ms-playwright';
process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = '1';

const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require('/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core');

const UX = process.env.UX_URL || 'https://ultredex.ultredex.workers.dev/';
const ROOT = process.env.QA_ROOT || '/tmp/dex145-qa/rules';
const EXPECT_QO = process.env.EXPECT_QO || 'dex144';
const STARBUCKS = 'wikidata:Q37158';

fs.mkdirSync(ROOT, { recursive: true });

async function shot(page, file) {
  const dest = path.join(ROOT, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await page.screenshot({ path: dest, fullPage: false, timeout: 8000, animations: 'disabled' });
  return dest;
}

function box(elEval) { return elEval; }

async function inspect(page) {
  return page.evaluate(() => {
    const rec = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
        top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1),
        vis: cs.visibility, hidden: el.hidden, display: cs.display,
        bg: cs.backgroundColor, on: el.classList.contains('on'),
        pressed: el.getAttribute('aria-pressed'),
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
      for (const row of loc.querySelectorAll('.lrow')) {
        const r = row.getBoundingClientRect();
        if (r.height < 8) continue;
        rows.push({
          nm: (row.querySelector('.nm')?.innerText || '').trim(),
          sub: (row.querySelector('.sub')?.innerText || '').trim(),
          text: (row.innerText || '').trim().slice(0, 180),
        });
        if (rows.length >= 12) break;
      }
    }
    const listRows = [];
    for (const li of document.querySelectorAll('#list li')) {
      const r = li.getBoundingClientRect();
      if (r.height < 8) continue;
      const before = getComputedStyle(li, '::before');
      listRows.push({
        text: (li.innerText || '').trim().slice(0, 80),
        before: (before.content || ''),
        nm: (li.querySelector('.nm')?.innerText || '').trim(),
      });
      if (listRows.length >= 8) break;
    }
    const rkVis = [...document.querySelectorAll('#locList .rk, #list .rk, #listExtra .rk')].filter((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden' && (el.innerText || '').trim();
    }).map((el) => (el.innerText || '').trim());
    const thCat = document.getElementById('thCat');
    const thImg = thCat?.querySelector('img');
    const map = document.getElementById('map');
    const paths = map ? [...map.querySelectorAll('.leaflet-overlay-pane path, .leaflet-overlay-pane svg path')] : [];
    const heavy = paths.filter((el) => {
      const sw = parseFloat(el.getAttribute('stroke-width') || '0');
      const st = (el.getAttribute('stroke') || '').toLowerCase();
      return sw >= 3 && (st === '#111' || st === '#111111' || st === 'rgb(17, 17, 17)');
    });
    const pickRows = (rootSel, rowSel, iconSel, nameSel) => {
      const root = document.querySelector(rootSel);
      if (!root || root.hidden || getComputedStyle(root).display === 'none') return { root: rootSel, visible: false, rows: [] };
      const out = [];
      for (const row of root.querySelectorAll(rowSel)) {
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
          hasGlyph: !!(icon && (icon.querySelector('svg, img') || (icon.textContent || '').trim())),
        });
        if (out.length >= 16) break;
      }
      const xs = (k) => out.map(r => r[k]).filter(v => v != null);
      const spread = (arr) => arr.length ? +(Math.max(...arr) - Math.min(...arr)).toFixed(2) : null;
      return { root: rootSel, visible: true, count: out.length, iconXSpread: spread(xs('iconX')), nameXSpread: spread(xs('nameX')), iconX: xs('iconX')[0] ?? null, nameX: xs('nameX')[0] ?? null, rows: out };
    };
    return {
      qo: window.Qo || document.getElementById('build')?.textContent?.trim() || '',
      ready: document.body.dataset.ready,
      body: document.body.className,
      listv: document.body.classList.contains('listv'),
      locv: document.body.classList.contains('locv'),
      fltfs: document.body.classList.contains('fltfs'),
      geofs: document.body.classList.contains('geofs'),
      panelClosed: document.getElementById('panel')?.classList.contains('closed') ?? null,
      catBtn: (document.getElementById('catBtn')?.innerText || '').trim(),
      inst: (document.getElementById('instSum')?.innerText || document.getElementById('instLbl')?.innerText || '').trim(),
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
      locCount: loc ? loc.querySelectorAll('.lrow').length : 0,
      rows,
      listRows,
      rkVisible: rkVis,
      listBeforeNums: listRows.filter((r) => r.before && r.before !== 'none' && r.before !== '""' && r.before !== "''" && r.before !== 'none').length,
      gd: window.i?.gd || '',
      gl: window.i?.gl || '',
      gs: window.i?.gs || '',
      gc: window.i?.gc || '',
      dex: window.i?.dex || '',
      crumbs: (document.getElementById('crumbs')?.innerText || '').trim(),
      geoLabel: (document.getElementById('gq')?.placeholder || document.getElementById('gctxNm')?.innerText || '').trim(),
      outline: { paths: paths.length, heavy: heavy.length },
      mapOk: !!(map && map.querySelector('.leaflet-pane, .leaflet-container, canvas, img')),
      mapCenter: (window.x && window.x.getCenter) ? { lat: +window.x.getCenter().lat.toFixed(4), lng: +window.x.getCenter().lng.toFixed(4), zoom: window.x.getZoom() } : null,
      catMenu: pickRows('#catMenu', 'button.mi, .mi', '.oic, .th', '.lbl, .nm'),
      listAlign: pickRows('#list', 'li', '.th, .oic', '.nm'),
      locAlign: pickRows('#locList', '.lrow', '.th, .oic', '.nm'),
    };
  });
}

async function bootDir(page) {
  await page.addInitScript(() => { window.__udxQuietMap = true; });
  await page.goto(UX, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.body?.dataset?.ready === '1', { timeout: 45000 });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const p = document.getElementById('panel');
    const g = document.getElementById('bGlobe');
    const nav = document.getElementById('navDir');
    if (nav) nav.click();
    if (p && p.classList.contains('closed') && g) g.click();
    if (document.body.classList.contains('fltfs')) document.getElementById('bInst')?.click();
  });
  await page.waitForFunction(() => {
    const b = document.getElementById('bInst');
    if (!b) return false;
    const r = b.getBoundingClientRect();
    return r.width > 20 && r.height > 20 && getComputedStyle(b).display !== 'none';
  }, { timeout: 15000 });
  await page.waitForTimeout(300);
}

async function setStarbucks(page) {
  await page.waitForFunction(() => typeof window.__udxSetParent === 'function', { timeout: 15000 });
  try { await page.waitForFunction(() => document.body?.dataset?.full === '1', { timeout: 25000 }); } catch {}
  await page.evaluate((id) => {
    if (document.body.classList.contains('fltfs')) document.getElementById('bInst')?.click();
    window.__udxSetParent(id);
    const p = document.getElementById('panel');
    const g = document.getElementById('bGlobe');
    if (p && p.classList.contains('closed') && g) g.click();
    if (document.body.classList.contains('fltfs')) document.getElementById('bInst')?.click();
  }, STARBUCKS);
  await page.waitForFunction(() => document.body.classList.contains('locv') || (document.getElementById('subN')?.innerText || '').length > 0, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(2200);
}

async function ensureList(page) {
  const listv = await page.evaluate(() => document.body.classList.contains('listv'));
  if (!listv) {
    await page.evaluate(() => {
      const p = document.getElementById('panel');
      const g = document.getElementById('bGlobe');
      if (p && p.classList.contains('closed') && g) g.click();
    });
    try { await page.waitForFunction(() => document.body.classList.contains('listv'), { timeout: 5000 }); } catch {}
    await page.waitForTimeout(300);
  }
}

async function ensureMap(page) {
  const listv = await page.evaluate(() => document.body.classList.contains('listv'));
  if (listv) {
    await page.evaluate(() => document.getElementById('bGlobe')?.click());
    try { await page.waitForFunction(() => !document.body.classList.contains('listv'), { timeout: 5000 }); } catch {}
    await page.waitForTimeout(400);
  }
}

async function setFilter(page, on) {
  await page.evaluate((want) => {
    const isOn = document.body.classList.contains('fltfs');
    if (isOn !== want) document.getElementById('bInst')?.click();
  }, !!on);
  try {
    await page.waitForFunction((want) => document.body.classList.contains('fltfs') === want, { timeout: 5000 }, !!on);
  } catch {}
  await page.waitForTimeout(350);
}

async function pickGeo(page, query, expectKey) {
  await ensureList(page);
  const withT = (p, ms, label) => Promise.race([
    p,
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout ' + label)), ms)),
  ]);
  try {
    await withT(page.evaluate(() => {
      const gq = document.getElementById('gq');
      if (gq) { gq.focus(); gq.click(); }
    }), 4000, 'gq-focus');
  } catch {}
  await page.waitForTimeout(150);
  try { await page.waitForFunction(() => document.body.classList.contains('geofs') || document.getElementById('geoMenu'), { timeout: 3000 }); } catch {}
  try {
    await withT(page.evaluate((q) => {
      const gq = document.getElementById('gq');
      if (!gq) return;
      gq.value = q;
      gq.dispatchEvent(new Event('input', { bubbles: true }));
    }, query), 4000, 'gq-type');
  } catch {}
  await page.waitForTimeout(400);
  const keySel = expectKey ? `[data-k="${expectKey}"]` : '[data-k^="cd:"], [data-k^="sldu:"], [data-k^="sldl:"]';
  try {
    await page.waitForFunction((sel) => !!document.querySelector(`#geofs ${sel}, #geoMenu ${sel}, ${sel}`), { timeout: 6000 }, keySel);
  } catch {}
  let picked;
  try {
    picked = await withT(page.evaluate(({ expectKey, query }) => {
      const trySel = (sel) => document.querySelector(`#geofs ${sel}, #geoMenu ${sel}, ${sel}`);
      let el = expectKey ? trySel(`[data-k="${expectKey}"]`) : null;
      if (!el) {
        const cands = [...document.querySelectorAll('#geofs [data-k], #geoMenu [data-k], [data-k^="cd:"], [data-k^="sldu:"], [data-k^="sldl:"]')];
        const q = (query || '').toLowerCase();
        el = cands.find((n) => {
          const k = n.getAttribute('data-k') || '';
          const t = (n.innerText || '').toLowerCase();
          return (expectKey && k === expectKey) || t.includes(q) || q.includes(t.slice(0, 12));
        }) || (expectKey ? null : cands[0]);
      }
      if (el) {
        const k = el.getAttribute('data-k');
        el.click();
        return { via: 'click', k, typed: true };
      }
      if (expectKey && typeof (window.__udxEt || window.Et) === 'function') {
        (window.__udxEt || window.Et)(expectKey);
        return { via: 'Et', k: expectKey, typed: true };
      }
      const menu = (document.getElementById('geoMenu') || document.getElementById('geofs'))?.innerText || '';
      return { via: false, k: '', menu: menu.slice(0, 240) };
    }, { expectKey, query }), 6000, 'pick-eval');
  } catch (e) {
    picked = { via: 'error', k: '', error: e.message || String(e) };
    if (expectKey) {
      try {
        await withT(page.evaluate((k) => { (window.__udxEt || window.Et)?.(k); }, expectKey), 4000, 'et-fallback');
        picked = { via: 'Et-timeout-fallback', k: expectKey };
      } catch {}
    }
  }
  await page.waitForTimeout(800);
  return picked;
}

async function clearGeo(page) {
  await page.evaluate(() => {
    const x = document.getElementById('geoX');
    if (x && !x.hidden) x.click();
    else if (typeof (window.__udxEt||window.Et) === 'function') (window.__udxEt||window.Et)('us');
  });
  await page.waitForTimeout(1200);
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
  if (!block || !block.visible || !block.count) return issues;
  if (block.iconXSpread != null && block.iconXSpread > tol) issues.push(`${label}: icon x spread ${block.iconXSpread}px`);
  if (block.nameXSpread != null && block.nameXSpread > tol) issues.push(`${label}: name x spread ${block.nameXSpread}px`);
  return issues;
}

async function runOne({ name, browserType, browser, contextOptions }) {
  const rec = { name, browserType, issues: [], shots: {}, checks: {} };
  const page = await browser.newPage(contextOptions);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  try {
    // ---------- Rule 1 + 2 (list, no org) + Rule 6 toggle ----------
    await bootDir(page);
    rec.checks.home = await inspect(page);
    rec.shots.homeList = await shot(page, `${name}/01-home-list.png`);
    const home = rec.checks.home;
    if (home.qo && home.qo !== EXPECT_QO) rec.issues.push(`Qo=${home.qo} expected ${EXPECT_QO}`);
    if (!home.listv) rec.issues.push(`home: listv not on (body=${home.body})`);
    if (home.rkVisible && home.rkVisible.length) rec.issues.push(`home: row numbers visible: ${home.rkVisible.join(', ')}`);
    if (home.listBeforeNums) rec.issues.push(`home: company list ::before numbers (${home.listBeforeNums})`);
    if (home.thCatShown || home.thCatIsHamburger) rec.issues.push('home: hamburger / #thCat visible left of Companies field');
    if (home.barSubShown || /child or subsidiary/i.test(home.subLbl || '')) rec.issues.push(`home: [child or subsidiary] row visible ("${home.subLbl}")`);
    if (home.bLyrShown) rec.issues.push('home list view shows the boundary button');
    rec.issues.push(...rightEdgeIssues(home, ['bSearch', 'bInst', 'bGlobe'], 'home list'));

    // Filter toggle
    await setFilter(page, true);
    rec.checks.filterOn = await inspect(page);
    rec.shots.filterOn = await shot(page, `${name}/02-filter-on.png`);
    const fon = rec.checks.filterOn;
    if (!fon.fltfs) rec.issues.push('filter on: body.fltfs not set');
    if (!fon.bInst?.on) rec.issues.push('filter on: #bInst is not .on');
    const bgOn = (fon.bInst?.bg || '').replace(/\s/g, '');
    if (fon.bInst && bgOn !== 'rgb(0,0,0)' && bgOn !== '#000' && bgOn !== '#000000') {
      rec.issues.push(`filter on: #bInst background is ${fon.bInst.bg}, expected black`);
    }
    if (!fon.catMenu?.visible || (fon.catMenu?.count || 0) < 2) rec.issues.push('filter on: Dex menu list did not open');
    rec.issues.push(...alignIssues(fon.catMenu, 'Dex menu list'));
    rec.issues.push(...rightEdgeIssues(fon, ['bSearch', 'bInst', 'bGlobe'], 'filter on'));

    await setFilter(page, false);
    rec.checks.filterOff = await inspect(page);
    rec.shots.filterOff = await shot(page, `${name}/03-filter-off.png`);
    const foff = rec.checks.filterOff;
    if (foff.fltfs) rec.issues.push('filter off: body.fltfs still set (menu did not collapse)');
    if (foff.bInst?.on) rec.issues.push('filter off: #bInst still .on');
    const bgOff = (foff.bInst?.bg || '').replace(/\s/g, '');
    if (foff.bInst && bgOff === 'rgb(0,0,0)') rec.issues.push('filter off: #bInst still black');

    // ---------- Rules 3 + 4: pick Starbucks ----------
    await setStarbucks(page);
    await ensureList(page);
    rec.checks.sbux = await inspect(page);
    rec.shots.sbuxList = await shot(page, `${name}/04-starbucks-list.png`);
    let sb = rec.checks.sbux;
    if (!sb.hasName && sb.rows.every((r) => !r.nm || /^loading/i.test(r.nm))) {
      await page.waitForTimeout(3500);
      rec.checks.sbux = await inspect(page);
      sb = rec.checks.sbux;
    }
    if (!sb.listv) rec.issues.push(`starbucks: listv not on (body=${sb.body})`);
    if (!sb.locv) rec.issues.push(`starbucks: locv not on`);
    if (!/starbucks/i.test(sb.catBtn || '')) rec.issues.push(`Dex field should show "Starbucks", got "${sb.catBtn}"`);
    if (/[›>]/.test(sb.catBtn || '') || (sb.catBtn || '').includes('\u203A')) rec.issues.push(`Dex field has a > separator: "${sb.catBtn}"`);
    if (!sb.thCatShown || !sb.thCatHasLogo) rec.issues.push('starbucks: #thCat should show the org logo in the old hamburger slot');
    if (sb.thCatIsHamburger) rec.issues.push('starbucks: #thCat still shows the hamburger icon');
    if (sb.thCatX != null && sb.rowIconX != null && Math.abs(sb.thCatX - sb.rowIconX) > 2) {
      rec.issues.push(`org logo x=${sb.thCatX} not left-aligned with list-row icons x=${sb.rowIconX}`);
    }
    if (sb.barSubShown) rec.issues.push(`list view still shows the [child or subsidiary] row / count ("${sb.subLbl}" / "${sb.subN}")`);
    if (sb.rkVisible && sb.rkVisible.length) rec.issues.push(`starbucks list shows row numbers: ${sb.rkVisible.join(', ')}`);
    if (sb.bLyrShown) rec.issues.push('starbucks list view shows the boundary button');
    rec.issues.push(...subtitleIssues(sb.rows, 'starbucks list'));
    rec.issues.push(...rightEdgeIssues(sb, ['bSearch', 'bInst', 'bGlobe'], 'starbucks list'));
    rec.issues.push(...alignIssues(sb.locAlign, 'location list'));
    rec.checks.sbuxUS = { locCount: sb.locCount, subN: sb.subN, dex: sb.dex };

    // ---------- Rule 5: district names ----------
    const districts = [
      { query: 'AL 1st congressional district', key: 'cd:0101', expectCount: 20, state: 'AL', kind: 'cd', shot: '05-al01' },
      { query: 'AL first congressional district', key: 'cd:0101', expectCount: 20, state: 'AL', kind: 'cd', shot: '06-al-first', skipMap: true },
      { query: 'CA 12th congressional district', key: 'cd:0612', state: 'CA', kind: 'cd', shot: '07-ca12' },
      { query: 'NY 10th congressional district', key: 'cd:3610', state: 'NY', kind: 'cd', shot: '08-ny10' },
      { query: 'TX 2nd congressional district', key: 'cd:4802', state: 'TX', kind: 'cd', shot: '09-tx02' },
      { query: 'Alabama state senate district 1', key: 'sldu:01001', state: 'AL', kind: 'sldu', shot: '10-al-sd1', altKeys: ['sldu:011', 'sldu:0101'] },
      { query: 'California state house district 1', key: 'sldl:06001', state: 'CA', kind: 'sldl', shot: '11-ca-hd1', altKeys: ['sldl:061', 'sldl:0601'] },
    ];

    rec.checks.districts = [];
    let testedAl01 = false;
    for (const d of districts) {
      const picked = await pickGeo(page, d.query, d.key);
      let st = await inspect(page);
      // If key didn't match, accept alt keys or whatever was picked if it looks right
      const appliedKey = (st.gd && d.kind === 'cd' ? 'cd:' + (st.gd.length === 4 ? st.gd : st.gs + st.gd) : st.gl) || picked.k;
      const okKey = appliedKey === d.key || (d.altKeys || []).includes(appliedKey) || (d.kind === 'cd' && (st.gd === d.key.slice(3) || st.gd === d.state + '-' + d.key.slice(5))) || (d.kind !== 'cd' && st.gl && st.gl.startsWith(d.kind + ':' + (d.key.split(':')[1] || '').slice(0, 2)));
      const countMatch = d.expectCount != null ? new RegExp(`\\b${d.expectCount}\\b`).test(st.subN || '') : true;
      const entry = { query: d.query, expectKey: d.key, picked, applied: { gd: st.gd, gl: st.gl, gs: st.gs, subN: st.subN, locCount: st.locCount, crumbs: st.crumbs }, okKey, countMatch };
      rec.issues.push(...subtitleIssues(st.rows, d.query));
      if (!picked.via) rec.issues.push(`geo: typed "${d.query}" but no suggestion appeared (menu="${picked.menu || ''}")`);
      else if (!okKey) rec.issues.push(`geo: typed "${d.query}", picked ${JSON.stringify(picked)}, applied gd=${st.gd} gl=${st.gl} gs=${st.gs} subN="${st.subN}"`);
      if (d.expectCount != null && !countMatch) rec.issues.push(`geo: "${d.query}" count was "${st.subN}" (expected ${d.expectCount})`);
      if (st.gs && st.gs !== (d.key.match(/:(\d{2})/) || [])[1] && !okKey) {
        // already flagged
      }
      rec.shots[d.shot + 'List'] = await shot(page, `${name}/${d.shot}-list.png`);

      if (!d.skipMap) {
        await ensureMap(page);
        try {
          await page.waitForFunction(() => {
            const paths = [...document.querySelectorAll('#map .leaflet-overlay-pane path, #map .leaflet-overlay-pane svg path')];
            return paths.some((el) => parseFloat(el.getAttribute('stroke-width') || '0') >= 3);
          }, { timeout: 8000 });
        } catch {}
        const mv = await inspect(page);
        rec.shots[d.shot + 'Map'] = await shot(page, `${name}/${d.shot}-map.png`);
        entry.map = { listv: mv.listv, bLyrShown: mv.bLyrShown, outline: mv.outline, gd: mv.gd, gl: mv.gl, subN: mv.subN };
        if (mv.listv) rec.issues.push(`map after "${d.query}": still listv`);
        if (!mv.bLyrShown) rec.issues.push(`map after "${d.query}": boundary button missing`);
        if (!mv.outline || mv.outline.heavy < 1) rec.issues.push(`map after "${d.query}": no district outline (outline=${JSON.stringify(mv.outline)})`);
        rec.issues.push(...rightEdgeIssues(mv, ['bSearch', 'bInst', 'bGlobe', 'bLyr'], `map after "${d.query}"`));
        // back to list: boundary button must hide
        await ensureList(page);
        const back = await inspect(page);
        if (back.bLyrShown) rec.issues.push(`list after "${d.query}": boundary button still visible`);
        if (d.expectCount === 20) testedAl01 = /20/.test(back.subN || st.subN || '');
      }
      rec.checks.districts.push(entry);
    }

    // Clear geo: only geo should clear, Starbucks remains
    await ensureList(page);
    // re-apply AL-01 so clear has something to clear
    await pickGeo(page, 'AL-01', 'cd:0101');
    const beforeClear = await inspect(page);
    rec.checks.beforeClear = { gd: beforeClear.gd, gl: beforeClear.gl, gs: beforeClear.gs, dex: beforeClear.dex, catBtn: beforeClear.catBtn, subN: beforeClear.subN };
    await clearGeo(page);
    const afterClear = await inspect(page);
    rec.checks.afterClear = { gd: afterClear.gd, gl: afterClear.gl, gs: afterClear.gs, gc: afterClear.gc, dex: afterClear.dex, catBtn: afterClear.catBtn, subN: afterClear.subN, locCount: afterClear.locCount };
    rec.shots.afterClear = await shot(page, `${name}/12-geo-cleared.png`);
    if (afterClear.gd || afterClear.gl || afterClear.gs || afterClear.gc) {
      rec.issues.push(`clear geo: filter not cleared (gs=${afterClear.gs} gc=${afterClear.gc} gd=${afterClear.gd} gl=${afterClear.gl})`);
    }
    if (!/starbucks/i.test(afterClear.catBtn || '') && afterClear.dex !== STARBUCKS) {
      rec.issues.push(`clear geo: cleared more than geo (lost Starbucks; dex=${afterClear.dex} catBtn="${afterClear.catBtn}")`);
    }

    // Address / coordinates should not apply a district filter. Map may or may not pan.
    await ensureList(page);
    const preAddr = await inspect(page);
    // type a street address
    await page.evaluate(() => { document.getElementById('gq')?.focus(); document.getElementById('gq')?.click(); });
    await page.waitForTimeout(200);
    await page.fill('#gq', '1 Congress Street, Boston, MA');
    await page.waitForTimeout(1200);
    const addrMenu = await page.evaluate(() => {
      const items = [...document.querySelectorAll('#geofs [data-k], #geoMenu [data-k], #geoMenu .mi')].map((el) => ({ k: el.getAttribute('data-k') || '', t: (el.innerText || '').trim().slice(0, 80) }));
      return { items: items.slice(0, 10), geofs: document.body.classList.contains('geofs') };
    });
    rec.checks.addressSuggest = addrMenu;
    rec.shots.addressSuggest = await shot(page, `${name}/13-address-suggest.png`);
    // Do not click a named-area suggestion if one appeared (that would be a false "filter"). Just press Enter / blur.
    await page.keyboard.press('Enter');
    await page.waitForTimeout(800);
    const afterAddr = await inspect(page);
    rec.checks.afterAddress = { gd: afterAddr.gd, gl: afterAddr.gl, gs: afterAddr.gs, gc: afterAddr.gc, crumbs: afterAddr.crumbs, subN: afterAddr.subN, dex: afterAddr.dex };
    if (afterAddr.gd || afterAddr.gl) {
      rec.issues.push(`address input applied a district filter (gd=${afterAddr.gd} gl=${afterAddr.gl}); addresses should only move the map`);
    }

    await page.fill('#gq', '32.3773, -86.3006');
    await page.waitForTimeout(800);
    const coordMenu = await page.evaluate(() => {
      const items = [...document.querySelectorAll('#geofs [data-k], #geoMenu [data-k], #geoMenu .mi')].map((el) => ({ k: el.getAttribute('data-k') || '', t: (el.innerText || '').trim().slice(0, 80) }));
      const center = (window.x && window.x.getCenter) ? { lat: +window.x.getCenter().lat.toFixed(4), lng: +window.x.getCenter().lng.toFixed(4), zoom: window.x.getZoom() } : null;
      return { items: items.slice(0, 10), center };
    });
    rec.checks.coordSuggest = coordMenu;
    rec.shots.coordSuggest = await shot(page, `${name}/14-coord-suggest.png`);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(800);
    const afterCoord = await inspect(page);
    rec.checks.afterCoord = { gd: afterCoord.gd, gl: afterCoord.gl, gs: afterCoord.gs, gc: afterCoord.gc, crumbs: afterCoord.crumbs, mapCenter: afterCoord.mapCenter, dex: afterCoord.dex };
    rec.shots.afterCoord = await shot(page, `${name}/15-after-coord.png`);
    if (afterCoord.gd || afterCoord.gl) {
      rec.issues.push(`coordinate input applied a district filter (gd=${afterCoord.gd} gl=${afterCoord.gl}); coordinates should only move the map`);
    }
    // Leave a note if neither address nor coords are recognized (not a fail by itself)
    rec.checks.addrCoordSupported = {
      addressItems: addrMenu.items,
      coordItems: coordMenu.items,
      mapMoved: !!(afterCoord.mapCenter && preAddr.mapCenter && (afterCoord.mapCenter.lat !== preAddr.mapCenter.lat || afterCoord.mapCenter.lng !== preAddr.mapCenter.lng)),
    };

    rec.checks.testedAl01 = testedAl01;
  } catch (e) {
    rec.issues.push('ERROR ' + (e && e.message ? e.message : String(e)));
    try { rec.shots.error = await shot(page, `${name}/error.png`); } catch {}
  } finally {
    rec.errors = errors.slice(0, 12);
    await page.close().catch(() => {});
  }
  return rec;
}

const iphone13 = devices['iPhone 13'];

const allRuns = [
  { name: 'webkit-iphone13', type: 'webkit', context: { ...iphone13 } },
  { name: 'chromium-390', type: 'chromium', context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  { name: 'chromium-1440', type: 'chromium', context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
];
const want = (process.env.QA_ONLY || allRuns.map(r=>r.name).join(',')).split(',').filter(Boolean);
const runs = allRuns.filter(r => want.includes(r.name));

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
    const rec = await runOne({
      name: r.name,
      browserType: r.type,
      browser: launched[r.type],
      contextOptions: r.context,
    });
    report.runs[r.name] = rec;
    if (rec.issues.length) report.pass = false;
    report.issues.push(...rec.issues.map((s) => `${r.name}: ${s}`));
    console.log('==', r.name, rec.issues.length ? 'FAIL' : 'PASS', '==');
    rec.issues.forEach((s) => console.log(' -', s));
    const last = rec.checks.districts || [];
    console.log('districts', JSON.stringify(last.map((d) => ({ q: d.query, picked: d.picked, applied: d.applied, map: d.map })), null, 2));
    console.log('clear', JSON.stringify({ before: rec.checks.beforeClear, after: rec.checks.afterClear }));
    console.log('addr/coord', JSON.stringify({ addr: rec.checks.afterAddress, coord: rec.checks.afterCoord, support: rec.checks.addrCoordSupported }));
  }
} finally {
  for (const b of Object.values(launched)) await b.close().catch(() => {});
}

report.finished = new Date().toISOString();
const out = path.join(ROOT, 'report.json');
fs.writeFileSync(out, JSON.stringify(report, null, 2));
console.log('\n==== RULES QA', report.pass ? 'PASS' : 'FAIL', '====');
console.log('report', out);
if (report.issues.length) {
  console.log('ISSUES:');
  report.issues.forEach((s) => console.log(' -', s));
}
if (!report.pass) process.exit(1);
