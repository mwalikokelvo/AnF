#!/usr/bin/env node
/**
 * Verification token budget: checking can eat most of the tokens.
 * This checker measures what it is given and applies a stop rule.
 *
 * Honest limit (manual, not automatic): there is no token meter wired
 * into the agents here, so phase costs are supplied by the caller
 * (from the agent session / CI timings). The arithmetic, share, and
 * stop rule are mechanical; the input numbers are manual. Do not
 * quote its output as measured agent usage.
 *
 * Input JSON: {"phases":[{"name":"lint","kind":"verify","tokens":1200,
 *   "seconds":8,"newInfo":true}, ...]}
 * kind is build|verify|review. Stop rule: verification tokens over
 * budget (default: 70% of total, or --max-verify-tokens N) AND the
 * last verify/review phase brought no new information -> exit 1.
 * Over budget with new information -> warning, exit 0.
 *
 * Usage: node scripts/verification-budget.mjs --input phases.json
 *        [--max-verify-share 0.7] [--max-verify-tokens N]
 */
import { readFileSync } from "node:fs";

export function checkBudget(phases, { maxShare = 0.7, maxVerifyTokens } = {}) {
  if (!Array.isArray(phases) || phases.length === 0) {
    return { ok: false, message: "verification-budget: FAIL no phases supplied; manual input is required (see header)." };
  }
  let total = 0;
  let verify = 0;
  let seconds = 0;
  for (const p of phases) {
    const tokens = Number(p.tokens ?? 0);
    if (!Number.isFinite(tokens) || tokens < 0) {
      return { ok: false, message: `verification-budget: FAIL phase "${p.name}" has invalid tokens ${p.tokens}; supply real non-negative manual costs.` };
    }
    total += tokens;
    seconds += Number(p.seconds ?? 0);
    if (p.kind === "verify" || p.kind === "review") verify += tokens;
  }
  const share = total > 0 ? verify / total : 0;
  const lines = phases.map((p) => `  ${p.name} [${p.kind}] tokens=${p.tokens ?? 0} seconds=${p.seconds ?? 0} newInfo=${p.newInfo !== false}`);
  const summary = `verification-budget: total=${total} tokens, verify=${verify} (${(share * 100).toFixed(1)}%), seconds=${seconds}\n${lines.join("\n")}`;
  const over = maxVerifyTokens !== undefined ? verify > maxVerifyTokens : share > maxShare;
  if (!over) return { ok: true, message: `${summary}\nverification-budget: PASS within budget.` };
  const lastCheck = [...phases].reverse().find((p) => p.kind === "verify" || p.kind === "review");
  if (lastCheck && lastCheck.newInfo === false) {
    return {
      ok: false,
      message: `${summary}\nverification-budget: STOP verification is over budget and the last check ("${lastCheck.name}") brought no new information. Use instead: cheap deterministic lint first, proof pack on the core journey only, reuse the verify command; do not re-run checks that cannot change the verdict.`,
    };
  }
  return { ok: true, message: `${summary}\nverification-budget: WARN over budget but still bringing new information; finish this check, then cut the next one.` };
}

function main(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) args[argv[i]?.replace(/^--/, "")] = argv[i + 1];
  if (!args.input) {
    console.error("verification-budget: FAIL --input phases.json is required (manual phase costs; see header).");
    process.exit(2);
  }
  const data = JSON.parse(readFileSync(args.input, "utf8"));
  const result = checkBudget(data.phases ?? data, {
    maxShare: args["max-verify-share"] ? Number(args["max-verify-share"]) : undefined,
    maxVerifyTokens: args["max-verify-tokens"] ? Number(args["max-verify-tokens"]) : undefined,
  });
  console.log(result.message);
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1]?.endsWith("verification-budget.mjs")) main(process.argv.slice(2));
