#!/usr/bin/env node
/**
 * Mobile form UX checker — scans app source, no dependencies.
 *
 * Rules enforced:
 *  1. No placeholder-only fields: an input/textarea with a placeholder must
 *     also carry an aria-label (the shared enhancer turns it into a
 *     persistent visible label; placeholder text alone disappears on typing).
 *  2. No calendar picker for date of birth: type="date" on a birth/dob
 *     field is banned — use the number-pad mask + age echo in form-ux.ts.
 *  3. No tiny radio groups: 2-4 radios must be a segmented toggle
 *     (anf-segmented), which the enhancer applies; raw radio markup in
 *     source must carry the class or a name the enhancer can group.
 *  4. Input text >= 16px where it can trigger iPhone focus zoom: CSS rules
 *     targeting inputs under android/ must be >=16px, and the shared
 *     form-ux.css mobile/coarse-pointer override must exist and be wired
 *     into every entry point.
 *  5. Errors are inline plain text under the box, never alert()/toast only:
 *     bare alert( is banned; showFieldError must exist in form-ux.ts.
 *  6. Save pinned to the thumb on mobile: .anf-save-pinned sticky-bottom
 *     rule must exist in form-ux.css.
 *
 * Usage: node scripts/check-form-ux.mjs [root]   (default: repo root)
 * Exit 1 with one line per violation; prints counts either way.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const APP_DIRS = ["android/web", "windows/src", "shared"];
const APP_FILES = [
  "windows/index.html", "windows/settings.html", "windows/companion.html",
  "windows/kevo-float.html", "windows/workspace.html",
];
const ENTRIES = [
  "android/web/main.ts",
  "windows/src/main.ts",
  "windows/src/settings/main.ts",
  "windows/src/companion/main.ts",
  "windows/src/kevo-float/main.ts",
  "windows/src/workspace/main.ts",
];
const SOURCE_RE = /\.(ts|tsx|js|jsx|html|css)$/;

export function scanText(path, text) {
  const violations = [];
  const counts = { inputs: 0, placeholders: 0, radios: 0, dateInputs: 0 };
  const lineAt = (index) => text.slice(0, index).split("\n").length;
  const add = (rule, index, detail) =>
    violations.push({ path, line: lineAt(index), rule, detail });

  // Dynamic fields: h('input', {...}) / el("textarea", {...})
  const callRe = /\b(?:h|el)\(\s*['"](input|textarea|select)['"]\s*,\s*\{/g;
  for (const match of text.matchAll(callRe)) {
    counts.inputs += 1;
    let snippet = text.slice(match.index, match.index + 600);
    const end = snippet.indexOf("})");
    if (end > 0) snippet = snippet.slice(0, end + 2);
    const type = /type\s*:\s*['"](\w[\w-]*)['"]/.exec(snippet)?.[1] ?? "";
    if (type === "radio") counts.radios += 1;
    if (type === "date") counts.dateInputs += 1;
    if (/placeholder\s*:/.test(snippet)) {
      counts.placeholders += 1;
      if (!/aria-label|aria-labelledby/.test(snippet)) {
        add("placeholder-only", match.index,
          "placeholder without aria-label (persistent label source)");
      }
    }
    if (type === "date" && /birth|\bdob\b|born/i.test(snippet)) {
      add("dob-calendar-picker", match.index,
        'type="date" for date of birth; use number-pad mask + age echo');
    }
    if (type === "radio" && !/name\s*:|anf-segmented/.test(snippet)) {
      add("radio-ungrouped", match.index,
        "radio without a group name cannot become a segmented toggle");
    }
  }

  // Static markup fields: <input ...>
  for (const match of text.matchAll(/<(input|textarea|select)\b[^>]*>/gi)) {
    counts.inputs += 1;
    const tag = match[0];
    const type = /type\s*=\s*["'](\w[\w-]*)["']/i.exec(tag)?.[1] ?? "";
    if (type === "radio") counts.radios += 1;
    if (type === "date") counts.dateInputs += 1;
    if (/placeholder\s*=/.test(tag)) {
      counts.placeholders += 1;
      if (!/aria-label|aria-labelledby/.test(tag)) {
        add("placeholder-only", match.index,
          "placeholder without aria-label (persistent label source)");
      }
    }
    if (type === "date" && /birth|\bdob\b|born/i.test(tag)) {
      add("dob-calendar-picker", match.index,
        'type="date" for date of birth; use number-pad mask + age echo');
    }
    if (type === "radio" && !/name\s*=|anf-segmented/.test(tag)) {
      add("radio-ungrouped", match.index,
        "radio without a group name cannot become a segmented toggle");
    }
  }

  // Bare alert() is an error pattern with no inline message. Method calls
  // like island.alert(...) are navigation, not the browser alert.
  for (const match of text.matchAll(/(?<![\w$.])alert\s*\(/g)) {
    // A method definition like `alert(view: IslandViewName) {` is not a call.
    if (/^alert\s*\([^)]*:\s*[\w<>, ]+\)\s*\{/.test(text.slice(match.index))) continue;
    add("alert-error", match.index,
      "alert() error; use inline plain error under the box (showFieldError)");
  }

  // CSS: input font-size below 16px in the mobile (android) tree.
  if (path.endsWith(".css") && path.startsWith(`android${sep}`)) {
    for (const match of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const [, selector, body] = match;
      if (!/\b(input|textarea|select)\b/.test(selector)) continue;
      const size = /font-size\s*:\s*([0-9.]+)px/.exec(body);
      if (size && Number(size[1]) < 16) {
        add("input-font-too-small", match.index,
          `${selector.trim().slice(-60)} font-size ${size[1]}px < 16px`);
      }
    }
  }

  return { violations, counts };
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (SOURCE_RE.test(name)) out.push(full);
  }
  return out;
}

export function checkRepo(root) {
  const files = [];
  for (const dir of APP_DIRS) {
    try { files.push(...walk(join(root, dir))); } catch { /* missing tree */ }
  }
  for (const file of APP_FILES) {
    try { statSync(join(root, file)); files.push(join(root, file)); } catch { /* absent */ }
  }

  const violations = [];
  const totals = { files: files.length, inputs: 0, placeholders: 0, radios: 0, dateInputs: 0 };
  const texts = new Map();
  for (const file of files) {
    const rel = relative(root, file);
    const text = readFileSync(file, "utf8");
    texts.set(rel.split(sep).join("/"), text);
    const result = scanText(rel, text);
    violations.push(...result.violations);
    for (const key of ["inputs", "placeholders", "radios", "dateInputs"]) {
      totals[key] += result.counts[key];
    }
  }

  // Shared guarantees must exist and be wired into every entry point.
  const css = texts.get("windows/src/workspace/form-ux.css") ?? "";
  const ts = texts.get("windows/src/workspace/form-ux.ts") ?? "";
  const shared = [
    [/font-size:\s*16px\s*!important/, css, "form-ux.css lacks the >=16px mobile input override"],
    [/\.anf-save-pinned\s*\{[^}]*position:\s*sticky[^}]*bottom:/s, css, "form-ux.css lacks Save pinned to thumb bottom on mobile"],
    [/\.anf-segmented/, css, "form-ux.css lacks segmented toggle styles"],
    [/\.anf-field-label/, css, "form-ux.css lacks persistent label styles"],
    [/\.anf-field-error/, css, "form-ux.css lacks inline error styles"],
    [/export function showFieldError/, ts, "form-ux.ts lacks showFieldError (inline errors)"],
    [/inputMode\s*=\s*"numeric"/, ts, "form-ux.ts lacks DOB number-pad mask"],
    [/anf-age-echo/, ts, "form-ux.ts lacks DOB age echo"],
    [/installFormUx/, ts, "form-ux.ts lacks installFormUx"],
  ];
  for (const [pattern, text, detail] of shared) {
    if (!pattern.test(text)) {
      violations.push({ path: "windows/src/workspace/form-ux.*", line: 0, rule: "shared-missing", detail });
    }
  }
  for (const entry of ENTRIES) {
    const text = texts.get(entry);
    if (text === undefined) {
      violations.push({ path: entry, line: 0, rule: "entry-missing", detail: "entry point not found" });
    } else if (!/form-ux/.test(text) || !/installFormUx\(\)/.test(text)) {
      violations.push({ path: entry, line: 0, rule: "entry-unwired", detail: "entry does not install form-ux" });
    }
  }

  return { violations, totals };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? ".";
  const { violations, totals } = checkRepo(root);
  console.log(
    `form-ux: ${totals.files} files, ${totals.inputs} inputs, ` +
    `${totals.placeholders} placeholders, ${totals.radios} radios, ` +
    `${totals.dateInputs} date inputs`,
  );
  for (const v of violations) {
    console.log(`${v.path}:${v.line} [${v.rule}] ${v.detail}`);
  }
  console.log(violations.length ? `form-ux: ${violations.length} violation(s)` : "form-ux: OK");
  process.exit(violations.length ? 1 : 0);
}
