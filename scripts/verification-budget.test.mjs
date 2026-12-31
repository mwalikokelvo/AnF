import assert from "node:assert/strict";
import test from "node:test";
import { checkBudget } from "./verification-budget.mjs";

test("within budget passes with phase report", () => {
  const r = checkBudget([
    { name: "build", kind: "build", tokens: 6000, seconds: 60 },
    { name: "lint", kind: "verify", tokens: 500, seconds: 5, newInfo: true },
  ]);
  assert.equal(r.ok, true);
  assert.match(r.message, /verify=500/);
});

test("over budget + no new information stops", () => {
  const r = checkBudget([
    { name: "build", kind: "build", tokens: 1000 },
    { name: "screenshot again", kind: "verify", tokens: 9000, newInfo: false },
  ]);
  assert.equal(r.ok, false);
  assert.match(r.message, /STOP/);
  assert.match(r.message, /cheap deterministic lint first/);
});

test("over budget with new information warns, does not stop", () => {
  const r = checkBudget([
    { name: "build", kind: "build", tokens: 1000 },
    { name: "core journey", kind: "verify", tokens: 9000, newInfo: true },
  ]);
  assert.equal(r.ok, true);
  assert.match(r.message, /WARN/);
});
