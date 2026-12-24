// udx189: dex077 app-only build (run node tools/preload_hints.mjs first)
import { build } from "esbuild"; import { renameSync, mkdirSync, existsSync } from "node:fs";
await build({ entryPoints: ["src/web/main.ts"], bundle: true, format: "iife", target: "es2020", minify: true, sourcemap: "external", legalComments: "none", outfile: "public/app.js", logLevel: "info" });
mkdirSync("maps", { recursive: true }); if (existsSync("public/app.js.map")) renameSync("public/app.js.map", "maps/app.js.map");
const { precompress } = await import("./tools/precompress.mjs");
precompress(["public/app.js", "public/index.html"]);
(await import("./tools/check_preload.mjs")).assertPreload();
