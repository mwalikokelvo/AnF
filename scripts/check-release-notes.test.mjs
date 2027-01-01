import assert from "node:assert/strict";
import test from "node:test";
import { validateReleaseNotes } from "./check-release-notes.mjs";
import { changelogFor, highlights, releaseBody } from "./make-release-notes.mjs";

const good = `## Download

**Windows:** \`AnF-Windows-1.0.0-setup.exe\`. Unsigned, so Windows may warn.

## What's new

- Faster replies.

## Limits

Device UNVERIFIED: not yet proven in hand.
Offline model downloads once in Chat.

Full changelog: [AnF-1.0.0-full-changelog.md](https://example.invalid/AnF-1.0.0-full-changelog.md)
`;

test("short Download-first body passes", () => {
  assert.deepEqual(validateReleaseNotes(good), []);
});

test("the 40k wall fails on length, bullets and download-first", () => {
  const wall = Array.from({ length: 80 }, (_, i) => `- Change ${i}: ${"detail ".repeat(80)}`).join("\n");
  const errors = validateReleaseNotes(wall);
  assert.ok(errors.some((e) => e.includes("over the 2500 limit")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("bullets")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("Download")), errors.join("\n"));
});

test("verifier jargon fails with a plain replacement named", () => {
  const errors = validateReleaseNotes(good.replace("Faster replies.", "llama-server mmap cache_n in CI (PR #123)."));
  assert.ok(errors.some((e) => e.includes("jargon") && e.includes("Replacement")), errors.join("\n"));
});

test("limits over two lines and a missing changelog link fail", () => {
  const bad = good.replace("Offline model downloads once in Chat.", "One.\nTwo.\nThree.")
    .replace(/Full changelog:.*\n/, "");
  const errors = validateReleaseNotes(bad);
  assert.ok(errors.some((e) => e.includes("Limits section")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("full-changelog")), errors.join("\n"));
});

test("test-build mode relaxes limits/link only, not length or jargon", () => {
  const tb = "## Download\n\n**Windows test build:** fetched automatically.\n";
  assert.deepEqual(validateReleaseNotes(tb, { testBuild: true }), []);
  assert.ok(validateReleaseNotes(`${tb}\nworkflow`, { testBuild: true }).length > 0);
});

test("generator makes a compliant body and keeps the full text for the asset", () => {
  const changelog = [
    "## Unreleased",
    "- Faster offline replies: internal detail that stays in the asset.",
    "- Music queue by voice: more internal detail.",
    "- llama-server tuning: jargon lead-in is skipped.",
    "",
    "## 1.0.0 — First",
    "- Older change: detail.",
  ].join("\n");
  const full = changelogFor(changelog, "1.0.0", "1.0.0-preview");
  assert.ok(full.includes("internal detail that stays in the asset"));
  const body = releaseBody({ version: "1.0.0", tag: "v1.0.0-preview", repo: "o/r", changelog: full });
  assert.deepEqual(validateReleaseNotes(body), []);
  assert.ok(body.startsWith("## Download"));
  assert.ok(!body.includes("internal detail"));
  assert.deepEqual(highlights(full), ["Faster offline replies.", "Music queue by voice.", "Older change."]);
});

test("preview without an Unreleased section fails instead of going stale", () => {
  assert.throws(() => changelogFor("## 1.0.0 — First\n- x: y", "1.0.0", "1.0.0-preview"), /Unreleased/);
});
