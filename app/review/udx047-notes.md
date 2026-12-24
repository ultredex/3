# udx.047 Boot preload hints: notes

## Why an inline early-fetch script instead of `<link rel="preload" as="fetch" crossorigin>`
First version (per review/usable-list-profile.md candidate 1) wrote 6 `<link rel="preload" as="fetch" crossorigin>` tags.
Chromium reused them (each file requested once, no warning), but WebKit (Playwright build, /workspace/qa-tools/wkdeps) fetched
every file twice and logged "was preloaded using link preload but not used within a few seconds" for all 6, with or without
Playwright request interception. Variant check (cold load, Resource Timing json entries, 6 = no double fetch):

| Hint | Chromium | WebKit |
|---|---:|---:|
| `as=fetch crossorigin` (anonymous) | 6, 0 warnings | 12, 6 warnings |
| `as=fetch` (no crossorigin) | 12, 6 warnings | 12, 6 warnings |
| `as=fetch crossorigin=use-credentials` | 12, 6 warnings | 12, 6 warnings |

bugs.mjs 047 on WebKit 390 failed with the link tags (2 of 5 checks). So the build ships the same idea as one inline script in
`<head>` (before app.css, so it never waits on a stylesheet) that calls `fetch()` for the same 6 URLs and keeps the promises in
`window.__udxPre`; `getJSON()` takes each one once (falls back to a normal fetch if the early fetch rejected). Same fetch() in
every engine, so nothing is fetched twice and there is no preload warning. Tags/script are generated from public/current.json +
manifest by tools/preload_hints.mjs (run by build_web.mjs and the data build's precompress.mjs), so the static snapshot model stays.

Unknown: whether real iOS Safari reuses `as=fetch` preloads (Playwright's WebKit is not Safari); the script path does not depend on it.
