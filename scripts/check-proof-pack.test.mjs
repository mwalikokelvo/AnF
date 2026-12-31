import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkProofPack } from "./check-proof-pack.mjs";

function fixture(manifest, artifactBody = "real output\n") {
  const root = mkdtempSync(join(tmpdir(), "proof-pack-"));
  mkdirSync(join(root, "proof-pack"), { recursive: true });
  if (manifest !== null) writeFileSync(join(root, "proof-pack/manifest.json"), JSON.stringify(manifest));
  if (artifactBody !== null) writeFileSync(join(root, "proof-pack/journey.txt"), artifactBody);
  return root;
}
const UI = "windows/src/workspace/main.ts";

test("no surface change: pack not required", () => {
  const r = checkProofPack({ root: fixture(null), changed: ["scripts/x.mjs", "docs/a.md"] });
  assert.equal(r.ok, true);
});

test("seeded bad pack: surface change, checkbox only (no manifest) fails naming replacement", () => {
  const r = checkProofPack({ root: fixture(null), changed: [UI] });
  assert.equal(r.ok, false);
  assert.match(r.message, /checkbox is not proof/);
  assert.match(r.message, /proof-pack\/manifest\.json/);
});

test("good pack: fresh manifest + fresh non-empty artifact passes", () => {
  const root = fixture({ journey: "open app and chat", artifacts: [{ path: "proof-pack/journey.txt", kind: "test-output" }] });
  const r = checkProofPack({ root, changed: [UI, "proof-pack/manifest.json", "proof-pack/journey.txt"] });
  assert.equal(r.ok, true, r.message);
});

test("stale artifact (not in this change) fails", () => {
  const root = fixture({ journey: "open app and chat", artifacts: [{ path: "proof-pack/journey.txt", kind: "test-output" }] });
  const r = checkProofPack({ root, changed: [UI, "proof-pack/manifest.json"] });
  assert.equal(r.ok, false);
  assert.match(r.message, /stale/);
});

test("empty artifact fails", () => {
  const root = fixture({ journey: "open app and chat", artifacts: [{ path: "proof-pack/journey.txt", kind: "screenshot" }] }, "");
  const r = checkProofPack({ root, changed: [UI, "proof-pack/manifest.json", "proof-pack/journey.txt"] });
  assert.equal(r.ok, false);
  assert.match(r.message, /empty/);
});

test("fake screenshot (text file) fails", () => {
  const root = fixture({ journey: "open app and chat", artifacts: [{ path: "proof-pack/journey.txt", kind: "screenshot" }] });
  const r = checkProofPack({ root, changed: [UI, "proof-pack/manifest.json", "proof-pack/journey.txt"] });
  assert.equal(r.ok, false);
  assert.match(r.message, /not a PNG/);
});

test("explicit waiver passes; short waiver fails", () => {
  const good = fixture({ journey: "rename internal label", waiver: "no user surface renders this label; unit test output is in the PR body" });
  assert.equal(checkProofPack({ root: good, changed: [UI, "proof-pack/manifest.json"] }).ok, true);
  const bad = fixture({ journey: "rename internal label", waiver: "n/a" });
  assert.equal(checkProofPack({ root: bad, changed: [UI, "proof-pack/manifest.json"] }).ok, false);
});
