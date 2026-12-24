import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApp } from "./app.js";
import { precompressed, conditional } from "./precompressed.js";

// Local mockup server. Reads no env files and no DATABASE_URL.
// udx.033: precompressed .br/.gz siblings (tools/precompress.mjs) are served by Accept-Encoding before serveStatic,
// which still serves the uncompressed originals (no usable Accept-Encoding, Range requests, files without variants).
const SNAP_CC = "public, max-age=31536000, immutable";
const app = createApp();
// dex076 / UDX-041: CORS + Accept-Ranges on every /snap/* response (precompressed and serveStatic)
const snapCors = async (c: any, next: any) => {
  c.header("Accept-Ranges", "bytes");
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges");
  return next();
};
app.use("/snap/*", snapCors);
app.use("/snap/*", precompressed({ root: "./public", cacheControl: () => SNAP_CC }));
// dex076 / UDX-041: expose Accept-Ranges always; ACAO + expose Content-Range/Accept-Ranges so WebKit phone Range fetches do not pageerror on access control checks (same-origin still)
const snapFound = (_p: string, c: any) => {
  c.header("Cache-Control", SNAP_CC);
  c.header("Accept-Ranges", "bytes");
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges");
};
app.use("/snap/*", serveStatic({ root: "./public", onFound: snapFound }));
// udx.056: source maps are never served (the build writes them to ./maps, outside public/); any *.map request is a 404
app.get("*", async (c, next) => (/\.map(?:\.(?:br|gz))?$/i.test(c.req.path) ? c.text("Not found", 404) : next()));
// udx.056: app shell revalidation (ETag + 304, see conditional() in precompressed.ts); 200s still come from the two below
app.use("/*", conditional({ root: "./public", cacheControl: () => "no-cache" }));
app.use("/*", precompressed({ root: "./public", cacheControl: () => "no-cache" }));
app.use("/*", serveStatic({ root: "./public", onFound: (_p, c) => { c.header("Cache-Control", "no-cache"); } }));
app.get("*", conditional({ root: "./public", path: "./public/index.html", cacheControl: () => "no-cache" }));
app.get("*", precompressed({ root: "./public", path: "./public/index.html", cacheControl: () => "no-cache" }));
app.get("*", serveStatic({ path: "./public/index.html" })); // SPA fallback

const port = Number(process.env.PORT ?? 8892);
if (port < 8890 || port > 8922) throw new Error("udx mockup: use a port in 8890-8922 (app-fix37: 8892)");
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, (info) =>
  console.log(`ultredex mockup on http://127.0.0.1:${info.port}`),
);
