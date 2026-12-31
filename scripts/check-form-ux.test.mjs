import { test } from "node:test";
import assert from "node:assert/strict";
import { scanText } from "./check-form-ux.mjs";

const rules = (path, text) => scanText(path, text).violations.map((v) => v.rule);

test("placeholder-only dynamic field is a violation", () => {
  assert.deepEqual(
    rules("windows/src/x.ts", "const a = h('input', { placeholder: 'Email' });"),
    ["placeholder-only"],
  );
});

test("placeholder with aria-label passes (enhancer makes it persistent)", () => {
  assert.deepEqual(
    rules("windows/src/x.ts",
      "const a = h('input', { placeholder: 'Email', 'aria-label': 'Email' });"),
    [],
  );
});

test("placeholder-only static markup is a violation", () => {
  assert.deepEqual(
    rules("windows/src/x.ts", '<input type="text" placeholder="Name">'),
    ["placeholder-only"],
  );
});

test("calendar picker for date of birth is banned", () => {
  assert.deepEqual(
    rules("windows/src/x.ts",
      "const a = h('input', { type: 'date', 'aria-label': 'Date of birth' });"),
    ["dob-calendar-picker"],
  );
  assert.deepEqual(
    rules("windows/src/x.ts", '<input type="date" aria-label="Birth date">'),
    ["dob-calendar-picker"],
  );
});

test("ordinary date field (deadline) is allowed", () => {
  assert.deepEqual(
    rules("windows/src/x.ts",
      "const a = h('input', { type: 'date', 'aria-label': 'Semester start' });"),
    [],
  );
});

test("ungrouped radio cannot become a segmented toggle", () => {
  assert.deepEqual(
    rules("windows/src/x.ts", "const a = h('input', { type: 'radio' });"),
    ["radio-ungrouped"],
  );
  assert.deepEqual(
    rules("windows/src/x.ts", "const a = h('input', { type: 'radio', name: 'mode' });"),
    [],
  );
});

test("bare alert() is banned, method alert is not", () => {
  assert.deepEqual(rules("windows/src/x.ts", "alert('bad email');"), ["alert-error"]);
  assert.deepEqual(rules("windows/src/x.ts", "island.alert('settings');"), []);
  assert.deepEqual(rules("windows/src/x.ts", "alert(view: IslandViewName) { }"), []);
});

test("android input font below 16px is a violation", () => {
  assert.deepEqual(
    rules("android/web/style.css", ".card textarea { font-size: 13px; }"),
    ["input-font-too-small"],
  );
  assert.deepEqual(
    rules("android/web/style.css", ".card textarea { font-size: 16px; }"),
    [],
  );
});

test("counts inputs, placeholders, radios, date inputs", () => {
  const { counts } = scanText("windows/src/x.ts", [
    "h('input', { placeholder: 'A', 'aria-label': 'A' });",
    "h('select', { 'aria-label': 'B' });",
    "h('input', { type: 'radio', name: 'm' });",
    "h('input', { type: 'date', 'aria-label': 'Start' });",
  ].join("\n"));
  assert.deepEqual(counts, { inputs: 4, placeholders: 1, radios: 1, dateInputs: 1 });
});
