import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildId, datasetVersion, healthBody, healthResponse, scriptPath } from "./health.mjs";
import { ensureLocalBoot } from "../app/tools/minify_boot.mjs";
import worker from "./worker.mjs";

await ensureLocalBoot();

const pub = join(dirname(fileURLToPath(import.meta.url)), "../app/public");

test("build id and dataset come from the shipped files", () => {
  const html = readFileSync(join(pub, "index.html"), "utf8");
  const src = scriptPath(html);
  assert.equal(src, "/app.dex300.2d303a031e6fab4918de5780d1b58cf9.js");
  const js = readFileSync(join(pub, src.slice(1)), "utf8");
  const current = readFileSync(join(pub, "current.json"), "utf8");
  assert.equal(buildId(js), "dex300");
  assert.equal(datasetVersion(current), "udx046");
  assert.deepEqual(healthBody(js, current), { ok: true, static: true, build: "dex300", dv: "udx046", db: null });
});

test("a missing marker is not replaced with a constant", () => {
  assert.equal(buildId('{"build":"udx.092 dex092","dv":"udx045"}'), null);
  assert.equal(buildId("no build here"), null);
  assert.equal(datasetVersion('{"v":1,"dv":"dex145"}'), null);
  assert.equal(datasetVersion("not json"), null);
  assert.equal(healthBody("no build here", '{"dv":"udx046"}'), null);
  assert.equal(scriptPath("<script src='/app.js'></script>"), null);
});

function assets(files) {
  return {
    ASSETS: {
      async fetch(req) {
        const path = new URL(req.url).pathname;
        const body = files[path];
        if (body == null) return new Response("missing", { status: 404 });
        return new Response(body);
      },
    },
  };
}

test("worker /api/health reads index, current.json, and the named script", async () => {
  const env = assets({
    "/index.html": '<script src="/app.dex145.abc.js"></script>',
    "/current.json": '{"v":1,"dv":"udx046","manifest":"/snap/udx046/manifest.json"}',
    "/app.dex145.abc.js": 'Qo="dex145"',
  });
  const res = await worker.fetch(new Request("https://ultredex.example/api/health"), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("x-ultredex-worker"), "1");
  assert.deepEqual(await res.json(), { ok: true, static: true, build: "dex145", dv: "udx046", db: null });

  const head = await worker.fetch(new Request("https://ultredex.example/api/health", { method: "HEAD" }), env);
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");

  const post = await worker.fetch(new Request("https://ultredex.example/api/health", { method: "POST" }), env);
  assert.equal(post.status, 405);
});

test("missing hashed assets 404 and extensionless routes stay the SPA", async () => {
  const env = {
    ASSETS: {
      async fetch(req) {
        const path = new URL(req.url).pathname;
        if (path !== "/index.html") {
          return new Response("<!doctype html><p>fixture-index</p>", {
            status: 200,
            headers: {
              "content-type": "text/html; charset=utf-8",
              "cache-control": "public, max-age=31536000, immutable",
            },
          });
        }
        return new Response("<!doctype html><p>fixture-index</p>", {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "public, max-age=31536000, immutable",
          },
        });
      },
    },
  };
  const misses = [
    "/app.dex999.e3207050e071447710359655cf1cd105.js",
    "/app.dex999.deadbeef.css",
    "/packs/parishes.deadbeef.json",
    "/geo/towns.abc123.json.gz",
    "/snap/udx046/pts/nope.json",
    "/app.dex999.deadbeef.js?unused=1",
  ];
  for (const path of misses) {
    const res = await worker.fetch(new Request("https://ultredex.example" + path), env);
    assert.equal(res.status, 404, path);
    assert.equal(res.headers.get("content-type"), "text/plain; charset=utf-8", path);
    assert.equal(res.headers.get("cache-control"), "no-store", path);
    assert.equal(await res.text(), "Not found", path);
  }

  const head = await worker.fetch(new Request("https://ultredex.example/app.dex999.deadbeef.js", { method: "HEAD" }), env);
  assert.equal(head.status, 404);
  assert.equal(head.headers.get("cache-control"), "no-store");
  assert.equal(head.headers.get("content-type"), "text/plain; charset=utf-8");

  for (const path of ["/p/postal:us:10001", "/test"]) {
    const spa = await worker.fetch(new Request("https://ultredex.example" + path), env);
    assert.equal(spa.status, 200, path);
    assert.equal(spa.headers.get("content-type"), "text/html; charset=utf-8", path);
    assert.equal(spa.headers.get("cache-control"), "no-cache", path);
    assert.match(await spa.text(), /fixture-index/);
  }
});

test("a missing /img/cand file is a 404 with no-store", async () => {
  const env = assets({
    "/index.html": "<!doctype html><title>Ultredex</title>",
  });
  const miss = await worker.fetch(new Request("https://ultredex.example/img/cand/missing.jpg"), env);
  assert.equal(miss.status, 404);
  assert.equal(miss.headers.get("cache-control"), "no-store");
  assert.equal((miss.headers.get("cache-control") || "").includes("immutable"), false);
  assert.equal(miss.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal(await miss.text(), "Not found");

  const head = await worker.fetch(new Request("https://ultredex.example/img/cand/missing.jpg", { method: "HEAD" }), env);
  assert.equal(head.status, 404);
  assert.equal(head.headers.get("cache-control"), "no-store");
  await head.body?.cancel();

  const page = await worker.fetch(new Request("https://ultredex.example/p/someone"), env);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("cache-control"), "no-cache");
  assert.match(await page.text(), /Ultredex/);
});

test("worker /api/health fails closed when the build id is absent", async () => {
  const env = assets({
    "/index.html": '<script src="/app.js"></script>',
    "/current.json": '{"dv":"udx046"}',
    "/app.js": "var x=1",
  });
  const res = await healthResponse(env, "https://ultredex.example/api/health");
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { ok: false, error: "build_id_unavailable" });
});
