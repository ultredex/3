// dex279: the geo bar for a state is that state's Ultrevote flag, already
// cut to the state outline. dex180 replaced Sf() with a generated
// silhouette, so Pennsylvania drew as a black shape (a round disc until
// dex193 cleared the .cic chrome). Territories that have an outline still
// use that silhouette. The Dex filter keeps the same flag file.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { openPage, startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
assert.match(app, /Qo="dex300"/);

const flags = new Set(readdirSync(join(pub, "img/stateflags")).filter((n) => n.endsWith(".png")));
const states = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut",
  "Delaware", "District_of_Columbia", "Florida", "Georgia", "Hawaii", "Idaho",
  "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland",
  "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana",
  "Nebraska", "Nevada", "New_Hampshire", "New_Jersey", "New_Mexico", "New_York",
  "North_Carolina", "North_Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania",
  "Rhode_Island", "South_Carolina", "South_Dakota", "Tennessee", "Texas", "Utah",
  "Vermont", "Virginia", "Washington", "West_Virginia", "Wisconsin", "Wyoming",
];
assert.equal(states.length, 51);
for (const name of states) assert.ok(flags.has(name + ".png"), name);

for (const name of [
  "District of Columbia",
  "American Samoa",
  "Guam",
  "Commonwealth of the Northern Mariana Islands",
  "Puerto Rico",
  "United States Virgin Islands",
]) {
  assert.ok(app.includes(JSON.stringify(name) + ":[[["), name + " outline");
}
assert.match(app, /60:"as",66:"gu",69:"mp",72:"pr",78:"vi"/);
assert.match(app, /fill:#222;stroke:none/);
assert.match(app, /background:none;border-radius:0/);

const server = await startServer();
const page = await openPage(server.port, { find: false });
try {
  const view = await page.evaluate(`(async () => {
    const bar = () => {
      const el = document.getElementById("th3");
      const path = el && el.querySelector("path");
      const cic = el && el.querySelector(".cic, .cic.geo");
      const ps = path ? getComputedStyle(path) : null;
      const cs = cic ? getComputedStyle(cic) : null;
      return {
        ph: document.getElementById("gq").placeholder,
        dlen: path ? path.getAttribute("d").length : 0,
        fill: path ? path.getAttribute("fill") : "",
        stroke: ps ? ps.stroke : "",
        pfill: ps ? ps.fill : "",
        bg: cs ? cs.backgroundColor : "",
        radius: cs ? cs.borderRadius : "",
        circle: !!(el && el.querySelector("circle")),
      };
    };
    const flag = async (sel) => {
      const img = document.querySelector(sel);
      if (!img) return { src: "", cls: "", corner: -1, mid: -1, bg: "", radius: "" };
      if (!img.complete) await img.decode().catch(() => {});
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const cic = img.closest(".cic, .dic");
      const cs = cic ? getComputedStyle(cic) : null;
      return {
        src: img.getAttribute("src"),
        cls: img.parentElement.className,
        corner: g.getImageData(0, 0, 1, 1).data[3],
        mid: g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3],
        bg: cs ? cs.backgroundColor : "",
        radius: cs ? cs.borderRadius : "",
      };
    };
    window.__udxEt("42");
    await new Promise((r) => setTimeout(r, 400));
    const pa = await flag("#th3 img");
    pa.ph = document.getElementById("gq").placeholder;
    window.__udxRe("state:42");
    await new Promise((r) => setTimeout(r, 400));
    const paFlag = await flag("#th2 img");
    window.__udxEt("11");
    await new Promise((r) => setTimeout(r, 250));
    const dc = await flag("#th3 img");
    dc.ph = document.getElementById("gq").placeholder;
    window.__udxRe("state:11");
    await new Promise((r) => setTimeout(r, 300));
    const dcFlag = await flag("#th2 img");
    window.__udxEt("72");
    await new Promise((r) => setTimeout(r, 250));
    const pr = bar();
    return { pa, paFlag, dc, dcFlag, pr };
  })()`);

  assert.equal(view.pa.ph, "Pennsylvania");
  assert.equal(view.pa.src, "/img/stateflags/Pennsylvania.png");
  assert.match(view.pa.cls, /\bsflag\b/);
  assert.equal(view.pa.corner, 0, "geo bar flag corner is outside the state shape");
  assert.ok(view.pa.mid > 200, "geo bar flag center is inside the state shape");
  assert.equal(view.pa.bg, "rgba(0, 0, 0, 0)");
  assert.equal(view.pa.radius, "0px");

  assert.equal(view.paFlag.src, "/img/stateflags/Pennsylvania.png");
  assert.match(view.paFlag.cls, /\bsflag\b/);
  assert.equal(view.paFlag.corner, 0, "flag corner is outside the state shape");
  assert.ok(view.paFlag.mid > 200, "flag center is inside the state shape");

  assert.equal(view.dc.ph, "District of Columbia");
  assert.equal(view.dc.src, "/img/stateflags/District_of_Columbia.png");
  assert.match(view.dc.cls, /\bsflag\b/);
  assert.equal(view.dc.corner, 0);
  assert.equal(view.dc.bg, "rgba(0, 0, 0, 0)");
  assert.equal(view.dc.radius, "0px");
  assert.equal(view.dcFlag.src, "/img/stateflags/District_of_Columbia.png");
  assert.equal(view.dcFlag.corner, 0);

  assert.equal(view.pr.ph, "Puerto Rico");
  assert.ok(view.pr.dlen > 100, "Puerto Rico silhouette");
  assert.equal(view.pr.fill, "#222");
  assert.equal(view.pr.circle, false);
  assert.equal(view.pr.bg, "rgba(0, 0, 0, 0)");

  console.log("dex279 state icons: PA geo bar and Dex filter use the Ultrevote flag in the state shape");
} finally {
  await page.close();
  await server.close();
}
