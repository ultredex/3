// BUG-006: mt/mount, ft/fort, and st/saint (with or without a trailing period)
// search the same rows in both directions. A bare "st" stays a word prefix,
// so "sta" still matches Stanislaus and the "st" list stays larger than "saint".
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { openPage, startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const localHtml = readFileSync(join(here, "../public/index.html"), "utf8");
const localScript = localHtml.match(/src="(\/app\.dex300\.[^"]+)"/)[1];
const origin = process.env.UDX_ORIGIN || "https://ultredex.ultredex.workers.dev";
const live = await fetch(origin + "/");
assert.equal(live.status, 200);
let html = await live.text();
assert.match(html, /app\.dex\d+\.[^"]+\.js/);
html = html.replace(/src="\/app\.dex\d+\.[^"]+\.js"/, `src="${localScript}"`);
const js = readFileSync(join(here, "../public/app.js"));

const server = await startServer({
  overlays: { "/": html, "/index.html": html, [localScript]: js },
});
const page = await openPage(server.port);
try {
  const found = await page.evaluate(`(async () => {
    const input = document.getElementById("q");
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    function names() {
      return [...document.querySelectorAll("#list > li")].map((li) => (li.innerText || "").split("\\n")[0]);
    }
    async function type(q) {
      input.value = "";
      input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
      await wait(40);
      let acc = "";
      for (const ch of q) {
        acc += ch;
        input.value = acc;
        input.dispatchEvent(new InputEvent("input", { bubbles: true, data: ch, inputType: "insertText" }));
        await wait(25);
      }
      // The other spelling's place bucket loads after the keystroke. Wait it out, then require the list to sit still.
      await wait(200);
      let prev = "";
      let stable = 0;
      let list = names();
      for (let i = 0; i < 40; i++) {
        await wait(100);
        list = names();
        const now = list.join("\\n");
        if (now === prev && list.length) stable++;
        else stable = 0;
        prev = now;
        if (i >= 12 && stable >= 3) break;
      }
      return { n: list.length, names: list, count: (document.getElementById("count") || {}).textContent || "", find: __udxFind(q) };
    }
    const qs = ["mt sinai", "mount sinai", "mt. sinai", "ft worth", "fort worth", "ft. worth", "st louis", "saint louis", "st. louis", "st", "sta", "saint", "mt", "mount"];
    const out = {};
    for (const q of qs) out[q] = await type(q);
    return out;
  })()`);

  function setOf(q) {
    return [...found[q].names].sort();
  }
  function same(a, b) {
    assert.deepEqual(setOf(a), setOf(b), `${a} (${found[a].n}) vs ${b} (${found[b].n})`);
    assert.ok(found[a].n > 1, a);
  }

  // Six directions: each abbreviation and its spelled-out word, both ways.
  same("mt sinai", "mount sinai");
  same("mount sinai", "mt sinai");
  same("ft worth", "fort worth");
  same("fort worth", "ft worth");
  same("st louis", "saint louis");
  same("saint louis", "st louis");
  same("mt. sinai", "mount sinai");
  same("ft. worth", "fort worth");
  same("st. louis", "st louis");

  assert.ok(setOf("mount sinai").includes("Mount Sinai CDP"), found["mount sinai"].names.join(" | "));
  assert.ok(setOf("mt sinai").includes("Mount Sinai Union Free School District"));
  assert.ok(setOf("fort worth").includes("Fort Worth city"));
  assert.ok(setOf("ft worth").includes("Fort Worth Airlines"));
  assert.ok(setOf("fort worth").includes("Fort Worth Independent School District"));
  assert.ok(setOf("st louis").some((n) => n === "St. Louis Park city" || n.startsWith("St. Louisvill")));
  assert.ok(setOf("saint louis").some((n) => n === "St. Louis Park city" || n.startsWith("St. Louisvill")));
  assert.ok(setOf("saint louis").some((n) => /^saint louis$/i.test(n) || n.startsWith("Saint Louis")));

  // "st" stays a word prefix for other terms. It is not rewritten into "saint".
  assert.ok(found.sta.names.includes("Stanislaus County"), found.sta.names.slice(0, 12).join(" | "));
  assert.ok(found.sta.find.n > 1000, found.sta.find.n);
  assert.ok(found.st.find.n > found.saint.find.n, `${found.st.find.n} vs ${found.saint.find.n}`);
  assert.ok(found.mt.names.includes("Mt San Antonio College"), found.mt.names.slice(0, 8).join(" | "));
  assert.equal(found.mt.names.includes("Mount Joy borough"), false);

  console.log("abbrev both ways", {
    sinai: found["mt sinai"].n,
    worth: found["ft worth"].n,
    louis: found["st louis"].n,
    st: found.st.find.n,
    sta: found.sta.find.n,
  });
} finally {
  await page.close();
  await server.close();
}
