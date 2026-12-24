// dex165: blur accepts in the page, and not when the tab or window has left.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");

function endOfFn(src, name) {
  const at = src.indexOf("function " + name + "(");
  if (at < 0) throw new Error("missing " + name);
  let depth = 0;
  for (let k = src.indexOf("{", at); k < src.length; k++) {
    if (src[k] === "{") depth++;
    else if (src[k] === "}") {
      depth--;
      if (depth === 0) return k + 1;
    }
  }
  throw new Error("unclosed " + name);
}

const later = [];
const document = {
  hidden: false,
  focus: true,
  hasFocus() { return this.focus; },
  getElementById() { return null; },
  addEventListener() {},
};
const sandbox = { document, later, setTimeout(fn) { later.push(fn); return later.length; } };
vm.createContext(sandbox);
const ghostSrc = app.slice(app.indexOf("var udxGhostFull"), endOfFn(app, "udxGhostOnBlur"));
vm.runInContext(
  ghostSrc + `
let accepted = 0;
udxGhostAccept = function () { accepted++; return true; };
this.api = {
  udxGhostOnBlur, udxNoteFocusLeft,
  reset() { accepted = 0; udxWinBlur = false; udxBlurGen = 0; udxGhostArm = 0; udxComposing = false; },
  arm(v) { udxGhostArm = v ? 1 : 0; },
  focusBack() { udxWinBlur = false; },
  accepted() { return accepted; },
  flush() { const fn = later.shift(); if (fn) fn(); },
};
`,
  sandbox,
);
const api = sandbox.api;
function fresh() {
  later.length = 0;
  document.hidden = false;
  document.focus = true;
  api.reset();
}

fresh();
document.hidden = true;
api.udxGhostOnBlur();
api.flush();
assert.equal(api.accepted(), 0, "hidden blur does not accept");

document.hidden = false;
api.udxNoteFocusLeft();
api.udxGhostOnBlur();
api.flush();
assert.equal(api.accepted(), 0, "window-unfocused blur does not accept");

api.focusBack();
document.focus = false;
api.udxGhostOnBlur();
api.flush();
assert.equal(api.accepted(), 0, "hasFocus() false does not accept");

document.focus = true;
api.udxGhostOnBlur();
assert.equal(api.accepted(), 0, "in-page accept waits until after the blur turn");
api.flush();
assert.equal(api.accepted(), 1, "in-page blur accepts");

const seen = api.accepted();
api.udxGhostOnBlur();
api.udxNoteFocusLeft();
api.flush();
assert.equal(api.accepted(), seen, "window blur before the timer cancels the accept");

api.focusBack();
document.hidden = false;
api.udxGhostOnBlur();
document.hidden = true;
api.udxNoteFocusLeft();
api.flush();
assert.equal(api.accepted(), seen, "hiding the page before the timer cancels the accept");

api.focusBack();
document.hidden = false;
api.arm(1);
api.udxGhostOnBlur();
api.flush();
assert.equal(api.accepted(), seen, "a click on a result, clear, search, or back does not accept");
assert.ok(app.includes('(t.key==="Tab"||t.key==="Enter")&&udxGhostAccept()'), "Tab and Enter still accept");
assert.ok(app.includes('t.key==="Escape"') && app.includes("udxGhostDismiss"), "Esc still dismisses");
console.log("ghost blur: hidden and unfocused blur does not accept");
