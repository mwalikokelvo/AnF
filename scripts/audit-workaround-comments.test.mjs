import assert from "node:assert/strict";
import test from "node:test";
import { scanText } from "./audit-workaround-comments.mjs";

test("seeded workaround comment is flagged, naming the real fix", () => {
  const r = scanText("windows/src/x.ts", "// workaround: setTimeout until the panel exists\nsetTimeout(show, 500); // hack delay\n");
  assert.ok(r.findings.length >= 1);
  assert.match(r.findings[0].fix, /root cause|constraint/);
});

test("licence and safety/why comments pass", () => {
  const r = scanText("windows/src/x.ts", "// SPDX-License-Identifier: MIT\n// safety: TODO-free zone, token never logged\n// why: order matters for the vault\n");
  assert.equal(r.findings.length, 0);
});

test("workaround-allow with reason is reported as allowed, not a finding", () => {
  const r = scanText("windows/src/x.ts", "// TODO remove after upstream fix workaround-allow: tracked in issue 12, removal condition named\n");
  assert.equal(r.findings.length, 0);
  assert.equal(r.allowed.length, 1);
});

test("plain code without workaround comments is clean", () => {
  const r = scanText("windows/src/x.ts", "export const answer = 42;\n");
  assert.equal(r.findings.length, 0);
});
