#!/usr/bin/env node
/**
 * Build the short, Download-first release body plus the full-changelog
 * asset from CHANGELOG.md. The body is validated by
 * scripts/check-release-notes.mjs before anything is published; this
 * generator exists so the compliant shape is produced by construction,
 * not remembered. See that file for the Dec 31, 2026 correction.
 *
 * Usage: node scripts/make-release-notes.mjs <version> <full> <tag> <owner/repo>
 * Writes release-notes.md and release/AnF-<version>-full-changelog.md.
 * A preview-suffixed full version prepends the Unreleased section and
 * fails loudly rather than publishing stale base-version notes.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { findJargon, validateReleaseNotes } from "./check-release-notes.mjs";

function section(text, headingRe) {
  const m = text.match(headingRe);
  return m ? m[1].trim() : "";
}

export function changelogFor(text, version, full) {
  const esc = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const base = section(
    text,
    new RegExp(`^## ${esc} — [^\\n]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m"),
  );
  if (full === version) return base;
  const unreleased = section(text, /^## Unreleased[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  if (!unreleased) {
    throw new Error(
      `preview ${full} has no CHANGELOG Unreleased section; refusing to publish stale base-version notes.`,
    );
  }
  return `## Unreleased\n\n${unreleased}` + (base ? `\n\n## ${version}\n\n${base}` : "");
}

// Plain highlights: the lead-in of each changelog bullet, cleaned of
// markup and internal references, skipping anything with jargon.
export function highlights(changelog, max = 6) {
  const out = [];
  for (const line of changelog.split(/\r?\n/)) {
    if (out.length >= max) break;
    const m = line.match(/^- (.+)$/);
    if (!m) continue;
    let lead = m[1];
    const colon = lead.indexOf(": ");
    if (colon > 0 && colon <= 90) lead = lead.slice(0, colon);
    else {
      const dot = lead.indexOf(". ");
      if (dot > 0) lead = lead.slice(0, dot);
    }
    lead = lead
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/\*\*([^*]*)\*\*/g, "$1")
      .replace(/\s*\(#\d+\)/g, "")
      .replace(/\s*\([^)]*\)\s*$/g, "")
      .trim();
    if (!lead || lead.length > 140) continue;
    if (findJargon(lead).length) continue;
    if (out.includes(lead)) continue;
    out.push(lead.endsWith(".") ? lead : `${lead}.`);
  }
  return out;
}

export function releaseBody({ version, tag, repo, changelog }) {
  const bullets = highlights(changelog);
  const whatsNew = bullets.length
    ? bullets.map((b) => `- ${b}`).join("\n")
    : "- See the full changelog below for what changed.";
  return `## Download

**Windows:** \`AnF-Windows-${version}-setup.exe\` (quit AnF from its tray menu first; your data is kept), or \`AnF-Windows-${version}-portable.zip\`. Unsigned, so Windows may warn — check \`AnF-${version}-SHA256SUMS.txt\` before running.
**Android:** \`AnF-Android-${version}.apk\` — Android 9 or newer, 64-bit phone. Allow installs when prompted; it updates the installed app in place, keeping your data.
**Linux:** \`AnF-Linux-${version}-x86_64.AppImage\` (make it executable, then run it), the \`.deb\` for Debian/Ubuntu, or the \`.rpm\` for Fedora/openSUSE.

## What's new

${whatsNew}

## Limits

Device UNVERIFIED: not yet proven end-to-end on a real phone and desktop in hand.
The offline model is not in the Android app; download it once in Chat.

Full changelog: [AnF-${version}-full-changelog.md](https://github.com/${repo}/releases/download/${tag}/AnF-${version}-full-changelog.md)
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [version, full = version, tag = `v${full}`, repo = ""] = process.argv.slice(2);
  if (!version || !repo) {
    console.error("usage: node scripts/make-release-notes.mjs <version> <full> <tag> <owner/repo>");
    process.exit(2);
  }
  const changelog = changelogFor(readFileSync("CHANGELOG.md", "utf8"), version, full);
  if (!changelog) {
    console.error(`::error title=Release notes::CHANGELOG.md has no section for ${version}.`);
    process.exit(1);
  }
  const body = releaseBody({ version, tag, repo, changelog });
  const errors = validateReleaseNotes(body);
  if (errors.length) {
    for (const e of errors) console.error(`::error title=Release notes::${e}`);
    process.exit(1);
  }
  mkdirSync("release", { recursive: true });
  writeFileSync(`release/AnF-${version}-full-changelog.md`, `${changelog}\n`);
  writeFileSync("release-notes.md", body);
  console.log(`release-notes.md (${body.length} chars) + release/AnF-${version}-full-changelog.md`);
}
