// Build the shipped boot assets from the editable sources.
// app.js, app.css, and wadm.js stay the files people edit. The hashed names
// are minified copies. They are not committed. --stage writes them into a
// deploy stage and retargets that stage's index.html. --local writes the
// same gitignored files into app/public so a fresh checkout can run tests.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { minify } from "terser";

const pub = join(dirname(fileURLToPath(import.meta.url)), "../public");

function md5(buf) {
  return createHash("md5").update(buf).digest("hex");
}

// CSS filenames are blake3(base64(bytes) + "css")[:32], the same id check_dex145 records.
function blake3css(buf) {
  const payload = Buffer.concat([Buffer.from(buf.toString("base64")), Buffer.from("css")]);
  const py = spawnSync("python3", ["-c", "import sys; from blake3 import blake3; sys.stdout.write(blake3(sys.stdin.buffer.read()).hexdigest())"], { input: payload });
  if (py.status !== 0) throw new Error("blake3 python package is required to name the CSS asset\n" + (py.stderr || ""));
  return py.stdout.toString().slice(0, 32);
}

export function minifyCss(css) {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const c = css[i];
    if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      i = end < 0 ? css.length : end + 2;
      continue;
    }
    if (c === "\"" || c === "'") {
      const q = c;
      out += c;
      i++;
      while (i < css.length) {
        out += css[i];
        if (css[i] === "\\") {
          i++;
          if (i < css.length) out += css[i];
          i++;
          continue;
        }
        if (css[i] === q) { i++; break; }
        i++;
      }
      continue;
    }
    if (/\s/.test(c)) {
      let j = i;
      while (j < css.length && /\s/.test(css[j])) j++;
      const prev = out[out.length - 1] || "";
      const next = css[j] || "";
      // calc() requires spaces around + and -. Dropping them makes --top invalid
      // and the search bar covers the profile Back button.
      const drop = !prev || !next || /[{}:;,>~]/.test(prev) || /[{}:;,>~]/.test(next) || prev === "(" || next === ")" || next === "(";
      if (!drop) out += " ";
      i = j;
      continue;
    }
    out += c;
    i++;
  }
  return out.trim() + "\n";
}

async function minifyJs(src, reserved) {
  const result = await minify(src, {
    compress: { passes: 2 },
    mangle: { reserved },
    format: { comments: false },
  });
  if (!result.code) throw new Error("terser returned no code");
  return result.code.endsWith("\n") ? result.code : result.code + "\n";
}

export async function buildBoot() {
  const appSrc = readFileSync(join(pub, "app.js"), "utf8");
  const id = /Qo="(dex\d+)"/.exec(appSrc)?.[1];
  if (!id) throw new Error("app.js has no Qo build id");
  const appMin = await minifyJs(appSrc, ["Qo"]);
  if (!appMin.includes(`Qo="${id}"`)) throw new Error("minified app.js lost Qo=\"" + id + "\"");
  const cssMin = minifyCss(readFileSync(join(pub, "app.css"), "utf8"));
  const wadmMin = await minifyJs(readFileSync(join(pub, "wadm.js"), "utf8"), []);
  const appName = `app.${id}.${md5(Buffer.from(appMin))}.js`;
  const cssName = `app.dex256.${blake3css(Buffer.from(cssMin))}.css`;
  const wadmName = `wadm.dex279.${md5(Buffer.from(wadmMin))}.js`;
  return {
    id,
    app: { name: appName, body: appMin },
    css: { name: cssName, body: cssMin },
    wadm: { name: wadmName, body: wadmMin },
  };
}

function retarget(html, boot) {
  html = html.replace(/app\.dex\d+\.[0-9a-f]{32}\.js/g, boot.app.name);
  html = html.replace(/app\.dex256\.[0-9a-f]{32}\.css/g, boot.css.name);
  html = html.replace(/wadm\.dex279\.[0-9a-f]{32}\.js/g, boot.wadm.name);
  return html;
}

export async function writeBoot(outDir, { rewriteIndex = true } = {}) {
  const boot = await buildBoot();
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, boot.app.name), boot.app.body);
  writeFileSync(join(outDir, boot.css.name), boot.css.body);
  writeFileSync(join(outDir, boot.wadm.name), boot.wadm.body);
  for (const name of readdirSync(outDir)) {
    if (/^app\.dex\d+\.[0-9a-f]{32}\.js$/.test(name) && name !== boot.app.name) unlinkSync(join(outDir, name));
    if (/^app\.dex256\.[0-9a-f]{32}\.css$/.test(name) && name !== boot.css.name) unlinkSync(join(outDir, name));
    if (/^wadm\.dex279\.[0-9a-f]{32}\.js$/.test(name) && name !== boot.wadm.name) unlinkSync(join(outDir, name));
  }
  const indexPath = join(outDir, "index.html");
  if (rewriteIndex && existsSync(indexPath)) {
    writeFileSync(indexPath, retarget(readFileSync(indexPath, "utf8"), boot));
  }
  return boot;
}

export async function ensureLocalBoot() {
  const boot = await buildBoot();
  const missing = [boot.app.name, boot.css.name, boot.wadm.name].some((name) => !existsSync(join(pub, name)));
  if (missing) await writeBoot(pub, { rewriteIndex: false });
  return boot;
}

const invoked = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
const args = invoked ? process.argv.slice(2) : null;
if (args && args[0] === "--stage") {
  const stage = args[1];
  if (!stage) throw new Error("usage: minify_boot.mjs --stage <dir>");
  const boot = await writeBoot(stage, { rewriteIndex: true });
  console.log(JSON.stringify({
    id: boot.id,
    stage,
    app: { name: boot.app.name, bytes: Buffer.byteLength(boot.app.body) },
    css: { name: boot.css.name, bytes: Buffer.byteLength(boot.css.body) },
    wadm: { name: boot.wadm.name, bytes: Buffer.byteLength(boot.wadm.body) },
  }));
} else if (args && (args[0] === "--local" || args.length === 0)) {
  const boot = await writeBoot(pub, { rewriteIndex: false });
  console.log(JSON.stringify({
    id: boot.id,
    app: { name: boot.app.name, bytes: Buffer.byteLength(boot.app.body) },
    css: { name: boot.css.name, bytes: Buffer.byteLength(boot.css.body) },
    wadm: { name: boot.wadm.name, bytes: Buffer.byteLength(boot.wadm.body) },
  }));
} else if (args) {
  throw new Error("usage: minify_boot.mjs [--local | --stage <dir>]");
}
