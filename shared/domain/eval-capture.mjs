// Eval capture from real corrections, and cheap honest scores.
// Original, dependency-free plain ESM, like self-improvement.mjs beside it.
//
// The gate in self-improvement.mjs can judge a candidate, but nothing fed
// it real evidence: draft Accept / Keep-original, a spoken "that's wrong",
// test runs, review exports and run traces were all thrown away or kept
// only as snapshots. This file turns those signals into (a) replayable
// cases in the gate's exact shape and (b) one score shape per source.
//
// Hard rules, enforced here rather than documented and hoped for:
// - Expected output is never model-invented. `expectedSource` is required
//   and must be user | user-edit | original | rule; absent is refused, not
//   assumed. It is still a declaration in a JSON file, so where a case did
//   not come from the local store, independent review checks the claim.
//   A rejection with no correction stays a draft and can never be frozen.
// - Scores are n/a with a reason below their evidence floor (not 0) and
//   never averaged across kinds. A scheduler snapshot is labelled a proxy,
//   not retention; ears verdicts stay categorical and are never averaged;
//   there is no voice quality score and no composite "health %".
// - Cases hold the user's real text, so they live only on the device
//   (bounded, redacted, deletable; see windows eval-case-store). Nothing
//   here touches storage, the network, or a model, and no case belongs in
//   a repo: test fixtures are synthetic. Eval cases and the grader stay
//   outside any proposer loop's writable tree — an agent that can reach
//   its measuring instrument will edit the instrument.
import { credentialLike, digestCases, digestText } from './self-improvement.mjs';

export { credentialLike }; // the local store drops the same shapes the freeze drops

export const EXPECTED_SOURCES = ['user', 'user-edit', 'original', 'rule'];
export const MAX_CASE_CHARS = 4000;

const text = (v) => (typeof v === 'string' ? v : '');
// Whitespace-only "changes" are do-nothing revisions, and whitespace must
// not be a dial for grinding a content digest either.
export const normalizeText = (v) => text(v).trim().replace(/\s+/g, ' ');
const sameText = (a, b) => normalizeText(a) === normalizeText(b);
const round = (n) => Math.round(n * 1e6) / 1e6;
const caseId = (prefix, ...parts) => `${prefix}-${digestText(parts.join('\u0000')).split(':')[1].slice(0, 12)}`;

// ---------------------------------------------------------------- cases

/**
 * One draft-revision decision -> one gate case, or null when there is no
 * signal (review-only feedback, or a do-nothing proposal identical to the
 * original — that must never look like a win).
 *
 * - kept-original: target, expected is the original (conservative: "do
 *   not do this"), the proposal is kept as `badOutput` for the trace.
 * - accepted: guard, expected is the text the user accepted.
 * - accepted-then-edited: target, expected is the user's final text.
 *
 * `exact` is strict on purpose: these cases measure "did the change stop
 * mangling / keep producing this", and a fuzzy check invented here would
 * be a grader nobody chose. A capture runner may derive narrower checks
 * from `expected`, with the user's word.
 */
export function caseFromDraftDecision(record = {}) {
  const original = text(record.original);
  const proposed = text(record.proposed);
  const final = text(record.final);
  const decision = record.decision;
  if (!original || !proposed || sameText(original, proposed)) return null;
  const base = {
    prompt: `Revise this draft:\n${original}`,
    status: 'complete', source: 'draft', at: record.at ?? null,
  };
  if (decision === 'kept-original') {
    return { ...base, id: caseId('draft-kept', original, proposed), split: 'target',
      exact: original, expected: original, expectedSource: 'original', badOutput: proposed };
  }
  if (decision === 'accepted') {
    return { ...base, id: caseId('draft-ok', original, proposed), split: 'guard',
      exact: proposed, expected: proposed, expectedSource: 'user' };
  }
  if (decision === 'accepted-then-edited' && final && !sameText(final, proposed)) {
    return { ...base, id: caseId('draft-edit', original, proposed, final), split: 'target',
      exact: final, expected: final, expectedSource: 'user-edit', badOutput: proposed };
  }
  return null; // review-only, unknown decision, or an edit with no final
}

// Five small explicit categories. Narrow on purpose: only a correction the
// user actually said becomes a draft case — no mining chat for vibes, and
// a plain new question must never be captured as a complaint.
// Each pattern needs the correction aimed at the reply, not at the world:
// "actually, it's a nice day", "say that again please" (a repeat request)
// and "the homily was too long" are conversation, and capturing them would
// store a private pair nobody complained about. Bare "actually ..." is
// deliberately not a correction; the negative tests pin these.
const CORRECTIONS = [
  ['wrong', /\b(that'?s|that is|it'?s|you'?re) (wrong|incorrect|not right|not true)\b|\bwrong (answer|date|time|number)\b|\bno,? (that'?s|it'?s) not\b|\bactually,? (no\b|it'?s not|that'?s not)/i],
  ['redo', /\btry (that |it )?again\b|\bstart over\b|\bredo (that|it)\b|\b(do|answer) (that|it) again (properly|correctly|but)\b/i],
  ['dont', /\b(don'?t|do not|never) (do|say|add|include|mention|use) that\b|\bstop (doing|saying|adding)\b/i],
  ['missing', /\byou (missed|forgot|left out|skipped)\b/i],
  ['style', /^\s*too (long|short|formal|vague)\s*[.!]?\s*$|\b(that|this|it|your (answer|reply|response)) (was|is) too (long|short|formal|vague)\b|\b(make it )?(shorter|simpler|plainer),? please\b|\bjust the answer\b/i],
];

export function detectCorrection(value) {
  const said = text(value).trim();
  if (!said) return null;
  for (const [category, pattern] of CORRECTIONS) {
    if (pattern.test(said)) return { category };
  }
  return null;
}

/**
 * A spoken/typed correction -> a case only when a legitimate expected
 * exists. Rejection alone ("that's wrong") is a draft with
 * `missing: ['expected']`, excluded from frozen sets until the user (or a
 * rule) supplies what should have happened. `mustNotInclude` may name the
 * specific wrong claim, never the whole reply, and only from the same
 * allowed sources. A model-supplied expected is refused by name.
 */
/**
 * A mustNotInclude names one specific wrong claim. The whole reply (or
 * near enough of it), and any paragraph-length needle, would pass on any
 * different wording at all, so it is not a check.
 */
function specificClaim(needle, badOutput) {
  const n = normalizeText(needle).toLowerCase();
  const bad = normalizeText(badOutput).toLowerCase();
  if (!n || n.length > 240) return false;
  return !(bad && bad.includes(n) && n.length >= Math.ceil(bad.length * 0.8));
}

export function caseFromCorrection(record = {}) {
  const input = text(record.input);
  const badOutput = text(record.badOutput);
  if (!input || !badOutput) return null;
  const base = {
    id: caseId('correction', input, badOutput, text(record.correction)),
    split: 'target', prompt: input, badOutput,
    correction: text(record.correction), category: record.category ?? detectCorrection(record.correction)?.category ?? null,
    source: 'correction', at: record.at ?? null,
  };
  const expected = text(record.expected);
  const offered = (Array.isArray(record.mustNotInclude) ? record.mustNotInclude : [])
    .filter((v) => typeof v === 'string' && v.trim());
  const mustNot = offered.filter((v) => specificClaim(v, badOutput));
  if ((expected || mustNot.length) && !EXPECTED_SOURCES.includes(record.expectedSource)) {
    return { ...base, status: 'draft', missing: ['expected'],
      reason: `expectedSource ${JSON.stringify(record.expectedSource ?? null)} refused: expected output is never model-invented` };
  }
  if (!expected && !mustNot.length) {
    return { ...base, status: 'draft', missing: ['expected'],
      reason: offered.length
        ? 'mustNotInclude was the whole reply or paragraph-length: name the specific wrong claim'
        : 'rejection without a correction: nothing legitimate to grade against yet' };
  }
  return { ...base, status: 'complete', expectedSource: record.expectedSource,
    ...(expected ? { exact: expected, expected } : {}),
    ...(mustNot.length ? { mustNotInclude: mustNot } : {}) };
}

/** Exported local records (draft + correction) -> cases, drafts included. */
export function casesFromRecords(records = []) {
  const cases = [];
  for (const record of records ?? []) {
    const made = record?.kind === 'correction' ? caseFromCorrection(record)
      : record?.kind === 'draft' ? caseFromDraftDecision(record) : null;
    if (made) cases.push(made);
  }
  return cases;
}

/**
 * The freezable subset, with every drop named. Drafts, a missing or
 * unlisted `expectedSource` (an absent source is not a trusted one: a
 * model-invented exact with the field simply left out must not freeze),
 * credential-like text, oversize fields, whole-reply needles and
 * duplicates never freeze.
 *
 * Identity and held-out come from a digest of the grading content alone
 * (split, prompt, checks; whitespace-normalized), never from a supplied
 * id, timestamp or correction wording, so renaming a case, reordering
 * the list or padding a field cannot grind it into the proposer's view.
 * The same content is the same case, and a duplicate however it is
 * labelled. Honest limit: FNV over content is not a secret lottery — a
 * genuinely reworded prompt is a genuinely different case, which is why
 * the frozen set still goes through independent review.
 */
export function freezeable(cases = [], { cap = 200 } = {}) {
  const valid = [];
  const dropped = [];
  const seen = new Set();
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()) : []);
  for (const c of Array.isArray(cases) ? cases : []) {
    const drop = (reason) => dropped.push({ id: c?.id ?? null, reason });
    if (!['target', 'guard'].includes(c?.split)) { drop('no target/guard split'); continue; }
    if (c.status === 'draft' || (Array.isArray(c.missing) && c.missing.length)) { drop('draft: expected output is still missing'); continue; }
    if (!EXPECTED_SOURCES.includes(c.expectedSource)) {
      drop('expectedSource is missing or unlisted: expected output must be declared user, user-edit, original, or rule, never assumed');
      continue;
    }
    const mustInclude = list(c.mustInclude);
    const mustNotInclude = list(c.mustNotInclude);
    if (!text(c.exact) && !mustInclude.length && !mustNotInclude.length) { drop('no deterministic check'); continue; }
    if (mustNotInclude.some((v) => !specificClaim(v, c.badOutput))) {
      drop('mustNotInclude is the whole reply or paragraph-length, not the specific wrong claim');
      continue;
    }
    const fields = [c.prompt, c.exact, c.expected, c.badOutput, c.correction,
      ...mustInclude, ...mustNotInclude].filter((v) => typeof v === 'string');
    if (fields.some((v) => credentialLike(v))) { drop('credential-like text never freezes'); continue; }
    if (fields.some((v) => v.length > MAX_CASE_CHARS)) { drop(`a field exceeds ${MAX_CASE_CHARS} chars: truncating an expected output would fake the check`); continue; }
    const content = JSON.stringify([c.split, normalizeText(c.prompt), normalizeText(c.exact),
      mustInclude.map(normalizeText), mustNotInclude.map(normalizeText)]);
    const id = `case-${digestText(content).split(':')[1]}`;
    if (seen.has(id)) { drop('duplicate content of a case already kept, whatever id it arrived with'); continue; }
    seen.add(id);
    const keptCase = { ...c, id };
    delete keptCase.mustInclude; delete keptCase.mustNotInclude; // a non-array needle field never rides along
    if (mustInclude.length) keptCase.mustInclude = mustInclude;
    if (mustNotInclude.length) keptCase.mustNotInclude = mustNotInclude;
    valid.push(keptCase);
  }
  // Deterministic order before the cap and the held-out edges, so input
  // order cannot choose which cases survive or which one is forced out.
  valid.sort((a, b) => a.id.localeCompare(b.id));
  const kept = valid.slice(0, Math.max(0, cap));
  for (const c of valid.slice(kept.length)) dropped.push({ id: c.id, reason: `case cap ${cap} reached` });
  for (const c of kept) c.heldOut = parseInt(c.id.slice(5, 13), 16) % 3 === 0;
  if (kept.length >= 2 && !kept.some((c) => c.heldOut)) kept[kept.length - 1].heldOut = true;
  if (kept.length >= 2 && kept.every((c) => c.heldOut)) kept[0].heldOut = false;
  return { cases: kept, dropped, frozenDigest: digestCases(kept) };
}

// ---------------------------------------------------------------- scores

// One shape for every source: value is null exactly when naReason is set.
const score = (id, source, at, n, value, naReason, details = {}, window = null) =>
  ({ id, at: at ?? null, value: naReason ? null : value, n, window, source, naReason: naReason ?? null, details });

/**
 * Test run from TAP text (`node --test --test-reporter=tap ... > run.tap`).
 * A pass rate is gameable three ways, and all three are n/a here, never a
 * shiny 100%: deleting tests (a baseline total is required, and the run
 * must reach it), skipping the suite (at least 10 tests must actually
 * execute and skips may not exceed a quarter of the run — 1 pass and 99
 * skips is not 1.0), and a truncated file (a TAP plan, when present, must
 * match the points seen). Only column-0 points count: indented subtests
 * are already inside their parent point, so counting both double-counts.
 * The baseline is caller-declared evidence, checked at independent review
 * against the previous run; this function cannot know it was honest.
 */
export function scoreTestRun(tapText, baseline = null, at = null) {
  let pass = 0, fail = 0, skip = 0, plan = null;
  for (const line of text(tapText).split('\n')) {
    const planned = /^1\.\.(\d+)\s*\r?$/.exec(line);
    if (planned) { plan = Number(planned[1]); continue; }
    const m = /^(not )?ok\b(.*)$/.exec(line); // no trim: indented = subtest
    if (!m) continue;
    if (/#\s*(SKIP|TODO)\b/i.test(m[2])) skip++;
    else if (m[1]) fail++;
    else pass++;
  }
  const total = pass + fail + skip;
  const details = { pass, fail, skip, total, plan, baselineTotal: baseline?.total ?? null };
  const na = (reason) => score('tests', 'tap', at, total, null, reason, details);
  if (!total) return na('no TAP test points in the input');
  if (plan !== null && plan !== total) return na(`TAP plan says ${plan} tests but ${total} points were seen: a truncated or spliced run is not a score`);
  if (!Number.isFinite(baseline?.total) || baseline.total <= 0) {
    return na('no baseline total: without the previous run to compare against, deleted tests would look like a perfect score');
  }
  if (total < baseline.total) return na(`total ${total} is below the baseline floor ${baseline.total}: tests were deleted or not run, so a pass rate would lie`);
  if (pass + fail < 10) return na(`only ${pass + fail} tests actually executed (floor 10): skip is not pass`);
  if (skip / total > 0.25) return na(`${skip} of ${total} tests skipped (over a quarter): the suite that ran is not the suite being claimed`);
  return score('tests', 'tap', at, total, round(pass / (pass + fail)), null, details);
}

const cardsOf = (backup) => {
  const raw = Array.isArray(backup) ? backup
    : backup?.cards ?? backup?.fsrs ?? backup?.vocabulary ?? backup?.items ?? backup;
  return (Array.isArray(raw) ? raw : Object.values(raw ?? {}))
    .filter((c) => c && typeof c === 'object' && Number.isFinite(c.reps));
};

/**
 * Scheduler snapshot proxy — deliberately NOT called retention. A snapshot
 * overwrites each review, and predicted retrievability from it is the
 * scheduler's own assumption restated. This reports lapse share on cards
 * with reps >= 2, solid share and due count, labelled as a proxy, until a
 * per-review event log exists (scoreReviewEvents is ready for it).
 */
export function scoreFsrsExport(backup, now = null, at = null) {
  const cards = cardsOf(backup);
  const seasoned = cards.filter((c) => c.reps >= 2);
  const reps = seasoned.reduce((a, c) => a + c.reps, 0);
  // A corrupt or hand-edited export (lapses past reps, negative lapses)
  // clamps per card, so the proxy can never leave 0..1.
  const lapses = seasoned.reduce((a, c) => a + Math.min(c.reps, Math.max(0, Number(c.lapses) || 0)), 0);
  const when = Number.isFinite(now) ? now : Date.parse(now ?? at ?? '');
  const details = {
    label: 'snapshot proxy, not retention', cards: cards.length, seasonedCards: seasoned.length,
    lapseRate: reps ? round(lapses / reps) : null,
    solidShare: seasoned.length ? round(seasoned.filter((c) => (Number(c.stability) || 0) >= 21).length / seasoned.length) : null,
    dueCount: Number.isFinite(when) ? cards.filter((c) => Number.isFinite(Date.parse(c.due ?? '')) && Date.parse(c.due) <= when).length : null,
  };
  if (seasoned.length < 30) {
    return score('spanish-snapshot-proxy', 'fsrs-export', at, seasoned.length, null,
      `only ${seasoned.length} cards with 2+ reps (floor 30), and a snapshot is a proxy even then`, details);
  }
  return score('spanish-snapshot-proxy', 'fsrs-export', at, seasoned.length, round(1 - lapses / reps), null, details);
}

/**
 * True retention, once per-review events exist: of cards reviewed when due,
 * the share recalled, against what the scheduler predicted. Learning-step
 * repeats (elapsed under a day) and fresh seeds are excluded, n=1 learner
 * is respected with a 30-review floor, and nothing here auto-tunes a
 * scheduler — a score informs a gated proposal, it never applies one.
 */
export function scoreReviewEvents(events = [], at = null) {
  // Elapsed AND due must both be recorded. An event with no elapsedDays
  // used to sail in as a due review, so 30 bare grades read as perfect
  // retention; unknown timing is excluded, never assumed due. Due is the
  // log's own flag, or a dueAt the review actually reached.
  const isDue = (e) => e.due === true
    || (Number.isFinite(Date.parse(e.dueAt ?? '')) && Number.isFinite(Date.parse(e.reviewedAt ?? ''))
      && Date.parse(e.reviewedAt) >= Date.parse(e.dueAt));
  const due = (Array.isArray(events) ? events : []).filter((e) => e && !e.learningStep && !e.seeded
    && Number.isFinite(e.elapsedDays) && e.elapsedDays >= 1 && isDue(e)
    && ['again', 'hard', 'good', 'easy'].includes(String(e.grade).toLowerCase()));
  const recalled = due.filter((e) => String(e.grade).toLowerCase() !== 'again').length;
  const predicted = due.filter((e) => Number.isFinite(e.predictedR));
  const details = {
    excluded: (Array.isArray(events) ? events : []).length - due.length,
    predictedR: predicted.length ? round(predicted.reduce((a, e) => a + Math.min(1, Math.max(0, e.predictedR)), 0) / predicted.length) : null,
  };
  if (due.length < 30) {
    return score('spanish-retention', 'review-events', at, due.length, null,
      `only ${due.length} due reviews (floor 30): one learner, slow and confounded, so no number yet`, details);
  }
  return score('spanish-retention', 'review-events', at, due.length, round(recalled / due.length), null, details);
}

/**
 * Ears verdicts, categorical forever. Only the resolved engine counts
 * (never the chosen one), a device-fallback hearing never counts for the
 * pack, the latest verdict per profile+engine+model hash wins, and the
 * value stays null: n=1 ears are the verdict, not a number to average.
 * No ASR or speaker-similarity substitute belongs here.
 */
export function scoreVoiceVerdicts(records = [], at = null) {
  const latest = new Map();
  let excluded = 0;
  for (const r of records ?? []) {
    // Allowlist, not a denylist: 'Device', 'system' or any future fallback
    // spelling must not count for the pack, and a verdict with no model
    // hash cannot say which model the ears heard.
    const engine = typeof r?.resolvedEngine === 'string' ? r.resolvedEngine.trim().toLowerCase() : '';
    if (!r?.profile || !['pocket', 'chatterbox'].includes(engine)
      || typeof r.modelHash !== 'string' || !r.modelHash.trim()
      || r.verdict === 'device-fallback-heard' || !['original', 'close', 'not-it'].includes(r.verdict)) {
      excluded++;
      continue;
    }
    const key = `${r.profile}\u0000${engine}\u0000${r.modelHash}`;
    if (!latest.has(key) || String(r.at ?? '') >= String(latest.get(key).at ?? '')) latest.set(key, { ...r, resolvedEngine: engine });
  }
  const verdicts = [...latest.values()].map((r) => ({
    profile: r.profile, resolvedEngine: r.resolvedEngine, modelHash: r.modelHash ?? null,
    appVersion: r.appVersion ?? null, verdict: r.verdict, at: r.at ?? null,
  }));
  return score('voice-ears', 'user-verdicts', at, verdicts.length, null,
    verdicts.length ? 'categorical ears verdicts are never averaged into a score'
      : 'no pack-engine ears verdict recorded yet',
    { verdicts, excludedDeviceOrInvalid: excluded });
}

const words = (v) => text(v).toLowerCase().split(/\s+/).filter(Boolean);

/**
 * Draft decisions: acceptance rate (floor 10) plus how much accepted text
 * survives to the user's later final, when that is known. Correction
 * distance alone is a bad objective — a do-nothing revision has distance
 * zero and "wins" — so identical proposals are excluded and the word edit
 * ratio is a descriptor in details, never the value.
 */
export function scoreDraftDecisions(records = [], at = null) {
  const real = (records ?? []).filter((r) => ['accepted', 'kept-original', 'accepted-then-edited'].includes(r?.decision)
    && text(r.original) && text(r.proposed) && !sameText(r.original, r.proposed));
  const accepted = real.filter((r) => r.decision !== 'kept-original');
  const survivals = accepted.filter((r) => text(r.final)).map((r) => {
    const kept = new Set(words(r.final));
    const offered = words(r.proposed);
    return offered.length ? offered.filter((w) => kept.has(w)).length / offered.length : 0;
  });
  const details = {
    accepted: accepted.length, keptOriginal: real.length - accepted.length,
    excludedDoNothingOrReview: (records ?? []).length - real.length,
    acceptedTextRetention: survivals.length ? round(survivals.reduce((a, b) => a + b, 0) / survivals.length) : null,
    retentionN: survivals.length,
  };
  if (real.length < 10) {
    return score('draft-acceptance', 'draft-decisions', at, real.length, null,
      `only ${real.length} real draft decisions (floor 10)`, details);
  }
  return score('draft-acceptance', 'draft-decisions', at, real.length, round(accepted.length / real.length), null, details);
}

/**
 * Operational score from run traces (names and timings only, by trace
 * design): finished runs, failure and unresolved rates, mean latency.
 * This says whether runs complete, never whether answers were right —
 * correctness needs cases, which is the top half of this file.
 */
export function scoreTraces(lines = [], at = null) {
  const runs = new Map();
  for (const line of lines ?? []) {
    let entry = line;
    if (typeof line === 'string') { try { entry = JSON.parse(line); } catch { continue; } }
    if (entry?.event !== 'trace' || typeof entry.run_id !== 'string') continue;
    const run = runs.get(entry.run_id) ?? { ms: 0, verdict: null, unresolved: 0 };
    if (Number.isFinite(entry.ms)) run.ms += entry.ms;
    if (entry.span === 'verdict') {
      run.verdict = entry.verdict ?? null;
      run.unresolved = Array.isArray(entry.unresolved) ? entry.unresolved.length : Number(entry.unresolved) || 0;
    }
    runs.set(entry.run_id, run);
  }
  // Only 'answered' is a completion. Every other verdict the loop can
  // emit (kevo-tool-loop KevoLoopVerdict), any verdict this code does not
  // know, and a run that never finished all stay in the denominator as
  // not-answered: unknown is not success, and cancelled-plus-unfinished
  // used to read 1.0. Cancelled alone leaves the denominator, because
  // the user stopping a run is not the run failing; it is still counted.
  const all = [...runs.values()];
  const cancelled = all.filter((r) => r.verdict === 'cancelled').length;
  const judged = all.filter((r) => r.verdict !== 'cancelled');
  const answered = judged.filter((r) => r.verdict === 'answered').length;
  const KNOWN = ['answered', 'exhausted', 'repeat-stopped', 'blocked', 'time-capped', 'cancelled', 'model-failed'];
  const details = {
    runs: runs.size, answered, cancelled,
    unfinished: all.filter((r) => !r.verdict).length,
    unknownVerdicts: all.filter((r) => r.verdict && !KNOWN.includes(r.verdict)).length,
    verdicts: Object.fromEntries([...new Set(all.map((r) => r.verdict).filter(Boolean))]
      .map((v) => [v, all.filter((r) => r.verdict === v).length])),
    unresolvedRuns: all.filter((r) => r.unresolved > 0).length,
    meanMs: judged.length ? Math.round(judged.reduce((a, r) => a + r.ms, 0) / judged.length) : null,
    label: 'operational completion only, not correctness',
  };
  if (!judged.length) return score('trace-completion', 'run-traces', at, 0, null, 'no trace runs to judge yet (none seen, or every run was cancelled)', details);
  return score('trace-completion', 'run-traces', at, judged.length, round(answered / judged.length), null, details);
}
