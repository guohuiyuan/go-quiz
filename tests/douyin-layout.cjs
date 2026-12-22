// Run with node --test tests/douyin-layout.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Exercise only the geometry, independently of the host SDK and the question bank.
const code = fs.readFileSync(path.join(__dirname, "../canvas/main.js"), "utf8");
const start = code.indexOf("function practiceBounds(");
const end = code.indexOf("function resize()", start);
assert.ok(start >= 0 && end > start);
const bounds = vm.runInNewContext("(" + code.slice(start, end).trim() + ")");
const safeArea = { left: 12, top: 116, right: 378, bottom: 620 };
const rail = { left: 329, top: 356, right: 390, bottom: 658 };

test("Feed excludes the platform entry even when absent from avoidAreas", () => {
  const b = bounds(390, 761, { safeArea, avoidAreas: [rail] }, true);
  assert.equal(b.left, 12);
  assert.equal(b.right, 329);
  assert.ok(b.bottom <= 571);
  assert.equal(b.top, 116);
});

test("Floating entry and interaction strip are both excluded after host resize", () => {
  for (const [width, height] of [[320, 568], [390, 761], [430, 932], [768, 1024]]) {
    const entry = {left: width*.23, right: width*.72, top: height*.66, bottom: height*.79};
    const side = {left: width*.85, right: width, top: height*.39, bottom: height};
    for (const avoidAreas of [[side, entry], [entry, side]]) {
      const b = bounds(width, height, {safeArea: {left:0,top:64,right:width,bottom:height}, avoidAreas}, true);
      assert.ok(b.bottom <= entry.top && b.right <= side.left);
      assert.ok(b.right > b.left && b.bottom > b.top);
    }
  }
});

test("No host geometry uses a conservative margin, detail can use the full reported area", () => {
  const fallback = bounds(720, 1560, null, true);
  assert.equal(fallback.bottom, 1170);
  assert.equal(fallback.right, 576);
  const detail = bounds(390, 844, {safeArea}, false);
  assert.equal(detail.bottom, 620);
  assert.equal(detail.right, 378);
});
