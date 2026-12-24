// dex145: public/app.js, app.css, index.html, and current.json are the live frontend
// (see tools/check_dex145.mjs). src/web still describes dex094 and does not rebuild
// these bytes. UDX_REBUILD_WEB=1 runs the older esbuild path and overwrites them.
// dex166: global cities are precomputed by tools/build_global_cities.py and committed
// as public/gcities.json. UDX_BUILD_CITIES=1 refreshes that file from the live snapshot.
// The candidate shard is public/candidates.json. UDX_BUILD_CANDIDATES=1 refreshes it.
if (process.env.UDX_BUILD_CITIES === "1" || process.env.UDX_BUILD_CANDIDATES === "1") {
  const { spawnSync } = await import("node:child_process");
  if (process.env.UDX_BUILD_CITIES === "1") {
    const built = spawnSync("python3", ["tools/build_global_cities.py"], { stdio: "inherit" });
    if (built.status) process.exit(built.status ?? 1);
  }
  if (process.env.UDX_BUILD_CANDIDATES === "1") {
    const built = spawnSync("python3", ["tools/build_candidates.py"], { stdio: "inherit" });
    if (built.status) process.exit(built.status ?? 1);
  }
}
if (process.env.UDX_REBUILD_WEB !== "1") {
  console.log("dex145: keeping the shipped public frontend (set UDX_REBUILD_WEB=1 to rebundle from src/web)");
  process.exit(0);
}
// udx.001 frontend bundle: src/web/main.ts -> public/app.js (esbuild, no network).
// udx.036: production bundle is minified (esbuild minify; UDX_NO_MINIFY=1 for a readable debug build).
// The source map is "external": app.js carries no sourceMappingURL comment, so no browser or perf run ever fetches it.
// udx.056: the map is moved to ./maps after the build (not under public/, so it is never served).
const { build } = await import("esbuild");
await build({
  entryPoints: ["src/web/main.ts"],
  bundle: true, format: "iife", target: "es2020", minify: process.env.UDX_NO_MINIFY !== "1", sourcemap: "external", legalComments: "none",
  outfile: "public/app.js", logLevel: "info",
});
// udx.056: the source map is not public. It is moved to ./maps (outside public/, never served; the server also 404s *.map)
{
  const { renameSync, mkdirSync, existsSync } = await import("node:fs");
  mkdirSync("maps", { recursive: true });
  if (existsSync("public/app.js.map")) renameSync("public/app.js.map", "maps/app.js.map");
}
// udx.051: postal search code, loaded on the first code-like Geo query only (window.UdxPostal)
await build({ entryPoints: ["src/web/postal.ts"], bundle: true, format: "iife", globalName: "UdxPostal", target: "es2020", minify: process.env.UDX_NO_MINIFY !== "1", legalComments: "none", outfile: "public/postal.js", logLevel: "info" });
// udx.055: canvas points layer (needs Leaflet's global L), loaded right after leaflet.js with the map (window.UdxPts)
await build({ entryPoints: ["src/web/listpts.ts"], bundle: true, format: "iife", globalName: "UdxPts", target: "es2020", minify: process.env.UDX_NO_MINIFY !== "1", legalComments: "none", outfile: "public/listpts.js", logLevel: "info" });
// udx.033: .br/.gz next to the app assets (originals kept); the snapshot is precompressed with `node tools/precompress.mjs`.
// udx.047: boot preload hints for the current snapshot go into index.html before it is precompressed.
// udx.050: split the snapshot geo-index into its boot part and its counties part (derived files, original kept)
const { splitGeoIndex } = await import("./split_geo_index.mjs");
const giParts = splitGeoIndex();
const { writePreloadHints } = await import("./preload_hints.mjs");
writePreloadHints();
// udx.051: postal search files into the snapshot (checksum-verified), index.json precompressed with it
const { copyPostal } = await import("./postal_copy.mjs");
const postalIdx = copyPostal();
const { precompress } = await import("./precompress.mjs");
if (postalIdx) precompress([postalIdx]);
if (giParts) precompress([giParts.boot.slice(giParts.boot.indexOf("public/")), giParts.counties.slice(giParts.counties.indexOf("public/"))]);
precompress(["public/index.html", "public/app.js", "public/postal.js", "public/listpts.js", "public/app.css", "public/lib"]); // udx.056: no app.js.map
// dex069 (UDX-033): fail the build if the index.html hints (or its .br/.gz) do not match what boot() will fetch
(await import("./check_preload.mjs")).assertPreload();
// udx.055: the derived list-points pack (tools/build_list_points.py) and the manifest that lists it
{
  const { readFileSync } = await import("node:fs");
  const cur = JSON.parse(readFileSync("public/current.json", "utf8"));
  const m = JSON.parse(readFileSync("public" + cur.manifest, "utf8"));
  if (m.lp) precompress(["public" + cur.manifest, "public" + cur.manifest.replace(/manifest\.[^/]+$/, "") + m.lp.b]);
}
