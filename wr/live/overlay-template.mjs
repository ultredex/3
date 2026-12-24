// dex145 + PR #30 overlay (5064c1f). The asset set is kept as deployed
// (keep_assets). index.html and the new hashed bundle are served from the
// Worker so the full asset stage does not have to be re-uploaded.
import live from "./worker.js";
import indexHtml from "./index.html";
import bundleJs from "./bundle.js.txt";
const OVERLAY = {
  "/index.html": { body: indexHtml, type: "text/html", etag: '"c16d053ac7e7ef714c1899c3c6c42ca8"' },
  "/app.dex145.b0b053a19cd7fad2e4f4d3938e99c57a.js": { body: bundleJs, type: "application/javascript", etag: '"b0b053a19cd7fad2e4f4d3938e99c57a"' },
};
const enc = new TextEncoder();
const BYTES = {};
for (const [k, v] of Object.entries(OVERLAY)) BYTES[k] = enc.encode(v.body);
function serve(path, req) {
  const o = OVERLAY[path];
  const headers = new Headers({ "content-type": o.type, etag: o.etag, "cache-control": "public, max-age=0, must-revalidate" });
  const inm = req.headers.get("if-none-match");
  if (inm && inm.split(",").map((s) => s.trim().replace(/^W\//, "")).includes(o.etag)) {
    return new Response(null, { status: 304, headers });
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD", "cache-control": "no-store" } });
  }
  headers.set("content-length", String(BYTES[path].length));
  return new Response(req.method === "HEAD" ? null : BYTES[path], { status: 200, headers });
}
function wrap(env) {
  const assets = env.ASSETS;
  return {
    ...env,
    ASSETS: {
      fetch(input, init) {
        const req = input instanceof Request && init === undefined ? input : new Request(input, init);
        const path = new URL(req.url).pathname;
        if (Object.prototype.hasOwnProperty.call(OVERLAY, path)) return Promise.resolve(serve(path, req));
        return assets.fetch(input, init);
      },
    },
  };
}
export default {
  fetch(request, env, ctx) {
    return live.fetch(request, wrap(env), ctx);
  },
};
