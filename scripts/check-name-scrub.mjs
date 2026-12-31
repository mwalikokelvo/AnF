#!/usr/bin/env node
/** Name-scrub gate (owner order, Dec 31, 2026): no owner/assistant name
 * traces or allusions in shared surfaces — code, docs, filenames.
 * Signature is AnF only. The ban is stated generically: banned variants
 * are built from character codes so this file never spells one.
 *
 * Named functional exceptions, which renaming would break:
 * - the account username inside repo/API/model URLs and CODEOWNERS;
 * - the stable account-sync namespace and its relay name (renaming
 *   orphans synced data);
 * - persisted local-storage keys and on-device data paths (renaming
 *   orphans the owner's saved lists, reminders, memory and models);
 * - the hosted wake-model folder in its download URL;
 * - the pre-rename local-link route spellings, kept as dual-read
 *   aliases so an older phone build keeps working;
 * - the temperature-unit word in unit conversion and in vendored
 *   dictionary/icon-tag word lists (dictionary use, not a person);
 * - long base64 runs (embedded font data), which are not name traces.
 * Signing identity and git history are untouched. Build-output
 * directories (node_modules, target, dist) are skipped; every other
 * text file is scanned, whatever its size.
 * This gate is CODEOWNERS-listed for visibility. Branch protection
 * does not require code-owner approval, so independent review of a
 * gate edit is a process rule, not a GitHub-enforced one.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CODES = [107,101,108,118,105,110, 107,101,118,111, 109,119,97,108,105,107,111,
  107,101,108,118,111, 109,119,97,109,98,117,114,105];
const WORDS = [[0,6],[6,4],[10,7],[17,5],[22,8]].map(([a,n]) =>
  CODES.slice(a, a + n).map((c) => String.fromCharCode(c)).join(""));
const [OWNER_FIRST, ASSISTANT, SURNAME, ASSISTANT_ALT] = WORDS;
const BANNED = new RegExp(WORDS.join("|"), "i");

const EXCEPTIONS = [
  new RegExp(SURNAME + ASSISTANT_ALT, "gi"),            // account username
  new RegExp(`['"\`]${ASSISTANT}room(-relay)?['"\`]`, "g"), // quoted sync namespace / relay key only
  new RegExp(`anf-${ASSISTANT}-(todo-list|temperature-unit|shopping-list|habits|capture-inbox|weather-place)`, "g"),
  new RegExp(`${ASSISTANT}_(briefing_real_workspace_data_only|schedule_reminders)`, "g"),
  new RegExp(`join\\("${ASSISTANT}(-log\\.jsonl|-memory\\.json|-schedule\\.json)?"\\)`, "g"), // on-device data paths only
  new RegExp(`join\\("${ASSISTANT}-ears"\\)`, "g"),     // on-device models folder
  new RegExp(`/${ASSISTANT}-wake-model/`, "g"),         // hosted model folder
  new RegExp(`/v1/${ASSISTANT}/`, "g"),                 // dual-read route aliases
  new RegExp(`${OWNER_FIRST}: 'k'`, "g"),               // temperature unit
];
const ALLOW_PATHS = [".cursor/skills/scientific-agent-skills/",
  ".agents/skills/modern-web-guidance/gen/query-words.json",
  ".claude/skills/modern-web-guidance/gen/query-words.json",
  ".cursor/skills/modern-web-guidance/gen/query-words.json",
  ".cursor/skills/ui-ux-pro-max/ui-ux-pro-max/data/phosphor-icons-upstream.json",
  "build-loop/vendor/ui-ux-pro-max.md"];
const BINARY = /\.(mp3|wav|ogg|png|jpe?g|gif|webp|ico|pdf|zip|gz|xz|woff2?|ttf|otf|eot|wasm|bin|exe|dll|so|dylib|apk|jar|class|pyc|node|onnx|gguf|pt|pth|npy|npz|rten|lock|mp4|mov|webm)$/i;
const SKIP_DIRS = new Set([".git", "node_modules", "target", "dist"]);

export function stripExceptions(text) {
  // Long base64 runs are encoded binary (embedded fonts), not name traces;
  // editing them would corrupt the asset.
  let out = text.replace(/[A-Za-z0-9+/=]{200,}/g, "");
  for (const re of EXCEPTIONS) out = out.replace(re, "");
  return out;
}

export function findNameTraces(root) {
  const bad = [];
  const walk = (dir, rel) => {
    for (const name of readdirSync(dir)) {
      if (SKIP_DIRS.has(name)) continue;
      const full = join(dir, name);
      const r = rel ? `${rel}/${name}` : name;
      if (BANNED.test(stripExceptions(name))) bad.push(`${r} (filename)`);
      const st = statSync(full);
      if (st.isDirectory()) walk(full, r);
      else if (!BINARY.test(name)
          && !ALLOW_PATHS.some((a) => r.startsWith(a))) {
        let text;
        try { text = readFileSync(full, "utf8"); } catch { continue; }
        if (BANNED.test(stripExceptions(text))) bad.push(r);
      }
    }
  };
  walk(root, "");
  return bad;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(process.argv[2] ?? ".");
  const bad = findNameTraces(root);
  if (bad.length) {
    console.error(`name-scrub: FAIL personal/assistant name traces remain in ${bad.length} file(s):`);
    for (const b of bad) console.error(`  ${b}`);
    console.error("Use instead: AnF for the assistant/app, 'the owner' for the person. Functional exceptions are named in scripts/check-name-scrub.mjs.");
    process.exit(1);
  }
  console.log("name-scrub: PASS zero name traces (named functional exceptions only), signature AnF.");
}
