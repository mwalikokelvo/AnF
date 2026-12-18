#!/usr/bin/env node
// The `.learn` eval gate, runnable with no build step:
//
//   node scripts/eval-gate.mjs digest    cases.json   # print the frozen digest
//   node scripts/eval-gate.mjs promotion run.json     # keep / revert / no-gain / blocked
//   node scripts/eval-gate.mjs memory    batch.json   # kept / vetoed / quarantined
//   node scripts/eval-gate.mjs turn      turn.json    # deterministic turn checks
//   node scripts/eval-gate.mjs cases     records.json # local records/cases -> freezable + digest
//   node scripts/eval-gate.mjs score <tests|fsrs|reviews|voice|drafts|traces> <file>
//
// `score tests run.tap <baseline>` reads TAP text (node --test
// --test-reporter=tap ... > run.tap) and REQUIRES the previous run's total,
// as a number, a {total} file, or an earlier score JSON: without it the
// score is n/a, because deleted tests must not read as perfection (a JSON
// {tap, baseline} input also works). `score traces` reads the JSONL run log,
// the rest read JSON. Scores are n/a with a reason below their evidence
// floor — that is an honest answer, exit 0, not a failure to retry away.
//
// Input shapes are documented in shared/domain/self-improvement.mjs,
// shared/domain/eval-capture.mjs and docs/EVAL-GATED-SELF-IMPROVEMENT.md.
// Output is one JSON trace on stdout, meant to be pasted into the pull
// request or the `.learn/evidence/` file it supports. Exit codes: 0
// keep/clean, 2 blocked or bad input, 3 revert, no-gain, or a failed turn
// check. This script reads one file and writes nothing: it cannot promote,
// merge, or store anything, and cases holding the user's text stay in the
// local file the user exported — never in a repo.
import { readFileSync } from 'node:fs';
import {
  checkTurn, digestCases, evaluatePromotion, vetoMemoryCandidates,
} from '../shared/domain/self-improvement.mjs';
import {
  casesFromRecords, freezeable, scoreDraftDecisions, scoreFsrsExport,
  scoreReviewEvents, scoreTestRun, scoreTraces, scoreVoiceVerdicts,
} from '../shared/domain/eval-capture.mjs';

const [kind, ...rest] = process.argv.slice(2);
const SCORES = ['tests', 'fsrs', 'reviews', 'voice', 'drafts', 'traces'];
const scoreKind = kind === 'score' ? rest[0] : null;
const file = kind === 'score' ? rest[1] : rest[0];
if (!['digest', 'promotion', 'memory', 'turn', 'cases', 'score'].includes(kind)
  || (kind === 'score' && !SCORES.includes(scoreKind)) || !file) {
  console.error('usage: node scripts/eval-gate.mjs <digest|promotion|memory|turn|cases> <input.json>');
  console.error(`       node scripts/eval-gate.mjs score <${SCORES.join('|')}> <file>`);
  process.exit(2);
}

let raw;
try {
  raw = readFileSync(file, 'utf8');
} catch (error) {
  console.log(JSON.stringify({ verdict: 'blocked', reasons: [`cannot read ${file}: ${error.message}`] }, null, 2));
  process.exit(2);
}
// TAP and JSONL are not JSON; everything else must parse or block.
let input = null;
if (!(kind === 'score' && (scoreKind === 'traces' || (scoreKind === 'tests' && !raw.trimStart().startsWith('{'))))) {
  try {
    input = JSON.parse(raw);
  } catch (error) {
    console.log(JSON.stringify({ verdict: 'blocked', reasons: [`cannot parse ${file}: ${error.message}`] }, null, 2));
    process.exit(2);
  }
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
} else if (kind === 'turn') {
  result = checkTurn(input);
  code = result.ok ? 0 : 3;
} else if (kind === 'cases') {
  // Either exported local records, or cases already built. Drafts (a
  // rejection with no correction) are named in `dropped`, never frozen.
  const list = Array.isArray(input) ? input : input.records ?? input.cases ?? [];
  const cases = list.some((r) => r?.kind === 'draft' || r?.kind === 'correction')
    ? casesFromRecords(list) : list;
  result = freezeable(cases);
} else if (scoreKind === 'tests') {
  let baseline = input?.baseline ?? null;
  const given = rest[2];
  if (!baseline && given !== undefined) {
    if (/^\d+$/.test(given)) baseline = { total: Number(given) };
    else {
      try {
        const parsed = JSON.parse(readFileSync(given, 'utf8'));
        baseline = { total: parsed.total ?? parsed.details?.total ?? parsed.baseline?.total ?? null };
      } catch (error) {
        console.log(JSON.stringify({ verdict: 'blocked', reasons: [`cannot read baseline ${given}: ${error.message}`] }, null, 2));
        process.exit(2);
      }
    }
  }
  result = input ? scoreTestRun(input.tap ?? '', baseline, input.at ?? null) : scoreTestRun(raw, baseline);
} else if (scoreKind === 'traces') {
  result = scoreTraces(raw.split('\n'));
} else if (scoreKind === 'fsrs') {
  result = scoreFsrsExport(input.backup ?? input, input.now ?? null, input.at ?? null);
} else if (scoreKind === 'reviews') {
  result = scoreReviewEvents(Array.isArray(input) ? input : input.events ?? [], input.at ?? null);
} else if (scoreKind === 'voice') {
  result = scoreVoiceVerdicts(Array.isArray(input) ? input : input.records ?? [], input.at ?? null);
} else {
  result = scoreDraftDecisions(Array.isArray(input) ? input : input.records ?? [], input.at ?? null);
}
console.log(JSON.stringify(result, null, 2));
process.exit(code);
