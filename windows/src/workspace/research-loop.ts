/**
 * Research loop (original): hypothesis → experiment plan → score →
 * evolve-next, under an iteration cap and a budget cap, with a trace
 * receipt. Off by default. AnF never executes an experiment and never
 * calls a cloud service: the user runs anything themselves, outside
 * AnF, and records the score and cost here by hand. "Evolve next" is a
 * deterministic suggestion from the recorded scores, not a model call,
 * and it only drafts the next hypothesis for the user to edit.
 */

export const RESEARCH_LOOP_LIMITS =
  'Off by default. AnF does not run experiments, code, or cloud calls here — ' +
  'you run anything yourself, outside AnF, and record the score and cost by hand. ' +
  'The loop stops at your iteration cap or budget cap, whichever comes first. ' +
  '"Evolve next" only drafts a suggestion from your recorded scores; nothing starts on its own.';

export interface Iteration {
  n: number;
  hypothesis: string;
  experiment: string; // the plan, as written by the user — never executed here
  score: number; // 0–100, recorded by the user after their own run
  costUnits: number; // integer budget units the user says it cost
}

export type StopReason = 'off' | 'iteration-cap' | 'budget-cap' | 'user-stopped' | null;

export interface LoopState {
  enabled: boolean;
  maxIterations: number;
  budgetUnits: number;
  spentUnits: number;
  iterations: Iteration[];
  stopped: StopReason;
}

export function initialLoop(): LoopState {
  return { enabled: false, maxIterations: 0, budgetUnits: 0, spentUnits: 0, iterations: [], stopped: 'off' };
}

const intIn = (v: number, lo: number, hi: number) =>
  Number.isInteger(v) && v >= lo && v <= hi;

/** Turn on with explicit caps. Caps are required — no uncapped loop. */
export function enableLoop(
  state: LoopState, maxIterations: number, budgetUnits: number,
): { ok: boolean; state: LoopState; reason: string } {
  if (!intIn(maxIterations, 1, 20)) {
    return { ok: false, state, reason: 'Iteration cap must be a whole number from 1 to 20.' };
  }
  if (!intIn(budgetUnits, 1, 100000)) {
    return { ok: false, state, reason: 'Budget cap must be a whole number of units, at least 1.' };
  }
  // Re-enabling keeps the trace; caps can only be set before the first
  // iteration or raised by an explicit new enable, never silently.
  return {
    ok: true,
    state: { ...state, enabled: true, maxIterations, budgetUnits, stopped: null },
    reason: `On. Caps: ${maxIterations} iterations, ${budgetUnits} budget units. Nothing runs by itself.`,
  };
}

export function stopLoop(state: LoopState): LoopState {
  return { ...state, enabled: false, stopped: 'user-stopped' };
}

export function remainingUnits(state: LoopState): number {
  return Math.max(0, state.budgetUnits - state.spentUnits);
}

export function bestIteration(state: LoopState): Iteration | null {
  let best: Iteration | null = null;
  for (const it of state.iterations) if (!best || it.score > best.score) best = it;
  return best;
}

/**
 * Record one manually-run iteration. Refuses when off, when the
 * iteration cap is already reached, or when the cost would pass the
 * budget cap — in the last two cases the loop stops and says why,
 * instead of quietly overspending.
 */
export function recordIteration(
  state: LoopState,
  input: { hypothesis: string; experiment: string; score: number; costUnits: number },
): { ok: boolean; state: LoopState; reason: string } {
  if (!state.enabled) {
    return { ok: false, state, reason: 'Research loop is off (default). Turn it on with caps first.' };
  }
  const hypothesis = input.hypothesis.trim();
  const experiment = input.experiment.trim();
  if (!hypothesis) return { ok: false, state, reason: 'Write the hypothesis first.' };
  if (!experiment) return { ok: false, state, reason: 'Write the experiment plan first (you run it yourself, outside AnF).' };
  if (!Number.isFinite(input.score) || input.score < 0 || input.score > 100) {
    return { ok: false, state, reason: 'Score must be between 0 and 100, as you measured it.' };
  }
  if (!intIn(input.costUnits, 1, 100000)) {
    return { ok: false, state, reason: 'Cost must be a whole number of budget units, at least 1.' };
  }
  if (state.iterations.length >= state.maxIterations) {
    const stopped = { ...state, enabled: false, stopped: 'iteration-cap' as StopReason };
    return { ok: false, state: stopped, reason: `Iteration cap reached (${state.maxIterations}). Loop stopped; trace kept.` };
  }
  if (state.spentUnits + input.costUnits > state.budgetUnits) {
    const stopped = { ...state, enabled: false, stopped: 'budget-cap' as StopReason };
    return {
      ok: false, state: stopped,
      reason: `That cost (${input.costUnits}) would pass the budget cap (${remainingUnits(state)} of ${state.budgetUnits} left). Loop stopped; nothing recorded, nothing overspent.`,
    };
  }
  const it: Iteration = {
    n: state.iterations.length + 1, hypothesis, experiment,
    score: input.score, costUnits: input.costUnits,
  };
  const next: LoopState = {
    ...state,
    iterations: [...state.iterations, it],
    spentUnits: state.spentUnits + input.costUnits,
  };
  const atCap = next.iterations.length >= next.maxIterations;
  const budgetDone = remainingUnits(next) === 0;
  if (atCap || budgetDone) {
    next.enabled = false;
    next.stopped = atCap ? 'iteration-cap' : 'budget-cap';
  }
  return {
    ok: true, state: next,
    reason: `Recorded iteration ${it.n} (score ${it.score}, cost ${it.costUnits}).` +
      (next.stopped ? ` Loop stopped: ${next.stopped}.` : ` ${remainingUnits(next)} budget units and ${next.maxIterations - next.iterations.length} iterations left.`),
  };
}

export type EvolveKind = 'start' | 'keep' | 'refine' | 'pivot' | 'done';

export interface EvolveSuggestion {
  kind: EvolveKind;
  draft: string; // next hypothesis draft for the user to edit — never auto-run
  why: string;
}

/**
 * Deterministic evolve-next from recorded scores only:
 * improving → keep the direction and vary one thing; flat → refine the
 * measurement or the variable; falling twice → pivot back to the best.
 * At either cap the suggestion is "done", not another iteration.
 */
export function evolveNext(state: LoopState): EvolveSuggestion {
  const its = state.iterations;
  if (its.length === 0) {
    return { kind: 'start', draft: '', why: 'No iterations yet — write the first hypothesis.' };
  }
  if (!state.enabled || its.length >= state.maxIterations || remainingUnits(state) === 0) {
    const best = bestIteration(state);
    return {
      kind: 'done', draft: '',
      why: `Loop stopped (${state.stopped ?? 'cap reached'}). Best was iteration ${best?.n} at score ${best?.score}. Re-enable with new caps only if you decide to.`,
    };
  }
  const last = its[its.length - 1];
  const prev = its[its.length - 2];
  if (!prev) {
    return {
      kind: 'refine',
      draft: `${last.hypothesis} (vary one thing and re-measure)`,
      why: 'One result is not a trend — repeat with a single change so the score can move for a known reason.',
    };
  }
  const delta = last.score - prev.score;
  if (delta > 0) {
    return {
      kind: 'keep',
      draft: `${last.hypothesis} (keep this direction, push the same variable one step further)`,
      why: `Score rose ${prev.score} → ${last.score}. Keep the direction; change one thing at a time.`,
    };
  }
  if (delta === 0) {
    return {
      kind: 'refine',
      draft: `${last.hypothesis} (score flat — change the variable or sharpen how the score is measured)`,
      why: `Score flat at ${last.score}. Either the variable does not matter or the measurement cannot see it.`,
    };
  }
  const best = bestIteration(state);
  return {
    kind: 'pivot',
    draft: `${best?.hypothesis ?? last.hypothesis} (return to the best so far, then branch differently)`,
    why: `Score fell ${prev.score} → ${last.score}. Pivot back to iteration ${best?.n} (score ${best?.score}) instead of pushing a losing line.`,
  };
}

/** Trace receipt: the whole loop, caps, spend, stop reason, honesty line. */
export function traceReceipt(state: LoopState, date: string): string {
  const lines: string[] = [
    `## Research loop trace — ${date}`,
    '',
    RESEARCH_LOOP_LIMITS,
    '',
    `- State: ${state.enabled ? 'on' : `off/stopped (${state.stopped ?? 'off'})`}`,
    `- Caps: ${state.maxIterations} iterations · ${state.budgetUnits} budget units`,
    `- Spent: ${state.spentUnits} units · remaining ${remainingUnits(state)}`,
    `- Iterations recorded: ${state.iterations.length}`,
  ];
  const best = bestIteration(state);
  if (best) lines.push(`- Best: iteration ${best.n}, score ${best.score}`);
  lines.push('');
  if (state.iterations.length === 0) {
    lines.push('No iterations recorded.');
  } else {
    lines.push('| # | Hypothesis | Experiment (run by hand, outside AnF) | Score | Cost |');
    lines.push('|---|---|---|---|---|');
    for (const it of state.iterations) {
      const cell = (s: string) => s.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\s+/g, ' ');
      lines.push(`| ${it.n} | ${cell(it.hypothesis)} | ${cell(it.experiment)} | ${it.score} | ${it.costUnits} |`);
    }
  }
  const next = evolveNext(state);
  lines.push('', `Evolve next (${next.kind}): ${next.why}`);
  if (next.draft) lines.push(`Draft next hypothesis (edit before use, never auto-run): ${next.draft}`);
  lines.push('', 'No experiment was executed by AnF and no cloud service was called; scores and costs are as recorded by hand.');
  return lines.join('\n');
}
