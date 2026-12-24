// /api/health reports the build id and dataset that the shipped files
// actually contain. The id is the Qo="dexNNN" assignment in the app
// script named by index.html. The dataset is current.json "dv".
// Neither value is a hand-edited constant in this module.

export function scriptPath(html) {
  const m = String(html).match(/<script\s+src="(\/[^"]+\.js)"/);
  return m ? m[1] : null;
}

export function buildId(js) {
  const m = String(js).match(/Qo="(dex\d+)"/);
  return m ? m[1] : null;
}

export function datasetVersion(currentText) {
  let cur;
  try { cur = JSON.parse(currentText); } catch { return null; }
  if (!cur || typeof cur.dv !== "string" || !/^udx\d+$/.test(cur.dv)) return null;
  return cur.dv;
}

export function healthBody(js, currentText) {
  const build = buildId(js);
  const dv = datasetVersion(currentText);
  if (!build || !dv) return null;
  return { ok: true, static: true, build, dv, db: null };
}

async function readText(env, origin, path) {
  const res = await env.ASSETS.fetch(new Request(new URL(path, origin)));
  if (!res.ok) {
    await res.body?.cancel();
    return null;
  }
  return res.text();
}

export async function healthResponse(env, requestUrl) {
  const origin = new URL(requestUrl).origin;
  const index = await readText(env, origin, "/index.html");
  const current = await readText(env, origin, "/current.json");
  const src = index && scriptPath(index);
  const js = src ? await readText(env, origin, src) : null;
  const body = index && current && js ? healthBody(js, current) : null;
  if (!body) {
    return new Response(JSON.stringify({ ok: false, error: "build_id_unavailable" }), {
      status: 500,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  }
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-ultredex-worker": "1",
    },
  });
}
