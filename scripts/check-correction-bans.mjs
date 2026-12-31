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
 * Escape hatch: put `c2c-allow C2C-00X: <reason>` on the line above the
 * hit, or anywhere inside the offending call/tag. The reason is
 * mandatory (>= 10 chars) and the hit is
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
// \s* around the dot: `window` and `.open(...)` split across lines is
// the same call, and formatting must not defeat the ban.
const OPEN_EXTERNAL =
  /(window\s*\.\s*open|openExternal|openUrl|shell\s*\.\s*open|ACTION_VIEW|target\s*=\s*["']_blank["']|href\s*=)/g;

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
    // Statement rule: tested against the whole call/tag chunk around
    // an OPEN_EXTERNAL match, not one physical line (see scanText).
    statement: true,
    domain: /(huggingface\.co|hf\.co)\b/,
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
    statement: true,
    domain: /(chatgpt\.com|chat\.openai\.com|claude\.ai|gemini\.google\.com)\b/,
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

// A banned reroute is a statement, not a line: `window.open(` with the
// URL on the next line is the same behaviour the correction banned.
// Statement rules therefore test the whole call / HTML tag around each
// external-open match, so line breaks inside the call, split string
// concatenation, and attribute order in a tag cannot hide it. The chunk
// stops at the call's closing paren (or the tag's `>` / statement `;`),
// so a bare CDN URL in a neighbouring statement still passes.
const MAX_CHUNK = 8000;

function lineOf(text, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (text[i] === "\n") line++;
  return line;
}

// End of the call at/after `from`: the matching close paren, ignoring
// parens inside strings and comments. A `;` before any `(` means there
// is no call here (e.g. an alias), so the chunk ends there and cannot
// swallow the next statement.
function callEnd(text, from) {
  let depth = 0, opened = false;
  const limit = Math.min(text.length, from + MAX_CHUNK);
  for (let i = from; i < limit; i++) {
    const c = text[i], next = text[i + 1] || "";
    if (c === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && next === "*") {
      const e = text.indexOf("*/", i + 2);
      i = e === -1 ? text.length : e + 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      i++;
      while (i < text.length && text[i] !== c) {
        if (text[i] === "\\") i++;
        i++;
      }
      continue;
    }
    if (c === "(") { depth++; opened = true; }
    else if (c === ")") { depth--; if (opened && depth === 0) return i + 1; }
    else if (c === ";" && !opened) return i;
  }
  return limit;
}

function statementChunk(text, match) {
  const start = match.index, opener = match[0];
  if (/^(href|target)/.test(opener)) {
    // Whole tag, either attribute order: <a target=... href=...> and
    // <a href=... target=...> are the same reroute. A `;` before any
    // `>` means a JS assignment (link.href = ...), not a tag.
    const tagStart = text.lastIndexOf("<", start);
    const gt = text.indexOf(">", start);
    const semi = text.indexOf(";", start);
    const from = tagStart !== -1 && start - tagStart <= MAX_CHUNK ? tagStart : start;
    let to = Math.min(text.length, start + MAX_CHUNK);
    if (gt !== -1 && gt - start <= MAX_CHUNK) to = gt + 1;
    if (semi !== -1 && semi < to) to = semi;
    return { from, to };
  }
  let from = start;
  if (opener === "ACTION_VIEW") {
    // Uri.parse("...") may precede ACTION_VIEW in the same statement.
    const boundary = Math.max(
      text.lastIndexOf(";", start),
      text.lastIndexOf("{", start),
      text.lastIndexOf("}", start));
    if (start - boundary <= MAX_CHUNK) from = boundary + 1;
  }
  return { from, to: callEnd(text, start + opener.length) };
}

// "https://huggingface" + ".co/..." split across lines is one URL.
function normalizeChunk(chunk) {
  return chunk.replace(/["'`]\s*\+\s*["'`]/g, "");
}

export function scanText(file, text) {
  const violations = [];
  const allowed = [];
  const lines = text.split(/\r?\n/);
  const record = (rule, line, snippet, allowLines) => {
    const hit = { file, line, rule: rule.id, name: rule.name,
      source: rule.source, why: rule.why, replacement: rule.replacement,
      text: snippet };
    let reason = null;
    for (const l of allowLines) {
      const m = (l || "").match(ALLOW_RE);
      if (m && m[1] === rule.id && m[2].trim().length >= 10) {
        reason = m[2].trim();
        break;
      }
    }
    if (reason) {
      allowed.push({ ...hit, reason });
    } else if (BASELINE.some((b) => b.file === file && b.rule === rule.id)) {
      allowed.push({ ...hit, reason: "baseline" });
    } else {
      violations.push(hit);
    }
  };
  // Statement rules (C2C-001/002): one hit per banned domain occurrence,
  // however many openers (href + target, nested calls) point at it.
  const seen = new Set();
  for (const match of text.matchAll(OPEN_EXTERNAL)) {
    const { from, to } = statementChunk(text, match);
    const chunk = normalizeChunk(text.slice(from, to));
    for (const rule of RULES) {
      if (!rule.statement) continue;
      const d = chunk.match(rule.domain);
      if (!d) continue;
      const key = `${rule.id}:${from + d.index}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const line = lineOf(text, match.index);
      const endLine = lineOf(text, Math.max(from, to - 1));
      record(rule, line,
        chunk.replace(/\s+/g, " ").trim().slice(0, 160),
        lines.slice(Math.max(0, line - 2), endLine));
    }
  }
  // Line rules (C2C-003/004) are comment/reply shaped; one line is the
  // whole pattern there.
  lines.forEach((line, i) => {
    for (const rule of RULES) {
      if (rule.statement || !rule.test(line)) continue;
      record(rule, i + 1, line.trim().slice(0, 160),
        [line, lines[i - 1] || ""]);
    }
  });
  const byLine = (a, b) => a.line - b.line || a.rule.localeCompare(b.rule);
  violations.sort(byLine);
  allowed.sort(byLine);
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
