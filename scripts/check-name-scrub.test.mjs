import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findNameTraces, stripExceptions } from "./check-name-scrub.mjs";

const word = (codes) => codes.map((c) => String.fromCharCode(c)).join("");
const ASSISTANT = word([107,101,118,111]);

test("clean tree passes; a trace in content or filename fails", () => {
  const root = mkdtempSync(join(tmpdir(), "anf-scrub-"));
  writeFileSync(join(root, "ok.md"), "AnF only. The owner decides.\n");
  assert.deepEqual(findNameTraces(root), []);
  writeFileSync(join(root, "bad.md"), `hello ${ASSISTANT}\n`);
  assert.deepEqual(findNameTraces(root), ["bad.md"]);
  mkdirSync(join(root, "sub"));
  writeFileSync(join(root, "sub", `${ASSISTANT}-thing.ts`), "export {};\n");
  assert.ok(findNameTraces(root).includes(`sub/${ASSISTANT}-thing.ts (filename)`));
});

test("named functional exceptions are stripped, nothing else", () => {
  assert.equal(stripExceptions(`https://github.com/${word([109,119,97,108,105,107,111])}${word([107,101,108,118,111])}/AnF`), "https://github.com//AnF");
  assert.equal(stripExceptions(`'anf-${ASSISTANT}-todo-list'`), "''");
  assert.ok(stripExceptions(`say ${ASSISTANT}`).includes(ASSISTANT));
  // Hostile-review narrowing: a bare quoted trace in prose is NOT an
  // exception; only the on-device data-path join form is.
  assert.ok(stripExceptions(`or "${ASSISTANT}"`).includes(ASSISTANT));
  assert.equal(stripExceptions(`join("${ASSISTANT}")`), "");
  assert.equal(stripExceptions(`join("${ASSISTANT}-log.jsonl")`), "");
  // The sync namespace is excepted only as a quoted key, not as a path
  // or prose mention.
  assert.equal(stripExceptions(`'${ASSISTANT}room-relay'`), "");
  assert.ok(stripExceptions(`${ASSISTANT}room/stagefolders.py`).includes(ASSISTANT));
});
