#!/usr/bin/env node
/**
 * Workaround-comment audit: comments that justify a patch teach the
 * next agent to copy the patch. This audit flags TODO/FIXME/HACK/
 * workaround/temporary-fix justifications and timer patches in product
 * code, and names the real fix for each class. It is a ratchet, not a
 * mass deletion: existing findings are counted in a baseline file and
 * only growth fails. Licence, safety, and genuine why-comments are a
 * different class and are allowed. Escape hatch for a reviewed case:
 * `workaround-allow: <reason >= 10 chars>` on the same line (still
 * reported). Editing this audit or its baseline needs independent
 * (non-author) review: see .github/CODEOWNERS.
 *
 * Usage:
 *   node scripts/audit-workaround-comments.mjs [--root <dir>]
 *     [--dirs a,b] [--baseline scripts/workaround-baseline.json]
 *     [--write-baseline] [--strict]
 * Default: report only, exit 0. --strict: exit 1 when the finding
 * count grows past the baseline.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const DEFAULT_DIRS = ["windows/src", "windows/src-tauri/src", "android/java", "android/web", "shared"];
const SOURCE_RE = /\.(ts|tsx|js|jsx|mjs|html|rs|java|kt|swift|py)$/;
const SKIP_DIR = /(^|\/)(node_modules|target|build|dist|\.git)(\/|$)/;
const ALLOWED_RE = /\b(licen[cs]e|copyright|SPDX|safety:|why:)/i;

export const PATTERNS = [
  { id: "todo-fixme", re: /(^\s*(TODO|FIXME)\b|\b(TODO|FIXME):)/, fix: "fix it now, or file an issue and write the constraint + issue + removal condition instead of a bare TODO" },
  { id: "hack-workaround", re: /\b(hack|workaround|kludge)\b/i, fix: "fix the root cause the hack routes around; if blocked, comment the constraint, the issue, and the removal condition" },
  { id: "temporary-fix", re: /\b(temporary (fix|hack|workaround)|just for now|for now,? (we|this|it))\b/i, fix: "make the real fix, or name the date/condition that removes the temporary path" },
  { id: "timer-patch", re: /\b(setTimeout|setInterval)\b.*\b(hack|workaround|delay|wait for|race)\b/i, fix: "react to the event/state change directly (push, not polling); a timer hiding a race copies into lag" },
];

// Comment markers located by indexOf, never by a tag-shaped regex:
// a regex spelling out an HTML comment opener reads to CodeQL
// (js/bad-tag-filter) as an incomplete tag filter, and this audit is
// extracting comment text, not filtering tags.
const COMMENT_MARKERS = ["//", "#", "/*", "<!--"];

function isSpace(ch) {
  return ch === " " || ch === "\t" || ch === "\r" || ch === "\n" || ch === "\f" || ch === "\v";
}

// Text after the earliest comment marker on the line (one optional
// space after the marker is dropped), or "" when there is none. A
// leading "*" (block-comment continuation) counts as a marker only at
// the start of the line, after optional indentation.
export function extractComment(line) {
  let bestIndex = -1;
  let bestLength = 0;
  for (const marker of COMMENT_MARKERS) {
    const index = line.indexOf(marker);
    if (index !== -1 && (bestIndex === -1 || index < bestIndex)) {
      bestIndex = index;
      bestLength = marker.length;
    }
  }
  let star = 0;
  while (star < line.length && isSpace(line[star])) star++;
  if (line[star] === "*" && (bestIndex === -1 || star < bestIndex)) {
    bestIndex = star;
    bestLength = 1;
  }
  if (bestIndex === -1) return "";
  let start = bestIndex + bestLength;
  if (start < line.length && isSpace(line[start])) start++;
  return line.slice(start);
}

export function scanText(relPath, text) {
  const findings = [];
  const allowed = [];
  text.split(/\r?\n/).forEach((line, i) => {
    // Only the comment portion counts: TODO inside a string, regex, or
    // generated text is data, not a workaround justification.
    const comment = extractComment(line);
    const timerLine = /\b(setTimeout|setInterval)\b/.test(line) ? line : "";
    if (!comment && !timerLine) return;
    if (ALLOWED_RE.test(comment)) return;
    const allow = line.match(/workaround-allow:\s*(.{10,})/);
    for (const p of PATTERNS) {
      if (p.re.test(p.id === "timer-patch" ? timerLine : comment)) {
        const hit = { path: relPath, line: i + 1, pattern: p.id, fix: p.fix, text: line.trim().slice(0, 160) };
        (allow ? allowed : findings).push(hit);
        break;
      }
    }
  });
  return { findings, allowed };
}

function walk(root, dir, out) {
  const abs = join(root, dir);
  if (!existsSync(abs)) return;
  for (const name of readdirSync(abs)) {
    const p = join(abs, name);
    const rel = relative(root, p).split(sep).join("/");
    if (SKIP_DIR.test(rel)) continue;
    if (statSync(p).isDirectory()) walk(root, rel, out);
    else if (SOURCE_RE.test(name)) out.push(rel);
  }
}

export function audit({ root, dirs = DEFAULT_DIRS }) {
  const files = [];
  for (const d of dirs) walk(root, d, files);
  const findings = [];
  const allowed = [];
  for (const rel of files) {
    const r = scanText(rel, readFileSync(join(root, rel), "utf8"));
    findings.push(...r.findings);
    allowed.push(...r.allowed);
  }
  const byPattern = {};
  for (const f of findings) byPattern[f.pattern] = (byPattern[f.pattern] ?? 0) + 1;
  return { files: files.length, total: findings.length, byPattern, findings, allowed };
}

function main(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      const k = argv[i].slice(2);
      args[k] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
    }
  }
  const root = args.root ?? process.cwd();
  const result = audit({ root, dirs: args.dirs ? String(args.dirs).split(",") : undefined });
  console.log(`workaround-audit: ${result.total} finding(s) in ${result.files} product files; by pattern ${JSON.stringify(result.byPattern)}; ${result.allowed.length} allowed with reason.`);
  for (const f of result.findings.slice(0, 50)) {
    console.log(`  ${f.path}:${f.line} [${f.pattern}] ${f.text}\n    real fix instead: ${f.fix}`);
  }
  if (result.findings.length > 50) console.log(`  ... and ${result.findings.length - 50} more (baseline report, not mass deletion).`);
  const baselinePath = args.baseline ?? join(root, "scripts/workaround-baseline.json");
  if (args["write-baseline"]) {
    writeFileSync(baselinePath, JSON.stringify({ total: result.total, byPattern: result.byPattern }, null, 2) + "\n");
    console.log(`workaround-audit: baseline written to ${baselinePath} (total ${result.total}). Baseline changes need independent review.`);
    return;
  }
  if (args.strict) {
    if (!existsSync(baselinePath)) {
      console.error(`workaround-audit: FAIL no baseline at ${baselinePath}; run with --write-baseline under independent review first.`);
      process.exit(1);
    }
    const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
    if (result.total > baseline.total) {
      console.error(`workaround-audit: FAIL findings grew ${baseline.total} -> ${result.total}. New workaround comments teach the next agent to copy the patch. Use the real fix named above, or workaround-allow with a reviewed reason. Do not raise the baseline to pass.`);
      process.exit(1);
    }
    console.log(`workaround-audit: PASS ratchet holds (${result.total} <= baseline ${baseline.total}).`);
  }
}

if (process.argv[1]?.endsWith("audit-workaround-comments.mjs")) main(process.argv.slice(2));
