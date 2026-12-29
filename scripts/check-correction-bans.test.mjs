import assert from "node:assert/strict";
import { test } from "node:test";
import { scanText } from "./check-correction-bans.mjs";

const F = "windows/src/workspace/seed.ts";

// Converted correction (Dec 28, 2026): "just click and download
// starts. Not being rerouted to huggingface or another site."
// Old behaviour must fail; the in-app replacement must pass.
test("C2C-001 converted correction: external download reroute fails, in-app download passes", () => {
  const oldWay = scanText(F, `window.open("https://huggingface.co/org/model/resolve/main/model.gguf")`);
  assert.equal(oldWay.violations.length, 1);
  assert.equal(oldWay.violations[0].rule, "C2C-001");
  assert.match(oldWay.violations[0].replacement, /in-app/i);
  const newWay = scanText(F, `await downloadInApp({ url: cdnUrl, sha256, onProgress }); // stays in app`);
  assert.deepEqual(newWay.violations, []);
  // A bare CDN URL used by the in-app downloader is not a reroute.
  const cdn = scanText(F, `const cdnUrl = "https://huggingface.co/org/model/resolve/main/model.gguf";`);
  assert.deepEqual(cdn.violations, []);
});

test("C2C-002 paste-to-browser chat fails, in-app answer passes", () => {
  const bad = scanText(F, `openExternal("https://chatgpt.com/?q=" + prompt)`);
  assert.equal(bad.violations.length, 1);
  assert.equal(bad.violations[0].rule, "C2C-002");
  const good = scanText(F, `const reply = await localModel.answer(prompt);`);
  assert.deepEqual(good.violations, []);
});

test("C2C-003 explaining-away comment fails, constraint comment passes", () => {
  const bad = scanText(F, `// workaround for now, we just retry blindly`);
  assert.equal(bad.violations.length, 1);
  assert.equal(bad.violations[0].rule, "C2C-003");
  const good = scanText(F,
    `// Constraint: provider drops tool calls (issue #123); remove this retry when the provider fix ships.`);
  assert.deepEqual(good.violations, []);
});

test("C2C-004 canned assistant answer fails, honest unavailable passes", () => {
  const bad = scanText(F, `return "I can only tell you the time.";`);
  assert.equal(bad.violations.length, 1);
  assert.equal(bad.violations[0].rule, "C2C-004");
  const good = scanText(F, `return unavailable("No local model installed yet", setupAction);`);
  assert.deepEqual(good.violations, []);
});

test("escape hatch needs rule id + real reason, and is still reported", () => {
  const ok = scanText(F,
    `// c2c-allow C2C-001: licence page must open on the publisher site, reviewed in PR\nwindow.open("https://huggingface.co/org/model")`);
  assert.deepEqual(ok.violations, []);
  assert.equal(ok.allowed.length, 1);
  const noReason = scanText(F,
    `// c2c-allow C2C-001: ok\nwindow.open("https://huggingface.co/org/model")`);
  assert.equal(noReason.violations.length, 1);
  const wrongRule = scanText(F,
    `// c2c-allow C2C-002: some long enough reason here\nwindow.open("https://huggingface.co/org/model")`);
  assert.equal(wrongRule.violations.length, 1);
});

// Regression (independent review, head 02c58ff): the scanner tested one
// physical line, so formatting the same call across lines bypassed
// C2C-001/002 with no escape hatch or review. Statement-shaped now.
test("C2C-001/002 multiline reroute fails however the call is formatted", () => {
  const hf = scanText(F,
    `window.open(\n  "https://huggingface.co/org/model"\n);`);
  assert.equal(hf.violations.length, 1);
  assert.equal(hf.violations[0].rule, "C2C-001");
  assert.equal(hf.violations[0].line, 1);
  const chat = scanText(F,
    `openExternal(\n  "https://chatgpt.com/?q=" + prompt\n);`);
  assert.equal(chat.violations.length, 1);
  assert.equal(chat.violations[0].rule, "C2C-002");
  // Opener itself split across lines.
  const splitOpener = scanText(F, `window\n  .open("https://claude.ai/new");`);
  assert.equal(splitOpener.violations.length, 1);
  assert.equal(splitOpener.violations[0].rule, "C2C-002");
  // URL split by string concatenation across lines.
  const splitUrl = scanText(F,
    `window.open("https://huggingface" +\n  ".co/org/model");`);
  assert.equal(splitUrl.violations.length, 1);
  assert.equal(splitUrl.violations[0].rule, "C2C-001");
  // Tag with attributes across lines, either order: one hit, not two.
  const tag = scanText(F,
    `<a\n  target="_blank"\n  href="https://huggingface.co/org/model"\n>Download</a>`);
  assert.equal(tag.violations.length, 1);
  assert.equal(tag.violations[0].rule, "C2C-001");
});

test("C2C-001/002 multiline clean code passes (chunk stops at statement end)", () => {
  // In-app download with the CDN URL across lines is not a reroute.
  const inApp = scanText(F,
    `await downloadInApp({\n  url: "https://huggingface.co/org/model/resolve/main/model.gguf",\n  sha256,\n  onProgress,\n});`);
  assert.deepEqual(inApp.violations, []);
  // A local page opened across lines, with a bare CDN URL in the next
  // statement, must not be swallowed into the call chunk.
  const neighbour = scanText(F,
    `window.open(\n  "/help"\n);\nconst cdnUrl = "https://huggingface.co/org/model";`);
  assert.deepEqual(neighbour.violations, []);
  const neighbourChat = scanText(F,
    `const reply = await localModel.answer(\n  prompt\n);\nconst docs = "https://claude.ai/docs";`);
  assert.deepEqual(neighbourChat.violations, []);
});

test("escape hatch above a multiline call is honoured and still reported", () => {
  const ok = scanText(F,
    `// c2c-allow C2C-001: licence page must open on the publisher site, reviewed in PR\nwindow.open(\n  "https://huggingface.co/org/model"\n);`);
  assert.deepEqual(ok.violations, []);
  assert.equal(ok.allowed.length, 1);
  assert.equal(ok.allowed[0].rule, "C2C-001");
});
