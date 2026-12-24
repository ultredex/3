# udx.055: map/list sync and congressional district filter (local preview on port 8914)

Written Nov 2, 2026, 12:50 AM ET. Local box work only: nothing on Neon, no pushes or deploys, nothing deleted. The main app on 8890 and the shipped dirs were not touched. Ports 8890, 8911, 8913 and 8914 are all still up.

- Code: `/workspace/ultredex/app-fix22` (branch `fix22`, changes not committed yet). Base: app-fix21 / udx.054 (8913).
- Logs: `/workspace/ultredex/logs/udx055/`
- Data: snapshot `udx045` is unchanged. The new derived files are in `public/snap/udx045/lp/71f5aff4/` (fix22's own copy).

## What changed

1. **The map and the results list now match.** On the Dex home view, the map draws exactly the locations of the rows in the list, so it follows the search text and the Geo filter.
   - With a state, county or district picked, each location is a point on one canvas layer (new script `public/listpts.js`, loaded with Leaflet, not at boot). Points that would land on the same few pixels are painted once, so even 50k points stay cheap.
   - On the national view, the map shows one bubble per state with the number of listed locations in it. Locations outside the US states are counted and named in the list header but not drawn.
   - The list header says how many locations are on the map (for example "· 26 locations on the map").
   - Hovering a row highlights its points in blue. Clicking a point highlights its row and opens a popup.
   - Point redraws never run on the keystroke's own frame. They run after the list paints, and while you type they wait until 120 ms after the last key.
2. **New Geo filter for US 119th-Congress districts.** Typing a district (PA-03, WY-AL, VT-AL...) in the Geo box offers it first. Picking it:
   - sets the breadcrumbs to United States › state › district
   - draws the district outline from a small per-state file
   - limits the list and the points to locations inside the district
   - Deep links work (`cd:` resolves to `cd119:`).
   - People view: the House members and candidates on that district's 119th lines, plus the state's Senate members and candidates.
3. **Derived "list points" pack** (`tools/build_list_points.py`). It reads only the snapshot's own points and tags each one with its state, county and 119th district, using point-in-polygon against the TIGER 2024 files already on the box. No geometry is written and no database is touched.
   - Contents: 56 per-state files, `nat.json` (per-state counts for the bubbles) and `cd119.json` (district names, bboxes, counties, people).
4. **Tonight's keystroke fix (applied).** The blue highlight canvas is now hidden (`display:none`) whenever nothing is highlighted. Before, an empty full-screen layer sat over the map and added paint/composite time to every list frame while typing. It is a 5-line change in `src/web/listpts.ts`. The pre-fix build outputs are saved in `work/udx055-pre-hlfix/`.

## Test results (all on 8914 after the fix, Chromium, one browser at a time)

| Test | Result |
|---|---|
| `qa/sync055.mjs` (map/list sync and district scenario) | **19/19 PASS** (`sync055-run5-hlfix.log`) |
| `qa/perf.mjs`, full run (5 runs, throttled phone) | 15 PASS, 1 WARN, **1 FAIL**: pan/zoom longest task 82 ms (limit 60). See Known issues. 8913 fails the same budget in its own full run (75 ms, 3 long tasks) (`perf-8914-hlfix.log`, `perf-8913.log`) |
| `qa/perf.mjs` pan/zoom only, back to back | 8913: 0 FAIL (59.3–59.7 fps, long tasks 0–1, max 54 ms). 8914: **0 FAIL** (57.6–58.0 fps, long tasks 0–2, max 52–93 ms; scored 52 ms, WARN) (`perf-pz-891x-c.log`) |
| `qa/bugs.mjs` case 055 (Chromium 390) | 5/5 PASS |
| `qa/bugs.mjs` all run-all ids (Chromium 390) | **333/340**. All 7 failures are "same as the previous build" checks (047, 048, 049, 050 ×3, 052). They fail because the home map now has a points/bubbles layer and the list header now ends with "· N locations on the map". These are intended changes, but the checks' baselines need updating (`bugs-all-chromium-390.log`) |
| Earlier, before the fix (22:30–22:57 Nov 1) | sync055-run4 19/19 PASS; perf search/profile run 0 FAIL |

Not rerun tonight: the WebKit runs and the other widths in `qa/run-all.sh`.

## Keystroke cost (the open item from the last worker)

Method: `qa/ksbench055.mjs` (phone viewport, CPU 4x, median paint after each key). The new variant is `qa/ksbench055b.mjs`, which can inject test CSS.

- **Before the fix:** Dex keystroke on 8914 was 45.9–56.1 ms against 41.3–49.9 ms on 8913, so about 4–8 ms slower. With the points hidden it was about equal. Perf.mjs search was 54.3 ms vs 47 ms on 8913, and geo was 37.7 vs 32.2 ms.
- **Variants tried** (`ksbench-b.log`, 2 rounds, Dex / Geo ms):

  | Variant | Dex ms | Geo ms |
  |---|---|---|
  | Points as is | 49.0, 50.5 | 37.5, 41.8 |
  | Highlight canvas hidden | 44.8, 49.7 | 36.2, 35.4 |
  | `will-change` on canvases | 50.9, 53.8 | no gain |
  | `contain:strict` on map | 57.1, 58.4 | worse |
  | All points hidden | 45.7, 46.1 | 32.8–33.3 |

  Hiding the empty highlight canvas was the only change that helped, so it was applied.
- **After the fix:**
  - ksbench (`ksbench-c-hlfix.log`, 3 rounds): Dex medians 8913 44.6 ms / 8914 47.5 ms / 8914 with points hidden 45.5 ms. Geo 32.6 / 36.6 / 34.8 ms.
  - Full perf.mjs: Dex search **46.6 ms** (p95 90.5), down from 54.3 ms before the fix. Geo 34.5 ms (was 37.7). 8913 scores 45.8 / 33.1.
- **Bottom line:** the gap went from about 4–8 ms to about 1–3 ms, which is inside run-to-run noise on this box. The rest is the cost of having one visible canvas layer over the map. Removing it would mean merging the points into Leaflet's own canvas renderer, which is not cheap and not worth it for 1–3 ms.

## Bytes and speed vs 8913 (full perf.mjs runs)

| Metric | 8913 (udx.054) | 8914 (udx.055) |
|---|---|---|
| Boot gzip | 48.6 KB | 52.2 KB (+3.6, more app.js code) |
| Boot over the wire | 42.0 KB | 45.1 KB |
| app.js br (raw) | 21.8 KB (64.4 KB) | 24.6 KB (73.3 KB) |
| First paint / usable list | 1,280 / 1,844 ms | 1,280 / 1,842 ms |
| Lighthouse | 100 | 100 |
| Home view settled: bytes / requests | 351 KB / 20 | 374.5 KB / 22 (+listpts.js 2 KB br, nat.json 17.7 KB br) |
| Dex / Geo keystroke | 45.8 / 33.1 ms | 46.6 / 34.5 ms |
| Profile warm (max) | 69.9 (178) ms | 70.1 (166) ms |
| Pan/zoom fps (full run) | 57.2 | 58.1 |

Extra data fetched only when you pick a place (brotli):
- a state's points file, e.g. PA 24.6 KB, CA 64.6 KB (the largest), WY 1.7 KB
- `cd119.json` 15.1 KB the first time you pick a district

All 56 state files are 645 KB br in total. The whole `lp/` folder is 3.9 MB on disk with its gz/br copies.

## Known issues

1. **Pan/zoom on a state with many points is a little heavier than 8913.** Points are redrawn on every move end in one task. Back to back, 8914 got 57.6–58.0 fps vs 59.3–59.7 on 8913, with an occasional long task of 63–93 ms (8913: 50–54 ms). The 60 ms long-task budget passed in the pan/zoom-only run but failed in the full run. A possible next fix is to split the redraw (project in one task, paint in the next) or skip the hit-grid build until the mouse moves.
2. **Seven "identical to the previous build" regression checks** (047/048/049/050/052) need new baselines. The differences are intended (points layer, list header note).
3. **Dex keystroke is still about 1–3 ms slower than 8913.** That is inside noise; see above.
4. The district filter covers US 119th-Congress lines only. Points just outside the simplified shapes are matched to the nearest shape within 0.01°.
5. Nothing is committed yet on branch `fix22`. WebKit and the other widths were not rerun tonight.

## What G needs to decide

1. **Fold 8913 (udx.054 postal profiles, plus the speed/UX fixes such as lazy county tiles) and 8914 (udx.055 sync and districts) into the main app on 8890?** Both are local previews; 8890 is untouched.
2. **Is the pan/zoom cost in issue 1 acceptable for now?** It is roughly 1.5 fps less and an occasional 60–90 ms task on a big state. The alternative is to have the redraw split first.
3. **Is the national view right?** It shows bubbles per state, and locations outside the US states are counted in the header but not drawn.
4. **May the 7 old "pixel/text identical" regression baselines be updated** to the new home map and header?
5. **Is the district People list scope right?** It shows House members/candidates on the 119th lines plus the state's senators.
