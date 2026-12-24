// dex094: appends the bottom nav (src/web/ins094.js, minified) to public/app.js and its CSS to public/app.css,
// and writes the lazy Insights worker to public/insights.js. Idempotent: an earlier dex094 block is replaced.
// Run from app/: node tools/build_nav094.mjs   (needs esbuild, already a dev dependency of the app build)
import { transformSync } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
const MARK_JS = "\n/*udx-ins094*/", MARK_CSS = "\n/* udx-ins094 */\n";
const min = (f, loader = "js") => transformSync(readFileSync(f, "utf8"), { loader, minify: true, target: "es2020", legalComments: "none" }).code.trim();
const strip = (s, m) => (s.includes(m) ? s.slice(0, s.indexOf(m)) : s).replace(/\s+$/, "");
const js = strip(readFileSync("public/app.js", "utf8"), MARK_JS);
writeFileSync("public/app.js", js + MARK_JS + min("src/web/ins094.js") + "\n");
const css = strip(readFileSync("public/app.css", "utf8"), MARK_CSS);
writeFileSync("public/app.css", css + "\n" + MARK_CSS + min("src/web/ins094.css", "css") + "\n");
writeFileSync("public/insights.js", min("src/web/insights094.js") + "\n");
console.log("app.js", readFileSync("public/app.js").length, "app.css", readFileSync("public/app.css").length, "insights.js", readFileSync("public/insights.js").length);
