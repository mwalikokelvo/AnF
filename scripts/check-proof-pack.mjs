#!/usr/bin/env node
/**
 * Proof-pack gate: review reads artifacts, not only the diff.
 *
 * Token-lean order: cheap lint runs first (correction bans); this gate
 * only asks for proof on the core journey when UI / user-surface code
 * changed. A ticked checkbox is not proof. When surface code changes,
 * the PR must either:
 *   1. commit proof-pack/manifest.json (fresh: the manifest and every
 *      artifact it names must be part of this change) naming the core
 *      journey and at least one non-empty artifact (screenshot, video,
 *      test-output, or receipt), or
 *   2. commit the same manifest with an explicit `waiver` (>= 30 chars)
 *      saying why no artifact can exist for this change.
 * No surface change -> no pack required, and the gate says so.
 *
 * Usage:
 *   node scripts/check-proof-pack.mjs --changed <file-with-paths>
 *     [--root <dir>] [--manifest proof-pack/manifest.json]
 *     [--ui-prefixes a/,b/] [--head <sha>]
 * Changed paths are repo-relative, one per line (CI: git diff output).
 * Editing this gate needs independent (non-author) review: CODEOWNERS.
 */
import { existsSync, readFileSync, statSync, openSync, readSync, closeSync } from "node:fs";
import { join, resolve, sep } from "node:path";

export const DEFAULT_UI_PREFIXES = [
  "windows/src/",
  "android/web/",
  "android/java/",
  "shared/",
];
const SOURCE_RE = /\.(ts|tsx|js|jsx|mjs|html|css|java|kt|swift)$/;
const KINDS = new Set(["screenshot", "video", "test-output", "receipt"]);

export function isSurfaceChange(path, prefixes = DEFAULT_UI_PREFIXES) {
  const p = path.replaceAll("\\", "/");
  if (p.startsWith("proof-pack/")) return false;
  if (/\.(test|spec)\.[^.]+$/.test(p) || p.includes("/tests/")) return false;
  return prefixes.some((pre) => p.startsWith(pre)) && SOURCE_RE.test(p);
}

export function checkProofPack({ root, changed, manifestPath = "proof-pack/manifest.json", prefixes }) {
  const changedSet = new Set(changed.map((p) => p.replaceAll("\\", "/").trim()).filter(Boolean));
  const surface = [...changedSet].filter((p) => isSurfaceChange(p, prefixes));
  const fail = (msg) => ({ ok: false, message: `proof-pack: FAIL ${msg}` });

  if (surface.length === 0 && !changedSet.has(manifestPath)) {
    return { ok: true, message: "proof-pack: no UI/core-journey surface changed; pack not required (cheap lint already ran first)." };
  }
  if (!changedSet.has(manifestPath)) {
    return fail(
      `surface code changed (${surface.slice(0, 3).join(", ")}${surface.length > 3 ? ", ..." : ""}) but no fresh ${manifestPath} in this change. ` +
        "A checkbox is not proof. Use instead: run the core journey, commit its screenshot/video/test-output under proof-pack/, " +
        `and list it in ${manifestPath} as {"journey":"...","artifacts":[{"path":"proof-pack/...","kind":"screenshot"}]}, ` +
        'or commit the manifest with an explicit "waiver" (>= 30 chars) saying why no artifact can exist.',
    );
  }
  const manifestAbs = join(root, manifestPath);
  if (!existsSync(manifestAbs)) return fail(`${manifestPath} is listed as changed but missing on disk.`);
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestAbs, "utf8"));
  } catch (e) {
    return fail(`${manifestPath} is not valid JSON (${e.message}). Fix the manifest; do not delete the gate.`);
  }
  if (typeof manifest.journey !== "string" || manifest.journey.trim().length < 8) {
    return fail(`${manifestPath} must name the core journey in "journey" (>= 8 chars, user words).`);
  }
  if (typeof manifest.waiver === "string" && manifest.waiver.trim().length >= 30) {
    return { ok: true, message: `proof-pack: WAIVER accepted for "${manifest.journey.trim()}": ${manifest.waiver.trim()}` };
  }
  if (manifest.waiver !== undefined) {
    return fail(`"waiver" must be an explicit reason of >= 30 chars, or be removed and real artifacts listed.`);
  }
  const artifacts = Array.isArray(manifest.artifacts) ? manifest.artifacts : [];
  if (artifacts.length === 0) {
    return fail(`"${manifest.journey.trim()}" lists no artifacts. Use instead: add a non-empty screenshot/video/test-output/receipt under proof-pack/, or an explicit waiver.`);
  }
  const rootAbs = resolve(root);
  for (const a of artifacts) {
    if (!a || typeof a.path !== "string" || !KINDS.has(a.kind)) {
      return fail(`each artifact needs {"path","kind"} with kind one of ${[...KINDS].join("|")}; got ${JSON.stringify(a)}.`);
    }
    const rel = a.path.replaceAll("\\", "/");
    const abs = resolve(join(root, rel));
    if (!abs.startsWith(rootAbs + sep)) return fail(`artifact "${rel}" escapes the repo root.`);
    if (!changedSet.has(rel)) {
      return fail(`artifact "${rel}" is stale: it is not part of this change. Re-run the core journey on this head and commit the fresh artifact; do not point at an old pack.`);
    }
    if (!existsSync(abs) || statSync(abs).size === 0) {
      return fail(`artifact "${rel}" is missing or empty. A zero-byte file is not proof; commit the real output.`);
    }
    if (a.kind === "screenshot") {
      const fd = openSync(abs, "r");
      const buf = Buffer.alloc(16);
      readSync(fd, buf, 0, 16, 0);
      closeSync(fd);
      const isPng = buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
      const isWebp = buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP";
      const isSvg = readFileSync(abs, "utf8").includes("<svg");
      if (!isPng && !isJpeg && !isWebp && !isSvg) {
        return fail(`artifact "${rel}" claims kind screenshot but is not a PNG/JPEG/WebP/SVG image. Commit the real screenshot, or label the artifact test-output/receipt honestly.`);
      }
    }
  }
  return {
    ok: true,
    message: `proof-pack: PASS "${manifest.journey.trim()}" with ${artifacts.length} fresh artifact(s): ${artifacts.map((a) => a.path).join(", ")}`,
  };
}

function main(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) args[argv[i]?.replace(/^--/, "")] = argv[i + 1];
  if (!args.changed) {
    console.error("proof-pack: FAIL --changed <file> is required (one repo-relative path per line).");
    process.exit(2);
  }
  const changed = readFileSync(args.changed, "utf8").split(/\r?\n/);
  const result = checkProofPack({
    root: args.root ?? process.cwd(),
    changed,
    manifestPath: args.manifest,
    prefixes: args["ui-prefixes"] ? args["ui-prefixes"].split(",") : undefined,
  });
  console.log(result.message);
  process.exit(result.ok ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("check-proof-pack.mjs")) {
  main(process.argv.slice(2));
}
