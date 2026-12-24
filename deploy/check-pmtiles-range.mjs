// Deploy gate for UDX-L01. A live (or wrangler dev) PMTiles URL must answer
// `Range: bytes=0-99` with 206 and exactly 100 bytes. Also checks a range
// that is not at the start of the file, an unsatisfiable range (416), and
// — when asked — that a missing /snap path is a 404 that is not cached as
// immutable HTML.
//
//   node deploy/check-pmtiles-range.mjs <pmtiles-url> [--file local.pmtiles] [--magic]
//        [--snap-miss <url>] [--plain <url>]
//
// Exit 0 only when every requested check passes. Does not deploy anything.
import { readFile } from "node:fs/promises";

const args = process.argv.slice(2);
function flag(name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
}
const url = args.find((a) => !a.startsWith("--") && a !== flag("--file") && a !== flag("--snap-miss") && a !== flag("--plain"));
if (!url) {
  console.error("usage: node deploy/check-pmtiles-range.mjs <pmtiles-url> [--file local.pmtiles] [--magic] [--snap-miss <url>] [--plain <url>]");
  process.exit(2);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error("FAIL", msg); }
function ok(msg) { console.log("ok", msg); }

async function ranged(target, range, maxBytes = 1024 * 1024) {
  const res = await fetch(target, { headers: { Range: range } });
  const advertised = Number(res.headers.get("content-length") || "");
  if (Number.isFinite(advertised) && advertised > maxBytes) {
    await res.body?.cancel();
    return { res, body: new Uint8Array(), tooBig: true, advertised };
  }
  const reader = res.body?.getReader();
  if (!reader) return { res, body: new Uint8Array(), tooBig: false, advertised };
  const chunks = [];
  let got = 0;
  while (got <= maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    chunks.push(value);
    if (got > maxBytes) {
      await reader.cancel();
      return { res, body: new Uint8Array(), tooBig: true, advertised: got };
    }
  }
  const body = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) { body.set(c, o); o += c.length; }
  return { res, body, tooBig: false, advertised };
}

function header(res, name) {
  return (res.headers.get(name) || "").toLowerCase();
}

// bytes=0-99 must be 206 and 100 bytes (the gate).
{
  const { res, body, tooBig, advertised } = await ranged(url, "bytes=0-99", 100);
  const cr = res.headers.get("content-range") || "";
  const len = res.headers.get("content-length");
  if (tooBig) fail(`${url} Range bytes=0-99 sent ${advertised || "more than 100"} bytes, want 100`);
  else if (res.status !== 206) fail(`${url} Range bytes=0-99 status ${res.status}, want 206`);
  else if (body.length !== 100) fail(`body ${body.length} bytes, want 100`);
  else if (len !== "100") fail(`content-length ${len}, want 100`);
  else if (!/^bytes 0-99\/\d+$/.test(cr)) fail(`content-range ${cr}`);
  else if (!header(res, "accept-ranges").includes("bytes")) fail("206 did not advertise Accept-Ranges: bytes");
  else ok(`206 bytes=0-99 → 100 bytes (${cr})`);
  if (args.includes("--magic") && (body[0] !== 0x50 || body[1] !== 0x4d)) fail("bytes 0-1 are not PMTiles magic");
  const file = flag("--file");
  if (file && body.length) {
    const disk = new Uint8Array(await readFile(file));
    const want = disk.subarray(0, Math.min(100, disk.length));
    if (body.length !== want.length || want.some((b, i) => b !== body[i])) fail("--file bytes 0-99 do not match the response");
    else ok("--file matches bytes 0-99");
  }
}

// A range past the first chunk, so a Worker that only special-cases "0-99" fails.
{
  const { res, body, tooBig, advertised } = await ranged(url, "bytes=100-149", 50);
  if (tooBig) fail(`bytes=100-149 sent ${advertised || "more than 50"} bytes, want 50`);
  else {
  const cr = res.headers.get("content-range") || "";
  if (res.status === 416) ok("bytes=100-149 is past the end of a short file");
  else if (res.status !== 206 || body.length !== 50 || res.headers.get("content-length") !== "50" || !cr.startsWith("bytes 100-149/")) {
    fail(`bytes=100-149 status ${res.status} len ${body.length} content-range ${cr}`);
  } else ok(`206 bytes=100-149 → 50 bytes`);
  }
}

// End of the file, from the size advertised above. Proves the server can seek.
{
  const probe = await ranged(url, "bytes=0-0");
  const cr = probe.res.headers.get("content-range") || "";
  const size = Number(cr.split("/")[1]);
  if (probe.res.status !== 206 || !Number.isSafeInteger(size) || size < 1) fail(`could not read size from ${cr}`);
  else if (size > 80) {
    const start = size - 20;
    const { res, body, tooBig } = await ranged(url, `bytes=${start}-${size - 1}`, 20);
    if (tooBig) fail("tail range was larger than 20 bytes");
    else if (res.status !== 206 || body.length !== 20) fail(`tail range status ${res.status} len ${body.length}, want 206 and 20 bytes`);
    else ok(`206 tail bytes=${start}-${size - 1} → 20 bytes of ${size}`);
    const file = flag("--file");
    if (file && body.length === 20) {
      const disk = new Uint8Array(await readFile(file));
      const want = disk.subarray(start, size);
      if (want.length !== 20 || want.some((b, i) => b !== body[i])) fail("tail bytes do not match --file");
      else ok("tail matches --file");
    }
  }
}

{
  const { res, body } = await ranged(url, "bytes=9000000000-9000000099");
  const cr = res.headers.get("content-range") || "";
  if (res.status !== 416 || body.length !== 0 || !cr.startsWith("bytes */")) fail(`unsatisfiable range status ${res.status} body ${body.length} ${cr}`);
  else ok(`416 ${cr}`);
}

const miss = flag("--snap-miss");
if (miss) {
  const res = await fetch(miss);
  const text = await res.text();
  const type = header(res, "content-type");
  const cc = header(res, "cache-control");
  if (res.status !== 404) fail(`snap miss ${miss} status ${res.status}`);
  else if (type.includes("html") || text.trimStart().startsWith("<")) fail("snap miss returned HTML");
  else if (cc.includes("immutable") || cc.includes("31536000")) fail(`snap miss cached as immutable (${cc})`);
  else ok(`snap miss 404 (${cc || "no cache"}, ${type || "no type"})`);
}

const plain = flag("--plain");
if (plain) {
  const { res, body } = await ranged(plain, "bytes=0-9");
  const ar = header(res, "accept-ranges");
  if (res.status === 206 && body.length === 10) {
    if (!ar.includes("bytes")) fail("plain URL returned 206 without Accept-Ranges");
    else ok("plain URL honors Range");
  } else if (ar.includes("bytes")) {
    fail(`plain URL advertises Accept-Ranges but returned ${res.status} and ${body.length} bytes for a 10-byte range`);
  } else ok(`plain URL does not advertise Accept-Ranges (status ${res.status}, ${body.length} bytes)`);
}

if (failures.length) {
  console.error(`pmtiles range gate: ${failures.length} failed`);
  process.exit(1);
}
console.log("pmtiles range gate: pass");
