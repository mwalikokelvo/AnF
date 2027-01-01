#!/usr/bin/env node
/**
 * Correction -> check: release-notes wall (Dec 31, 2026).
 *
 * A 40,287-character release body buried the download links. The rule,
 * enforced here so it never relies on memory again: the release body is
 * Download first, at most 8 plain bullets, limits in 2 lines, and the
 * full changelog linked as a release asset. Verifier/internal jargon
 * never appears in user-facing notes. This check runs in CI and in the
 * release workflows BEFORE any release is created, so a long or jargon
 * body fails the release instead of publishing.
 *
 * Usage: node scripts/check-release-notes.mjs <notes.md> [--test-build]
 * --test-build relaxes only the limits/changelog-link requirements
 * (test builds are fetched automatically, not downloaded by hand).
 * Editing this file needs independent review: see .github/CODEOWNERS.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const MAX_BODY_CHARS = 2500;
export const MAX_BULLETS = 8;
export const MAX_LIMIT_LINES = 2;

// Internal/verifier vocabulary that must never reach user notes. Plain
// words a user needs (unsigned, SmartScreen, SHA-256, sideload) are not
// banned. Each hit names the replacement in the failure message.
export const JARGON = [
  /\bverifier\b/i,
  /\bllama-server\b/i,
  /\b(mmap|mlock|Vulkan|TTFT|cache_n|prompt_n|predicted_n)\b/,
  /\bCI\b/,
  /\bworkflow\b/i,
  /\bPR\s*#\d+/,
  /\(#\d+\)/,
  /\bcommit\s+[0-9a-f]{7,}\b/i,
  /\b[\w./-]+\.test\.(ts|tsx|js|mjs)\b/,
  /\b(typecheck|lint|merge|branch|rebase|cherry-pick)\b/i,
  /\bgate\b/i,
  /\bUNVERIFIED\b.*\b(CI|test|suite)\b/i,
];

export function findJargon(text) {
  const hits = [];
  for (const re of JARGON) {
    const m = text.match(re);
    if (m) hits.push(m[0]);
  }
  return hits;
}

export function validateReleaseNotes(text, { testBuild = false } = {}) {
  const errors = [];
  const body = String(text ?? "");
  if (body.length > MAX_BODY_CHARS) {
    errors.push(
      `release body is ${body.length} characters, over the ${MAX_BODY_CHARS} limit. ` +
        `Replacement: short Download-first body; put the full text in the ` +
        `full-changelog release asset and link it.`,
    );
  }
  const lines = body.split(/\r?\n/);
  const first = lines.find((l) => l.trim() !== "") ?? "";
  if (!/^#{1,3}\s+Download\b/i.test(first.trim())) {
    errors.push(
      `release body must start with a "## Download" heading, got: ${first.slice(0, 80)}`,
    );
  }
  const bullets = lines.filter((l) => /^\s*[-*]\s+/.test(l));
  if (bullets.length > MAX_BULLETS) {
    errors.push(
      `release body has ${bullets.length} bullets, over the ${MAX_BULLETS} limit. ` +
        `Replacement: keep the plain highlights; the rest lives in the full changelog.`,
    );
  }
  const jargon = findJargon(body);
  if (jargon.length) {
    errors.push(
      `release body contains internal jargon: ${[...new Set(jargon)].join(", ")}. ` +
        `Replacement: plain words a user can act on; detail lives in the full changelog.`,
    );
  }
  if (!testBuild) {
    const limitsAt = lines.findIndex((l) => /^#{1,3}\s+Limits\b/i.test(l.trim()));
    if (limitsAt === -1) {
      errors.push(`release body needs a "## Limits" section of at most ${MAX_LIMIT_LINES} lines.`);
    } else {
      const rest = lines.slice(limitsAt + 1);
      const end = rest.findIndex((l) => /^#{1,3}\s+/.test(l.trim()));
      const section = (end === -1 ? rest : rest.slice(0, end)).filter(
        (l) => l.trim() !== "" && !/full changelog/i.test(l),
      );
      if (section.length > MAX_LIMIT_LINES) {
        errors.push(
          `Limits section is ${section.length} lines, over the ${MAX_LIMIT_LINES}-line limit.`,
        );
      }
    }
    if (!/full-changelog\.md/.test(body)) {
      errors.push(
        `release body must link the full-changelog asset (…-full-changelog.md).`,
      );
    }
  }
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  if (!file) {
    console.error("usage: node scripts/check-release-notes.mjs <notes.md> [--test-build]");
    process.exit(2);
  }
  const errors = validateReleaseNotes(readFileSync(file, "utf8"), {
    testBuild: args.includes("--test-build"),
  });
  if (errors.length) {
    for (const e of errors) console.error(`::error title=Release notes::${e}`);
    process.exit(1);
  }
  console.log(`release notes OK: ${file}`);
}
