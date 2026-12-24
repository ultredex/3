# Live Worker script

`worker.js` is the script deployed on both Workers `ultredex` and `v1`. It was downloaded from Cloudflare on Nov 19 at 4:53 AM ET and is byte-identical on both. This is BUG-008. `wr/worker.mjs` at b7cb8f3 does not set `x-ultredex-worker` and does not serve `/api/health`. This directory records the live script. It does not replace `wr/worker.mjs`.

Bundle-only builds ship by wrapping that script. `overlay-template.mjs` is the pattern: `keep_assets: true`, import `./worker.js`, and serve `index.html` plus the hashed bundle from the Worker so the rest of the asset set stays as deployed. PRs #30, #33, and #34 went live this way on Nov 19, from 4:59 to 5:36 AM ET. Roll those back with Cloudflare versions.

A direct request for `/index.html` still serves the previously uploaded asset until a full asset upload. The overlay replaces that path only when the Worker handles the fetch.

`/api/health` in `worker.js` hard-codes `build: "udx.092 dex092"` and `dv: "udx045"`.
