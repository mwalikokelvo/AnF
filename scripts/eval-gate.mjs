#!/usr/bin/env node
// The `.learn` eval gate, runnable with no build step:
//
//   node scripts/eval-gate.mjs digest    cases.json   # print the frozen digest
//   node scripts/eval-gate.mjs promotion run.json     # keep / revert / no-gain / blocked
//   node scripts/eval-gate.mjs memory    batch.json   # kept / vetoed / quarantined
//   node scripts/eval-gate.mjs turn      turn.json    # deterministic turn checks
//
// Input shapes are documented in shared/domain/self-improvement.mjs and
// docs/EVAL-GATED-SELF-IMPROVEMENT.md. Output is one JSON trace on stdout,
// meant to be pasted into the pull request or the `.learn/evidence/` file
// it supports. Exit codes: 0 keep/clean, 2 blocked or bad input,
// 3 revert, no-gain, or a failed turn check. This script reads one file
// and writes nothing: it cannot promote, merge, or store anything.
import { readFileSync } from 'node:fs';
import {
  checkTurn, digestCases, evaluatePromotion, vetoMemoryCandidates,
} from '../shared/domain/self-improvement.mjs';

const [kind, file] = process.argv.slice(2);
if (!['digest', 'promotion', 'memory', 'turn'].includes(kind) || !file) {
  console.error('usage: node scripts/eval-gate.mjs <digest|promotion|memory|turn> <input.json>');
  process.exit(2);
}

let input;
try {
  input = JSON.parse(readFileSync(file, 'utf8'));
} catch (error) {
  console.log(JSON.stringify({ verdict: 'blocked', reasons: [`cannot read ${file}: ${error.message}`] }, null, 2));
  process.exit(2);
}

let result;
let code = 0;
if (kind === 'digest') {
  result = { frozenDigest: digestCases(Array.isArray(input) ? input : input.cases) };
} else if (kind === 'promotion') {
  result = evaluatePromotion(input);
  code = result.verdict === 'keep' ? 0 : result.verdict === 'blocked' ? 2 : 3;
} else if (kind === 'memory') {
  result = vetoMemoryCandidates(input.candidates ?? [], input.options ?? {});
} else {
  result = checkTurn(input);
  code = result.ok ? 0 : 3;
}
console.log(JSON.stringify(result, null, 2));
process.exit(code);
