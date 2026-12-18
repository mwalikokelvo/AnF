// Eval-gated self-improvement + memory hygiene (original, dependency-free).
//
// Why plain ESM and not TypeScript: the `.learn` promotion path has no
// runtime caller in the app today (it is documents + a pull request), so
// the gate must run as `node scripts/eval-gate.mjs <input.json>` with no
// build step, on any Node the repo already uses. The app can import this
// same file later; nothing here touches storage, the network, or a model.
//
// The rule this file enforces: a change to memory, a skill, code, or a
// model is never kept on the proposer's say-so. The candidate and the
// incumbent are both run in shadow on the same frozen cases, graded by
// deterministic checks that the proposer did not grade, and the candidate
// is kept only when it is better on the cases it targets and no worse on
// every guard case. A missing grader, a skipped judge, or a missing output
// is BLOCKED, never a pass. Passing this gate is still not promotion:
// the existing `.learn` rule (evidence + branch/PR + green CI +
// independent review) applies on top of the trace this returns.

export const SURFACES = ['memory', 'skill', 'code', 'model'];

// ---------------------------------------------------------------- digest

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value).sort().map((k) => [k, canonical(value[k])]),
    );
  }
  return value;
}

/**
 * Stable digest of a frozen case set (FNV-1a, 64-bit, over canonical JSON
 * sorted by case id). Not a security hash: its job is to make "the cases
 * changed after they were frozen" visible in the trace, cheaply and with
 * no platform crypto. Freeze the cases, record this digest with them, and
 * the gate blocks if the set handed back does not match.
 */
export function digestCases(cases) {
  const sorted = [...(cases ?? [])].sort((a, b) =>
    String(a?.id ?? '').localeCompare(String(b?.id ?? '')));
  return digestText(JSON.stringify(canonical(sorted)));
}

/** Same FNV-1a digest over one exact text: a skill approval names this. */
export function digestText(value) {
  const text = String(value ?? '');
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < text.length; i++) {
    hash ^= BigInt(text.charCodeAt(i) & 0xff);
    hash = (hash * prime) & mask;
    hash ^= BigInt(text.charCodeAt(i) >> 8);
    hash = (hash * prime) & mask;
  }
  return `fnv1a64:${hash.toString(16).padStart(16, '0')}`;
}

/**
 * What a proposer may see while drafting a change: the visible cases in
 * full, and only the *count* of held-out cases. Held-out prompts and
 * expectations never leave through this function, so a candidate cannot
 * be tuned to them and then "pass" them.
 */
export function proposerView(cases) {
  const all = cases ?? [];
  return {
    cases: all.filter((c) => !c.heldOut).map((c) => ({ ...c })),
    heldOutCount: all.filter((c) => c.heldOut).length,
  };
}

// ---------------------------------------------------------------- gate

function checksOf(testCase) {
  const checks = [];
  if (typeof testCase.exact === 'string') checks.push({ kind: 'exact', value: testCase.exact });
  for (const value of Array.isArray(testCase.mustInclude) ? testCase.mustInclude : []) checks.push({ kind: 'includes', value });
  for (const value of Array.isArray(testCase.mustNotInclude) ? testCase.mustNotInclude : []) checks.push({ kind: 'excludes', value });
  return checks;
}

function scoreOutput(testCase, output) {
  const checks = checksOf(testCase);
  const text = String(output);
  const lower = text.toLowerCase();
  const results = checks.map((check) => {
    const needle = String(check.value).toLowerCase();
    const pass = check.kind === 'exact'
      ? text.trim() === String(check.value).trim()
      : check.kind === 'includes'
        ? lower.includes(needle)
        : !lower.includes(needle);
    return { ...check, pass };
  });
  return {
    score: checks.length ? results.filter((r) => r.pass).length / checks.length : 0,
    results,
  };
}

const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
const round = (n) => Math.round(n * 1e6) / 1e6;

/**
 * Grade one shadow run and decide keep / revert / no-gain / blocked.
 *
 * Input (all plain JSON, so a run captured anywhere can be re-graded):
 * {
 *   at,                                   // caller-supplied timestamp
 *   proposal: { id, surface, proposerId, proposerFamily?, seenCaseIds?,
 *               kind (memory: 'fact'|'lesson', required), authorKind?, candidateText?, sourceCaseIds?,
 *               humanSource?: { pinned, revision }, humanApproval?: { textHash, by, at } },
 *               // skill/lesson only: see the authorship gate below
 *   frozenDigest,                         // digestCases(cases) at freeze time
 *   cases: [{ id, split: 'target'|'guard', heldOut?, prompt?,
 *             mustInclude?, mustNotInclude?, exact?, na?, naReason? }],
 *   run: { mode: 'shadow', incumbent: {caseId: output}, candidate: {...} },
 *   grader: { id, kind: 'deterministic', family? },
 *   judge?: { required, status: 'done'|'skipped'|'unavailable', id?,
 *             family?, incumbentScore?, candidateScore?, reason? },
 * }
 *
 * Nothing is mutated here. `resolvePromotion` turns the verdict into the
 * state a caller should store, and even that keeps the incumbent until an
 * independent review is recorded.
 */
export function evaluatePromotion(input = {}) {
  const { proposal = {}, run = {}, grader, judge } = input;
  const cases = Array.isArray(input.cases) ? input.cases : [];
  const blockers = [];
  const digest = digestCases(cases);
  const trace = {
    proposalId: proposal.id ?? null,
    surface: proposal.surface ?? null,
    proposerId: proposal.proposerId ?? null,
    graderId: grader?.id ?? null,
    at: input.at ?? null,
    digest,
    cases: [],
    scores: null,
  };
  const finish = (verdict, reasons) => ({
    verdict,
    incumbentKept: verdict !== 'keep',
    quarantined: verdict === 'revert',
    reasons,
    blockers,
    nextStep: verdict === 'keep'
      ? 'independent review + branch/PR + green CI; this trace alone merges and ships nothing'
      : verdict === 'blocked'
        ? 'fix the blockers and re-run in shadow; a blocked gate is not a pass'
        : 'incumbent stays; candidate is not promoted',
    trace,
  });

  if (!proposal.id) blockers.push('proposal.id is missing');
  if (!SURFACES.includes(proposal.surface)) {
    blockers.push(`proposal.surface must be one of ${SURFACES.join(', ')}`);
  }
  if (!proposal.proposerId) blockers.push('proposal.proposerId is missing');

  // The grader is never the proposer, and a judge is never the proposer
  // or the proposer's own model family.
  if (!grader?.id) blockers.push('grader is missing: ungraded is blocked, not passed');
  else if (grader.id === proposal.proposerId) blockers.push('self-grading refused: grader is the proposer');
  if (grader && grader.kind !== 'deterministic') {
    blockers.push('grader.kind must be "deterministic"; a model judge goes in `judge`, on top of the checks');
  }
  if (judge?.required && judge.status !== 'done') {
    blockers.push(
      `judge was required but ${judge.status ?? 'not run'}${judge.reason ? ` (${judge.reason})` : ''}: ` +
      'a missing key or skipped judge blocks, it never passes',
    );
  }
  if (judge?.status === 'done') {
    if (!judge.id) blockers.push('judge ran but is not named');
    if (judge.id && judge.id === proposal.proposerId) blockers.push('self-grading refused: judge is the proposer');
    if (judge.family && proposal.proposerFamily && judge.family === proposal.proposerFamily) {
      blockers.push('judge is the proposer\'s own model family');
    }
    if (!Number.isFinite(judge.incumbentScore) || !Number.isFinite(judge.candidateScore)) {
      blockers.push('judge ran but did not score both incumbent and candidate');
    }
  }


  // Skill / lesson authorship, surface-scoped: code and model proposals,
  // and ordinary memory facts, are unchanged. Evidence (SkillsBench,
  // arXiv:2602.12670): curated skills helped (+16.2pp), skills an agent
  // wrote cold, before the task, hurt (-1.3pp). That refutes cold
  // self-authoring, not drafting from real failed traces — so the gate is
  // not "a human types it" but "nothing from nothing": grounded in real
  // correction cases or a pinned human source, eval on held-out cases, and
  // a declared approval of the exact text, batched. This does not overturn
  // AGENTS.md section 14 (Skill Creator by default): that is a standing
  // rule and needs the user's word. It only refuses to promote a
  // skill/lesson through THIS gate without authorship evidence.
  //
  // Honest limit, stated in the trace and not dressed up: this gate reads
  // plain JSON with an FNV digest, so authorKind and humanApproval are
  // SELF-DECLARED evidence. Nothing here can prove a human typed or tapped
  // anything — a proposer can compute the hash itself. So a declared
  // author buys nothing (grounding is required of every authorKind, human
  // included), every field a reviewer needs is required and shape-checked,
  // and verifying the declaration against the real tap, source and history
  // is explicitly the independent review's job before any keep is acted on.
  if (proposal.surface === 'memory' && !['fact', 'lesson'].includes(proposal.kind)) {
    blockers.push('proposal.kind must be "fact" or "lesson" for a memory proposal: an omitted kind must not slip a lesson past the authorship gate');
  }
  if (proposal.surface === 'skill' || (proposal.surface === 'memory' && proposal.kind === 'lesson')) {
    const authors = ['human', 'agent', 'vendored-pinned'];
    if (!authors.includes(proposal.authorKind)) {
      blockers.push(`proposal.authorKind must declare one of ${authors.join(', ')} for a skill/lesson: unrecorded authorship is blocked, not assumed human`);
    }
    const candidateText = typeof proposal.candidateText === 'string' ? proposal.candidateText : '';
    if (!candidateText.trim()) blockers.push('proposal.candidateText is missing: an approval cannot name text nobody recorded');
    const sourceIds = Array.isArray(proposal.sourceCaseIds) ? proposal.sourceCaseIds : null;
    if (proposal.sourceCaseIds !== undefined && (!sourceIds || sourceIds.some((id) => typeof id !== 'string'))) {
      blockers.push('proposal.sourceCaseIds must be an array of case id strings');
    }
    // A pin is a locator plus an immutable revision; "x" pins nothing.
    const locator = typeof proposal.humanSource?.pinned === 'string' ? proposal.humanSource.pinned.trim() : '';
    const revision = typeof proposal.humanSource?.revision === 'string' ? proposal.humanSource.revision.trim() : '';
    const pinned = locator.length >= 8 && !/\s/.test(locator)
      && /^(?:[0-9a-f]{7,64}|sha256:[0-9a-f]{16,64}|v?\d+\.\d+(?:\.\d+)?)$/i.test(revision);
    if (proposal.humanSource && !pinned) {
      blockers.push('humanSource needs pinned (a real locator, no spaces) and revision (a commit/content hash or version): an unpinned label is not provenance');
    }
    if (!(sourceIds ?? []).length && !pinned) {
      blockers.push('skill/lesson from nothing: every declared author needs sourceCaseIds (real correction cases) or a pinned humanSource, so declaring "human" buys no exemption');
    }
    if (proposal.authorKind === 'vendored-pinned' && !pinned) {
      blockers.push('vendored-pinned without a pinned humanSource and revision: an unpinned copy is not provenance');
    }
    for (const id of sourceIds ?? []) {
      const found = cases.find((c) => c.id === id);
      if (!found) blockers.push(`sourceCaseIds names ${id}, which is not in the frozen cases`);
      else if (found.heldOut) blockers.push(`sourceCaseIds names held-out case ${id}: grounding in it means it was seen`);
    }
    // Unambiguous placeholders only. Bare TODO (a skill about handling
    // TODO lists is real) and stock phrases like "follow best practices"
    // are not markers: they false-positive on honest text and any scaffold
    // evades them by rewording. This catches an unfilled template; judging
    // whether filled text says anything is the review's job, not a regex.
    const PLACEHOLDERS = [
      /^\s*(?:#+\s*)?TODO\s*[:\-]?\s*$/m, /\bTODO:\s*(write|fill|describe|add|complete)\b/i,
      /lorem ipsum/i, /<skill[ -]?name>/i, /\[describe[^\]]*\]/i, /\{\{[^}]+\}\}/,
      /replace this (text|section|template|placeholder)/i, /your (skill|instructions) here/i,
    ];
    if (candidateText && PLACEHOLDERS.some((p) => p.test(candidateText))) {
      blockers.push('candidate text carries unfilled-template placeholders: a template is not a skill');
    }
    const approval = proposal.humanApproval ?? {};
    if (!approval.textHash) {
      blockers.push('humanApproval is missing: the user taps the exact skill/lesson text (batched, never a drip) before it can be kept');
    } else {
      if (candidateText && approval.textHash !== digestText(candidateText)) {
        blockers.push('humanApproval.textHash does not match candidateText: the text changed after the declared tap');
      }
      if (typeof approval.by !== 'string' || !approval.by.trim()) {
        blockers.push('humanApproval.by is missing: a declared tap must name who tapped, for the reviewer to check');
      } else if (approval.by === proposal.proposerId) {
        blockers.push('humanApproval.by is the proposer: self-approval is not a human tap');
      }
      if (!Number.isFinite(Date.parse(approval.at ?? ''))) {
        blockers.push('humanApproval.at must be a real timestamp: an undated tap cannot be checked');
      } else if (Number.isFinite(Date.parse(input.at ?? '')) && Date.parse(approval.at) > Date.parse(input.at)) {
        blockers.push('humanApproval.at is after this run: a future tap approved nothing');
      }
    }
    trace.authorship = {
      declaredAuthorKind: proposal.authorKind ?? null,
      declaredApprovalBy: approval.by ?? null,
      declaredApprovalAt: approval.at ?? null,
      sourceCaseIds: sourceIds ?? [],
      pinnedSource: pinned ? { pinned: locator, revision } : null,
      verification: 'self-declared, NOT verified by this gate: independent review must check the author, the tap and the source against real history before acting on a keep',
    };
    // Authorship is never a pass: human and vendored skills still run the
    // same frozen cases below, because even curated skills made some
    // tasks worse in the study above.
  }

  // Frozen means frozen, shadow means shadow, held-out means unseen.
  if (!input.frozenDigest) blockers.push('frozenDigest is missing: cases were never frozen');
  else if (input.frozenDigest !== digest) blockers.push('cases do not match frozenDigest: the set changed after freezing');
  if (run.mode !== 'shadow') blockers.push('run.mode must be "shadow": a candidate is measured before it serves anyone');
  const ids = cases.map((c) => c.id);
  if (new Set(ids).size !== ids.length) blockers.push('duplicate case ids');
  const seen = new Set(Array.isArray(proposal.seenCaseIds) ? proposal.seenCaseIds : []);
  if (proposal.seenCaseIds !== undefined && !Array.isArray(proposal.seenCaseIds)) blockers.push('proposal.seenCaseIds must be an array of case ids');
  const leaked = cases.filter((c) => c.heldOut && seen.has(c.id)).map((c) => c.id);
  if (leaked.length) blockers.push(`proposer had seen held-out cases: ${leaked.join(', ')}`);
  if (!cases.some((c) => c.heldOut)) blockers.push('no held-out case: every case was available to tune against');

  // n/a is allowed, with a reason, and stays in the trace.
  const applicable = [];
  for (const testCase of cases) {
    if (testCase.na || testCase.naReason) {
      if (!String(testCase.naReason ?? '').trim()) {
        blockers.push(`case ${testCase.id} is n/a without a reason`);
      } else {
        trace.cases.push({ id: testCase.id, split: testCase.split, heldOut: Boolean(testCase.heldOut), status: 'n/a', reason: testCase.naReason });
      }
      continue;
    }
    applicable.push(testCase);
  }
  const targets = applicable.filter((c) => c.split === 'target');
  const guards = applicable.filter((c) => c.split === 'guard');
  if (!targets.length) blockers.push('no applicable target case: nothing the change is for');
  if (!guards.length) blockers.push('no applicable guard case: "no worse" cannot be shown');
  for (const testCase of applicable) {
    if (!['target', 'guard'].includes(testCase.split)) blockers.push(`case ${testCase.id} has no target/guard split`);
    if (!checksOf(testCase).length) blockers.push(`case ${testCase.id} has no deterministic check`);
    for (const side of ['incumbent', 'candidate']) {
      if (typeof run[side]?.[testCase.id] !== 'string') {
        blockers.push(`case ${testCase.id} has no ${side} output: a missing run is blocked, not skipped`);
      }
    }
  }
  if (blockers.length) return finish('blocked', [...blockers]);

  const scored = applicable.map((testCase) => {
    const incumbent = scoreOutput(testCase, run.incumbent[testCase.id]);
    const candidate = scoreOutput(testCase, run.candidate[testCase.id]);
    const entry = {
      id: testCase.id,
      split: testCase.split,
      heldOut: Boolean(testCase.heldOut),
      status: 'graded',
      incumbent: round(incumbent.score),
      candidate: round(candidate.score),
      failedChecks: candidate.results.filter((r) => !r.pass).map((r) => `${r.kind}: ${r.value}`),
    };
    trace.cases.push(entry);
    return entry;
  });
  const of = (split, side) => round(mean(scored.filter((c) => c.split === split).map((c) => c[side])));
  trace.scores = {
    target: { incumbent: of('target', 'incumbent'), candidate: of('target', 'candidate') },
    guard: { incumbent: of('guard', 'incumbent'), candidate: of('guard', 'candidate') },
    overall: {
      incumbent: round(mean(scored.map((c) => c.incumbent))),
      candidate: round(mean(scored.map((c) => c.candidate))),
    },
    judge: judge?.status === 'done'
      ? { id: judge.id, incumbent: judge.incumbentScore, candidate: judge.candidateScore }
      : null,
  };

  // No averaging away a regression: one guard case worse is worse.
  const regressed = scored.filter((c) => c.split === 'guard' && c.candidate < c.incumbent);
  if (regressed.length) {
    return finish('revert', regressed.map((c) =>
      `guard case ${c.id} regressed ${c.incumbent} -> ${c.candidate}`));
  }
  if (trace.scores.target.candidate < trace.scores.target.incumbent) {
    return finish('revert', [
      `target cases got worse ${trace.scores.target.incumbent} -> ${trace.scores.target.candidate}`,
    ]);
  }
  if (trace.scores.judge && trace.scores.judge.candidate < trace.scores.judge.incumbent) {
    return finish('revert', [
      `independent judge scored the candidate worse ${trace.scores.judge.incumbent} -> ${trace.scores.judge.candidate}`,
    ]);
  }
  if (trace.scores.target.candidate === trace.scores.target.incumbent) {
    return finish('no-gain', ['no target case improved: churn is not self-improvement']);
  }
  return finish('keep', [
    `target ${trace.scores.target.incumbent} -> ${trace.scores.target.candidate}, ` +
    'no guard case worse, graded by someone other than the proposer',
  ]);
}

/**
 * The state a caller should store after a verdict. Revert, no-gain and
 * blocked all leave the incumbent current and put the candidate in
 * quarantine with its reasons; even a keep stays pending until an
 * independent review is recorded, because the gate measures, it does not
 * approve its own result.
 */
export function resolvePromotion({ incumbent, candidate, decision, independentlyReviewed = false, quarantined = [] } = {}) {
  if (decision?.verdict === 'keep' && independentlyReviewed) {
    return { current: candidate, pending: null, quarantined };
  }
  if (decision?.verdict === 'keep') {
    return { current: incumbent, pending: candidate, quarantined };
  }
  return {
    current: incumbent,
    pending: null,
    quarantined: [...quarantined, { candidate, verdict: decision?.verdict ?? 'blocked', reasons: decision?.reasons ?? ['no decision'] }],
  };
}

// ---------------------------------------------------------------- memory

const STOPWORDS = new Set(
  'the a an and or of to in on at for with is are was were be been user users ' +
  'that this it its as by from has have had will would can could should i you he she they we my your his her their our me him them us'.split(' '),
);

function significantTokens(text) {
  return new Set(
    String(text).toLowerCase().replace(/[^a-z0-9.%]+/g, ' ').split(' ')
      .map((token) => token.replace(/^\.+|\.+$/g, ''))
      .filter((token) => token && !STOPWORDS.has(token)),
  );
}

const subsetOf = (tokens, pool) => tokens.size > 0 && [...tokens].every((t) => pool.has(t));

// Narrow on purpose: these name the machinery, not the user's life. A fact
// about a bank balance or a slow train must survive; a fact about token
// counts or a rate limit is operational weather, not memory.
const OPS_STATE = [
  /\b429\b/, /rate[- ]?limit/i, /\btokens?\b.*\b(used|left|remaining|count|usage)\b/i,
  /\b(api|provider|model) (credits?|balance|quota)\b/i, /\bcredits? (left|remaining|ran out)\b/i,
  /\btool (call )?(failed|error|timed out)\b/i, /\bcontext window\b/i,
  /\bcache (hit|miss)\b/i, /\blatency\b.*\bms\b/i, /\bstack trace\b/i,
];
const MEMORY_CHATTER = [
  /\bi (do not|don't|cannot|can't) remember\b/i, /\bno memory of\b/i,
  /\bmemory (contains|holds|does not|doesn't|has no|is empty)\b/i,
  /\bnot in (my |the )?memory\b/i, /\bno record of\b/i, /\bnothing (saved|stored|remembered)\b/i,
];
const CREDENTIAL_LIKE = [
  /\b(api[_ -]?key|access[_ -]?token|secret|password|passwd)\b\s*[:=]\s*\S+/i,
  /\b(sk|ghp|gho|github_pat|xox[baprs])[-_][A-Za-z0-9_-]{8,}/,
  /\bBearer\s+[A-Za-z0-9._-]{12,}/,
];

/** The veto shapes above, for eval capture: credential-like text never freezes. */
export function credentialLike(value) {
  return CREDENTIAL_LIKE.some((p) => p.test(String(value ?? '')));
}

/**
 * Deterministic vetoes over memory candidates a model proposed. The model
 * proposes; code decides what may become durable. Every refusal carries
 * its reason, so a consolidation run can be audited instead of trusted.
 *
 * candidates: [{ text, source: 'user'|'assistant'|'tool'|'external'|
 *                'injection-suspect'|'unknown', userConfirmed? }]
 * options: { knownFacts?, reportText?, isReportTurn?, maxReportFacts? }
 *
 * - Credential-like text is quarantined redacted, confirmed or not.
 * - Only what the user said becomes memory by default: assistant text is
 *   vetoed, and tool/external/injection-suspect/unknown text is
 *   quarantined until the user confirms it, so a page or a tool result
 *   cannot plant a durable fact by being read.
 * - Operational state and memory-about-memory chatter are vetoed.
 * - A candidate whose significant words are all already known restates
 *   memory (recall turns re-saving copies) and is vetoed; one new word
 *   is enough to keep it.
 * - A report turn keeps at most `maxReportFacts` (default 2) and nothing
 *   the report itself already covers.
 * - `userConfirmed` is the user's explicit word and wins over the content
 *   vetoes, never over the credential one.
 */
export function vetoMemoryCandidates(candidates = [], options = {}) {
  const { knownFacts = [], reportText = '', isReportTurn = false, maxReportFacts = 2 } = options;
  const known = new Set(knownFacts.flatMap((fact) => [...significantTokens(fact)]));
  const report = significantTokens(reportText);
  const kept = [];
  const vetoed = [];
  const quarantined = [];

  for (const candidate of candidates) {
    const text = String(candidate?.text ?? '').trim();
    const source = candidate?.source ?? 'unknown';
    const refuse = (list, reason, shown = text) => list.push({ text: shown, source, reason });

    if (!text) { refuse(vetoed, 'empty'); continue; }
    if (CREDENTIAL_LIKE.some((p) => p.test(text))) {
      refuse(quarantined, 'credential-like text never becomes memory', '[redacted credential-like text]');
      continue;
    }
    if (!candidate.userConfirmed) {
      if (source === 'assistant') { refuse(vetoed, 'assistant text is not something the user said'); continue; }
      if (source !== 'user') {
        refuse(quarantined, `${source} content needs the user's confirmation before it is durable`);
        continue;
      }
      if (OPS_STATE.some((p) => p.test(text))) { refuse(vetoed, 'operational state, not a durable fact'); continue; }
      if (MEMORY_CHATTER.some((p) => p.test(text))) { refuse(vetoed, 'chatter about what memory holds'); continue; }
    }
    const tokens = significantTokens(text);
    if (subsetOf(tokens, known)) { refuse(vetoed, 'restates what is already known'); continue; }
    if (isReportTurn && !candidate.userConfirmed) {
      if (subsetOf(tokens, report)) { refuse(vetoed, 'the report itself already covers this'); continue; }
      if (kept.length >= maxReportFacts) { refuse(vetoed, `report turn keeps at most ${maxReportFacts} facts`); continue; }
    }
    kept.push({ text, source });
    for (const token of tokens) known.add(token); // a batch cannot duplicate itself
  }
  return { kept, vetoed, quarantined };
}

// ---------------------------------------------------------------- turns

const numbersIn = (text) =>
  [...String(text).matchAll(/\d[\d,]*(?:\.\d+)?%?/g)].map((m) => m[0].replace(/,/g, ''));

/**
 * Deterministic post-hoc checks on one finished turn. These never block
 * or rewrite a reply; they are evidence for a later report and for eval
 * cases, and each check is pass, fail, or n/a with the reason it could
 * not run. Grounded numbers is strict on purpose (every number in the
 * reply must appear in a source): a percentage threshold would let one
 * invented figure hide among nine copied ones, and the failing list
 * names the figure so a human can judge it in seconds.
 */
export function checkTurn({ reply = '', sources = [], errors = [], elapsedMs, budgetMs } = {}) {
  const checks = [];
  const add = (name, status, reason) => checks.push({ name, status, reason });

  add('non-empty', String(reply).trim() ? 'pass' : 'fail',
    String(reply).trim() ? 'reply has text' : 'reply is empty');

  const replyNumbers = [...new Set(numbersIn(reply))];
  if (!replyNumbers.length) {
    add('grounded-numbers', 'n/a', 'the reply contains no numbers');
  } else {
    const sourced = new Set(sources.flatMap(numbersIn));
    const ungrounded = replyNumbers.filter((n) => !sourced.has(n));
    add('grounded-numbers', ungrounded.length ? 'fail' : 'pass',
      ungrounded.length
        ? `numbers in no source: ${ungrounded.join(', ')}`
        : 'every number in the reply appears in a source');
  }

  if (!errors.length) {
    add('errors-handled', 'n/a', 'no tool or run error this turn');
  } else {
    const admitted = /\b(could not|couldn't|failed|failure|error|unable|did not work|didn't work|not able|went wrong)\b/i.test(reply);
    add('errors-handled', admitted ? 'pass' : 'fail',
      admitted ? 'the reply admits the failure' : `${errors.length} error(s) happened and the reply never says so`);
  }

  if (!Number.isFinite(elapsedMs) || !Number.isFinite(budgetMs)) {
    add('under-budget', 'n/a', 'elapsed time or budget was not measured');
  } else {
    add('under-budget', elapsedMs <= budgetMs ? 'pass' : 'fail',
      `${elapsedMs} ms against a ${budgetMs} ms budget`);
  }
  return { ok: checks.every((c) => c.status !== 'fail'), checks };
}
