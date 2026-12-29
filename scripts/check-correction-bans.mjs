#!/usr/bin/env node
/**
 * Correction -> check banned-pattern gate (no dependencies).
 *
 * Rule: every correction becomes a lint rule, type, or test instead of
 * another prose line. Each ban below names the correction that spawned
 * it, why the pattern is banned, and the replacement to use instead.
 * A ban without a named replacement just teaches agents to route
 * around it, so the failure message prints both.
 *
 * Escape hatch: put `c2c-allow C2C-00X: <reason>` on the same line or
 * the line above. The reason is mandatory (>= 10 chars) and the hit is
 * still reported. Adding an escape hatch, a BASELINE entry, or editing
 * this file / the rule list needs independent (non-author) review:
 * see .github/CODEOWNERS. A check the violating change can quietly
 * edit to pass is not a check.
 *
 * Usage: node scripts/check-correction-bans.mjs [root]  (default: repo root)
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Product code only. Docs, skills, agent notes and tests may quote the
// banned patterns while explaining them; shipping code may not use them.
export const PRODUCT_DIRS = [
  "windows/src",
  "windows/src-tauri/src",
  "android/java",
  "android/web",
  "shared",
  "crates",
  "_core",
];
const SOURCE_RE = /\.(ts|tsx|js|jsx|mjs|html|rs|java|kt|swift|py)$/;
const SKIP_DIR = /(^|\/)(node_modules|target|build|dist|\.git)(\/|$)/;

// Ways shipped code can hand the user off to an external browser page.
const OPEN_EXTERNAL =
  /(window\.open|openExternal|openUrl|shell\.open|ACTION_VIEW|target\s*=\s*["']_blank["']|href\s*=)/;

export const RULES = [
  {
    id: "C2C-001",
    name: "external-download-reroute",
    // Dec 28, 2026 correction: "just click and download starts. Not
    // being rerouted to huggingface or another site."
    source: "Dec 28 one-click in-app download correction",
    why: "Sending the user to an external site to fetch a model/voice/pack breaks the one-click download promise.",
    replacement:
      "Download in-app: click starts the download with progress, resume, SHA check and install. The CDN may sit under the hood; the user stays in the app.",
    test: (line) =>
      OPEN_EXTERNAL.test(line) && /(huggingface\.co|hf\.co)\b/.test(line),
  },
  {
    id: "C2C-002",
    name: "paste-to-browser-chat",
    // Dec 26, 2026 installed-app verdict: chat was paste-to-browser,
    // not a working in-app assistant.
    source: "Dec 26 installed-app verdict (paste-to-browser chat)",
    why: "Opening a third-party chat site for the user to paste into is not an in-app assistant.",
    replacement:
      "Answer in-app through the local model or a configured cloud tier; if no tier is available, say so honestly in the UI instead of rerouting.",
    test: (line) =>
      OPEN_EXTERNAL.test(line) &&
      /(chatgpt\.com|chat\.openai\.com|claude\.ai|gemini\.google\.com)\b/.test(line),
  },
  {
    id: "C2C-003",
    name: "explaining-away-comment",
    // Dec 27, 2026 functioning-honesty correction + correction-to-check
    // queue card: comments that justify a workaround instead of fixing
    // the real problem. Narrow on purpose: licence/why-comments that
    // carry a real constraint are not banned.
    source: "Dec 27 functioning-honesty correction; correction-to-check card",
    why: "A comment explaining away a workaround normalises the workaround and hides the unfixed root cause.",
    replacement:
      "Fix the root cause. If genuinely blocked, comment the constraint, the issue/ticket, and the removal condition, and label the surface honestly (manual/planner) in the UI.",
    test: (line) =>
      /(\/\/|\/\*|^\s*\*|#)/.test(line) &&
      /\b(workaround|hacky|quick hack|temporary fix|just for now|for now,? (we|just))\b/i.test(line),
  },
  {
    id: "C2C-004",
    name: "canned-assistant-answer",
    // Dec 26, 2026 installed-app verdict: assistant could only tell
    // the time. Hardcoded canned replies dress a stub up as a feature.
    source: "Dec 26 installed-app verdict (time-only assistant)",
    why: "A hardcoded canned assistant reply is show, not a functioning assistant.",
    replacement:
      "Route the question to the local model or a configured cloud tier; if none is available, show an honest unavailable state with the setup action.",
    test: (line) =>
      /["'`][^"'`]*(I can only tell (you )?the time|As an AI( language model)?,? I (cannot|can't|am unable))/i.test(line),
  },
];

// Pre-existing legitimate hits, each with its reason. Adding an entry
// needs independent review (CODEOWNERS). A stale entry that matches
// nothing is reported so the list cannot silently rot.
export const BASELINE = [];

const ALLOW_RE = /c2c-allow\s+(C2C-\d{3})\s*:\s*(.+)/;

export function scanText(file, text) {
  const violations = [];
  const allowed = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const rule of RULES) {
      if (!rule.test(line)) continue;
      const hit = { file, line: i + 1, rule: rule.id, name: rule.name,
        source: rule.source, why: rule.why, replacement: rule.replacement,
        text: line.trim().slice(0, 160) };
      const m = line.match(ALLOW_RE) || (lines[i - 1] || "").match(ALLOW_RE);
      if (m && m[1] === rule.id && m[2].trim().length >= 10) {
        allowed.push({ ...hit, reason: m[2].trim() });
      } else if (BASELINE.some((b) => b.file === file && b.rule === rule.id)) {
        allowed.push({ ...hit, reason: "baseline" });
      } else {
        violations.push(hit);
      }
    }
  });
  return { violations, allowed };
}

function walk(root, dir, out) {
  let entries;
  try { entries = readdirSync(join(root, dir)); } catch { return; }
  for (const name of entries) {
    const rel = `${dir}/${name}`;
    if (SKIP_DIR.test(rel)) continue;
    const st = statSync(join(root, rel));
    if (st.isDirectory()) walk(root, rel, out);
    else if (SOURCE_RE.test(name)) out.push(rel);
  }
}

export function scanRoot(root) {
  const files = [];
  for (const dir of PRODUCT_DIRS) walk(root, dir, files);
  const violations = [], allowed = [];
  for (const file of files) {
    const r = scanText(file, readFileSync(join(root, file), "utf8"));
    violations.push(...r.violations);
    allowed.push(...r.allowed);
  }
  const staleBaseline = BASELINE.filter(
    (b) => !allowed.some((a) => a.file === b.file && a.rule === b.rule));
  return { files: files.length, violations, allowed, staleBaseline };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] || ".";
  const { files, violations, allowed, staleBaseline } = scanRoot(root);
  for (const a of allowed)
    console.log(`allowed ${a.rule} ${a.file}:${a.line} (${a.reason})`);
  for (const b of staleBaseline)
    console.log(`stale baseline ${b.rule} ${b.file} matches nothing; remove it (independent review).`);
  if (violations.length) {
    for (const v of violations) {
      console.error(
        `\nFAIL ${v.rule} ${v.name} at ${v.file}:${v.line}\n  ${v.text}\n` +
        `  Why: ${v.why} [${v.source}]\n  Use instead: ${v.replacement}\n` +
        `  Escape hatch (independent review required): add ` +
        `\`c2c-allow ${v.rule}: <reason>\` on the line above.`);
    }
    console.error(`\ncorrection-bans: ${violations.length} violation(s) in ${files} product files.`);
    process.exit(1);
  }
  console.log(`correction-bans: clean (${files} product files, ${RULES.length} rules, ${allowed.length} allowed).`);
}
