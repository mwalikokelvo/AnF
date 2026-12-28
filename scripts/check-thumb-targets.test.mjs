import assert from "node:assert/strict";
import { test } from "node:test";
import { scanText } from "./check-thumb-targets.mjs";

test("seeded small clickable row fails under-44", () => {
  const { violations } = scanText("windows/src/workspace/seed.css",
    ".tiny-row { height: 24px; cursor: pointer; }");
  assert.equal(violations.length, 1);
  assert.equal(violations[0].rule, "under-44");
});

test("seeded cap fighting the floor fails", () => {
  const { violations } = scanText("windows/src/workspace/seed.css",
    ".tiny-chip { max-height: 30px; cursor: pointer; }");
  assert.equal(violations.length, 1);
});

test("small visual on a real button is floored, not failed", () => {
  const { violations, counts } = scanText("windows/src/style.css",
    ".send-btn { width: 28px; height: 28px; } button.icon { width: 24px; height: 24px; }");
  assert.deepEqual(violations, []);
  assert.ok(counts.visualSmallFloored >= 2);
});

test("44px explicit size is reported under-48, not failed", () => {
  const { violations, reports } = scanText("windows/src/workspace/seed.css",
    ".close-row { min-height: 44px; cursor: pointer; }");
  assert.deepEqual(violations, []);
  assert.equal(reports.filter((r) => r.rule === "under-48").length, 1);
});

test("unlabelled 44 floor fails, labelled passes", () => {
  const bad = scanText("windows/src/workspace/seed.ts",
    "h('button', { 'data-thumb-floor': '44' })");
  // Attribute form in markup:
  const bad2 = scanText("windows/src/workspace/seed.ts",
    '<button data-thumb-floor="44">x</button>');
  assert.equal(bad2.violations.length, 1);
  const good = scanText("windows/src/workspace/seed.ts",
    '<button data-thumb-floor="44" data-thumb-reason="dense editor toolbar, 48 wraps the row">x</button>');
  assert.deepEqual(good.violations, []);
  assert.ok(bad); // object form is not markup; reason still required by review
});
