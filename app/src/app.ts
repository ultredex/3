import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { healthBody, scriptPath } from "../../wr/health.mjs";

// udx.001: local, static-only app. No database access of any kind.
// /api/health is read from the shipped page (script build id and current.json),
// the same derivation as wr/health.mjs. Every data request is a static snapshot file.
const PUB = join(dirname(fileURLToPath(import.meta.url)), "../public");

export function readHealth() {
  const html = readFileSync(join(PUB, "index.html"), "utf8");
  const src = scriptPath(html);
  if (!src?.startsWith("/") || src.includes("..")) return null;
  const js = readFileSync(join(PUB, src.slice(1)), "utf8");
  const current = readFileSync(join(PUB, "current.json"), "utf8");
  return healthBody(js, current);
}

export function createApp() {
  const app = new Hono();

  app.get("/api/health", (c) => {
    const body = readHealth();
    if (!body) return c.json({ ok: false, error: "build_id_unavailable" }, 500);
    return c.json(body);
  });

  // Live API is intentionally absent in the mockup.
  app.all("/api/*", (c) => c.json({ ok: false, error: "static_only", build: readHealth()?.build ?? null }, 404));

  return app;
}
