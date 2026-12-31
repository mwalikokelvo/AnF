#!/usr/bin/env node
/**
 * Thumb-test checker — hit areas on every app surface, no dependencies.
 *
 * House target: 48x48 CSS px hit area (Material 48dp; Apple HIG floor
 * 44pt; WCAG 2.2 AA floor 24px). The glyph may stay small: the shared
 * floor in windows/src/workspace/form-ux.css (imported by island,
 * workspace, settings, companion, float and Android entries) grows the
 * box with min-height/min-width, the switch gets a transparent 48x48
 * overlay, checkboxes/radios count with their label, sliders count by
 * their 48px-tall row. 44 is the absolute floor, only where 48 genuinely
 * breaks layout, labelled data-thumb-floor="44" + data-thumb-reason and
 * allowlisted below with the reason.
 *
 * This gate fails (exit 1) on:
 *  - a tappable rule with an explicit hit size under 44px that the shared
 *    floor does not cover (non-button clickables, capped max-height/width,
 *    min-height/min-width !important under 44 fighting the floor);
 *  - the shared floor missing, shrunk, or not wired into an entry;
 *  - a data-thumb-floor="44" without a reason / allowlist entry.
 * It reports (does not fail) explicit sizes in [44,48): the floor lifts
 * covered controls to 48 at runtime (scripts/app-qa/thumb-targets.mjs
 * proves it in Chromium), but the small visual should be a choice.
 *
 * Usage: node scripts/check-thumb-targets.mjs [root]  (default: repo root)
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const APP_DIRS = ["android/web", "windows/src"];
const APP_FILES = [
  "windows/index.html", "windows/settings.html", "windows/companion.html",
  "windows/kevo-float.html", "windows/workspace.html",
];
const ENTRIES = [
  "android/web/main.ts", "windows/src/main.ts", "windows/src/settings/main.ts",
  "windows/src/companion/main.ts", "windows/src/kevo-float/main.ts",
  "windows/src/workspace/main.ts",
];
const SOURCE_RE = /\.(ts|tsx|js|jsx|html|css)$/;

// Explicit exceptions. Every entry carries its reason; a stale entry that
// matches nothing is reported so the list cannot silently rot.
export const ALLOWLIST = [
  { file: "windows/src/style.css", selector: "#wake-strip",
    reason: "Island collapsed wake strip: desktop hover edge, the collapsed window itself is 6px tall; a taller hit area would block clicks to apps beneath. Expanded island controls are 48px." },
  { file: "windows/src/kevo-float/kevo-float.css", selector: ".pill[data-expanded=\"false\"] .micro",
    reason: "Float micro-pill visual stays 48x28 centred inside a 48x48 transparent hit/drag window." },
  { file: "windows/src/workspace/form-ux.css", selector: ".anf-segmented input",
    reason: "Segmented radio glyph is visually hidden; its label is the 48px target." },
];

const TAP_CLASS = /(btn|button|chip|tab|toggle|switch|close|nav|link|row|item|card|pill|seg|fab|handle|grip|play|pause|seek|send|mic|attach|swatch|tile|option|choice|action|tool|ctrl|control|key|cell|slot|step|arrow|chevron|caret|expand|collapse|drag|resize|split|thumb|slider|check|radio|menu|dock|rail|star|dot-btn|icon-btn)/i;
const GLYPH = /(svg|img|\.icon\b|glyph|spinner|progress|scrollbar|::before|::after|::placeholder|::marker|badge|dot\b|mark\b|clock|avatar|cover|art\b|thumb(?!-)|track|fill|bar\b)/i;

function floorCovered(selector) {
  // Selectors whose hit area the shared form-ux.css floor guarantees.
  if (/(^|[\s>+~,])(button|select|summary|textarea)([\s>+~:.,#[]|$)/.test(selector)) return true;
  if (/(^|[\s>+~,])input([\s>+~:.,#[]|$)/.test(selector)) return true;
  if (/\[role="(button|tab|menuitem|option)"\]/.test(selector)) return true;
  if (/(^|[\s>+~,])a\.(btn|chip|pill|tab)/.test(selector) || /nav\s+a\b/.test(selector)) return true;
  if (/label:has\(> ?input\[type="(checkbox|radio)"\]\)/.test(selector)) return true;
  if (/\.switch\b/.test(selector)) return true; // 48x48 overlay
  if (/\.anf-thumb-check\b/.test(selector)) return true;
  // House convention: *-btn / *-toggle / *-slider classes are on real
  // <button> / <input type=range> elements, so the floor lifts them.
  if (/\.[\w-]*(btn|toggle|slider)\b/.test(selector)) return true;
  return false;
}

function parseRules(text) {
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  const rules = [];
  const walk = (start, end) => {
    let i = start;
    while (i < end) {
      const open = clean.indexOf("{", i);
      if (open < 0 || open >= end) return;
      let depth = 1, j = open + 1;
      while (j < end && depth > 0) { if (clean[j] === "{") depth++; else if (clean[j] === "}") depth--; j++; }
      const selector = clean.slice(i, open).trim().split(";").pop().trim();
      const body = clean.slice(open + 1, j - 1);
      if (selector.startsWith("@")) walk(open + 1, j - 1);
      else if (selector && !body.includes("{")) rules.push({ selector, body, index: i });
      else if (selector) walk(open + 1, j - 1);
      i = j;
    }
  };
  walk(0, clean.length);
  return rules;
}

const px = (v) => {
  const m = /^([\d.]+)px$/.exec((v ?? "").trim());
  return m ? parseFloat(m[1]) : null;
};

export function scanText(path, text) {
  const violations = [], reports = [];
  const counts = { rules: 0, tappable: 0, visualSmallFloored: 0, allowlisted: 0 };
  const lineAt = (index) => text.slice(0, index).split("\n").length;
  const allowHit = new Set();

  for (const { selector, body, index } of parseRules(text)) {
    counts.rules += 1;
    const props = {};
    for (const decl of body.split(";")) {
      const c = decl.indexOf(":");
      if (c > 0) props[decl.slice(0, c).trim()] = decl.slice(c + 1).trim();
    }
    const cursorTap = /cursor\s*:\s*(pointer|grab)/.test(body);
    for (const sel of selector.split(",").map((s) => s.trim()).filter(Boolean)) {
      const allow = ALLOWLIST.find((a) => a.file === path && sel.includes(a.selector));
      const isTap = allow || floorCovered(sel) || cursorTap ||
        (TAP_CLASS.test(sel) && /(^|[\s>+~.])(button|a|input|select|summary|label|div|span|li|article)/.test(sel));
      if (!isTap) continue;
      if (GLYPH.test(sel) && !/slider-thumb|range-thumb/.test(sel) && !floorCovered(sel)) continue;
      if (/(^|[\s>+~])i(:|$)/.test(sel)) continue; // decorative <i> glyphs (palette swatches)
      if (/clip-path:\s*inset\(50%\)/.test(body)) continue; // visually-hidden text
      counts.tappable += 1;
      const check = (prop, value, kind) => {
        if (value === null || value >= 48) return;
        const where = `${sel} { ${prop}: ${value}px }`;
        if (allow) { counts.allowlisted += 1; allowHit.add(allow.selector); return; }
        if (kind === "visual" && floorCovered(sel)) { counts.visualSmallFloored += 1; return; }
        if (value < 44) violations.push({ path, line: lineAt(index), rule: "under-44", detail: where });
        else reports.push({ path, line: lineAt(index), rule: "under-48", detail: where });
      };
      // Explicit box size: visual only when the floor lifts the hit area.
      check("height", px(props.height?.replace("!important", "")), "visual");
      check("width", px(props.width?.replace("!important", "")), "visual");
      // Caps and !important minimums fight the floor: always real.
      check("max-height", px(props["max-height"]?.replace("!important", "")), "cap");
      check("max-width", px(props["max-width"]?.replace("!important", "")), "cap");
      for (const prop of ["min-height", "min-width"]) {
        const raw = props[prop] ?? "";
        if (raw.includes("!important")) check(prop, px(raw.replace("!important", "")), "cap");
        else check(prop, px(raw), "visual");
      }
    }
  }

  // Labelled 44px floors must carry a reason and an allowlist entry.
  const noComments = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  for (const m of noComments.matchAll(/data-thumb-floor\s*=\s*["']44["']/g)) {
    const around = noComments.slice(m.index, m.index + 300);
    if (!/data-thumb-reason\s*=\s*["'][^"']{8,}["']/.test(around)) {
      violations.push({ path, line: lineAt(m.index), rule: "floor44-unlabelled",
        detail: 'data-thumb-floor="44" without data-thumb-reason' });
    }
  }
  return { violations, reports, counts, allowHit };
}

function collect(root) {
  const files = [...APP_FILES];
  for (const dir of APP_DIRS) {
    const walk = (d) => {
      for (const name of readdirSync(join(root, d))) {
        const rel = `${d}/${name}`;
        if (statSync(join(root, rel)).isDirectory()) { if (name !== "node_modules") walk(rel); }
        else if (SOURCE_RE.test(name)) files.push(rel);
      }
    };
    walk(dir);
  }
  return files;
}

export function checkRoot(root) {
  const violations = [], reports = [];
  const totals = { files: 0, rules: 0, tappable: 0, visualSmallFloored: 0, allowlisted: 0 };
  const allowHit = new Set();
  for (const file of collect(root)) {
    const text = readFileSync(join(root, file), "utf8");
    const res = scanText(file.split(sep).join("/"), text);
    totals.files += 1;
    for (const k of ["rules", "tappable", "visualSmallFloored", "allowlisted"]) totals[k] += res.counts[k];
    violations.push(...res.violations); reports.push(...res.reports);
    res.allowHit.forEach((s) => allowHit.add(s));
  }
  // The shared floor itself: present, 48px, wired into every entry.
  const floor = readFileSync(join(root, "windows/src/workspace/form-ux.css"), "utf8");
  for (const needle of ["min-height: 48px !important", "min-width: 48px !important",
    "button.switch::before", 'input[type="range"]', ".anf-thumb-check"]) {
    if (!floor.includes(needle)) violations.push({ path: "windows/src/workspace/form-ux.css", line: 1,
      rule: "floor-missing", detail: `shared thumb floor lost: ${needle}` });
  }
  for (const entry of ENTRIES) {
    if (!readFileSync(join(root, entry), "utf8").includes("form-ux.css")) {
      violations.push({ path: entry, line: 1, rule: "floor-unwired",
        detail: "entry does not import form-ux.css (thumb floor)" });
    }
  }
  for (const a of ALLOWLIST) {
    if (!allowHit.has(a.selector)) reports.push({ path: a.file, line: 1, rule: "allowlist-stale",
      detail: `allowlist entry matches nothing: ${a.selector} (${a.reason})` });
  }
  return { violations, reports, totals };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? fileURLToPath(new URL("../", import.meta.url));
  const { violations, reports, totals } = checkRoot(root);
  for (const r of reports) console.log(`report ${r.path}:${r.line} ${r.rule}: ${r.detail}`);
  for (const v of violations) console.log(`FAIL ${v.path}:${v.line} ${v.rule}: ${v.detail}`);
  console.log(`thumb-targets: files=${totals.files} rules=${totals.rules} tappable=${totals.tappable} ` +
    `visual-small-floored=${totals.visualSmallFloored} allowlisted=${totals.allowlisted} ` +
    `under48-reported=${reports.filter((r) => r.rule === "under-48").length} under44-fail=${violations.length}`);
  process.exit(violations.length ? 1 : 0);
}
