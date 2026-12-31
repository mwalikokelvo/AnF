import assert from "node:assert/strict";
import test from "node:test";
import { extractComment, scanText } from "./audit-workaround-comments.mjs";

test("seeded workaround comment is flagged, naming the real fix", () => {
  const r = scanText("windows/src/x.ts", "// workaround: setTimeout until the panel exists\nsetTimeout(show, 500); // hack delay\n");
  assert.ok(r.findings.length >= 1);
  assert.match(r.findings[0].fix, /root cause|constraint/);
  // Every marker form extracts the same comment text, earliest wins,
  // and a mid-line "*" is multiplication, not a comment.
  assert.equal(extractComment("x(); // TODO: a"), "TODO: a");
  assert.equal(extractComment("# TODO: b"), "TODO: b");
  assert.equal(extractComment("/* TODO: c */"), "TODO: c */");
  assert.equal(extractComment("<!-- TODO: d -->"), "TODO: d -->");
  assert.equal(extractComment("   * TODO: e"), "TODO: e");
  assert.equal(extractComment("const n = a * b;"), "");
  assert.equal(extractComment("x(); // first # second"), "first # second");
  assert.equal(scanText("android/web/x.html", "<!-- workaround: seeded -->\n").findings.length, 1);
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
