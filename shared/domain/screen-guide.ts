// Screen ask / point / guide — honesty core, pure and deterministic.
//
// The lesson this slice keeps: a wrong pointer is worse than none. So this
// core never invents a place to point. It only ever marks a control that
// the operating system (or OCR over the same frame) actually reported, with
// the rectangle that source reported — coordinates suggested by a model are
// ignored on purpose, because a model guessing pixels is how a companion
// confidently circles the wrong button.
//
// Three outcomes, always labelled, never blurred:
// - `grounded`: exactly one reported control matches. Safe to mark, safe
//   to say "here it is".
// - `best-guess`: one plausible fuzzy match. Marked only with the label
//   spoken aloud, so the user knows to check before trusting it.
// - `refused`: nothing reported matches, or several do. No mark is drawn
//   and the spoken line says so plainly instead of pointing anyway.
//
// Consent is in code, not in a prompt: a step whose control sends, buys,
// pays, deletes, submits, posts or merges stops on a Yes/Not-now card, and
// a sensitive field (password, card, one-time code, ID) is refused on
// every path, including walkthrough replay. A kept walkthrough replays
// with no model at all, and stops honestly if a step's control is gone
// rather than substituting a lookalike.
//
// This core does no screen capture and claims none. Callers supply the
// control list; where it came from (OS accessibility tree, OCR, a list the
// user pasted) is recorded on each control and shown in the result.

export interface ScreenControl {
  id: string;
  label: string;
  /** Rectangle reported by the source, in the frame's own pixels. */
  rect: { x: number; y: number; width: number; height: number };
  source: 'os' | 'ocr' | 'user-list';
  /** Caller-marked sensitive field; label rules below also catch these. */
  sensitive?: boolean;
}

export type MarkOutcome = 'grounded' | 'best-guess' | 'refused';

export interface MarkResult {
  outcome: MarkOutcome;
  /** The control to mark, or null when refused. Rect is the source's own. */
  control: ScreenControl | null;
  /** Other reported controls that also matched, when ambiguity refused us. */
  candidates: ScreenControl[];
  /** One line safe to speak as-is; it never claims more than was found. */
  spoken: string;
}

const SENSITIVE_RE = /\b(password|passcode|pin|cvv|cvc|card number|credit card|one[- ]time code|otp|verification code|social security|ssn|bank account|routing)\b/i;
const RISKY_RE = /\b(send|buy|pay|purchase|checkout|delete|remove account|submit|post|publish|merge|deploy|transfer|confirm order|place order)\b/i;

export function isSensitiveLabel(label: string): boolean {
  return SENSITIVE_RE.test(label);
}

export function isRiskyLabel(label: string): boolean {
  return RISKY_RE.test(label);
}

function normalize(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function tokens(label: string): Set<string> {
  return new Set(normalize(label).split(' ').filter((t) => t.length > 1));
}

/**
 * Resolve "point at X" against controls a real source reported.
 * `modelRect` is accepted only so callers can pass what a model suggested —
 * it is deliberately never used. The mark, when drawn, is the source rect.
 */
export function resolveMark(
  requestedLabel: string,
  controls: ScreenControl[],
  _modelRect?: { x: number; y: number } | null,
): MarkResult {
  const wanted = normalize(requestedLabel);
  if (!wanted) {
    return { outcome: 'refused', control: null, candidates: [], spoken: 'Tell me what to look for and I will check what is actually on screen.' };
  }
  if (!controls.length) {
    return {
      outcome: 'refused', control: null, candidates: [],
      spoken: `I have no list of what is on this screen, so I won't guess where “${requestedLabel}” is.`,
    };
  }
  const exact = controls.filter((c) => normalize(c.label) === wanted);
  if (exact.length === 1) {
    return { outcome: 'grounded', control: exact[0], candidates: [], spoken: `Found it — “${exact[0].label}”, reported by ${sourceName(exact[0].source)}.` };
  }
  if (exact.length > 1) {
    return {
      outcome: 'refused', control: null, candidates: exact,
      spoken: `I see ${exact.length} controls called “${requestedLabel}”, so I won't point at one and pretend. Which one do you mean?`,
    };
  }
  const wantedTokens = tokens(requestedLabel);
  const scored = controls
    .map((c) => {
      const have = tokens(c.label);
      const shared = [...wantedTokens].filter((t) => have.has(t)).length;
      const labelNorm = normalize(c.label);
      const contains = labelNorm.length > 0 && (labelNorm.includes(wanted) || wanted.includes(labelNorm));
      return { control: c, score: shared + (contains ? 1 : 0), shared };
    })
    .filter((s) => s.shared > 0 && s.shared >= Math.ceil(wantedTokens.size / 2))
    .sort((a, b) => b.score - a.score);
  if (scored.length && (scored.length === 1 || scored[0].score > scored[1].score)) {
    const best = scored[0].control;
    return {
      outcome: 'best-guess', control: best, candidates: scored.slice(1).map((s) => s.control),
      spoken: `Best guess: “${best.label}” — it is the closest match reported, but check before you trust it.`,
    };
  }
  if (scored.length > 1) {
    return {
      outcome: 'refused', control: null, candidates: scored.map((s) => s.control),
      spoken: `A few controls partly match “${requestedLabel}” (${scored.map((s) => `“${s.control.label}”`).join(', ')}), so I won't point yet.`,
    };
  }
  return {
    outcome: 'refused', control: null, candidates: [],
    spoken: `I can't see “${requestedLabel}” in what was reported on this screen, so I won't point at a guess.`,
  };
}

function sourceName(source: ScreenControl['source']): string {
  return source === 'os' ? 'the operating system' : source === 'ocr' ? 'text read from the screen' : 'your pasted list';
}

export type GuideStepState = 'ready' | 'best-guess' | 'consent-required' | 'refused';

export interface GuideStep {
  state: GuideStepState;
  /** The one next control, or null when refused. Never more than one step. */
  control: ScreenControl | null;
  /** True only for a grounded, safe step the user may simply follow. */
  mayActWithoutAsking: boolean;
  spoken: string;
}

/**
 * Plan ONE next step toward a goal. The pick must be a reported control;
 * sensitive targets refuse outright, risky ones stop for consent, and a
 * fuzzy pick is labelled best-guess. Nothing here clicks anything.
 */
export function planGuideStep(
  goal: string,
  requestedLabel: string,
  controls: ScreenControl[],
): GuideStep {
  const mark = resolveMark(requestedLabel, controls);
  if (mark.outcome === 'refused' || !mark.control) {
    return { state: 'refused', control: null, mayActWithoutAsking: false, spoken: mark.spoken };
  }
  const control = mark.control;
  if (control.sensitive || isSensitiveLabel(control.label)) {
    return {
      state: 'refused', control: null, mayActWithoutAsking: false,
      spoken: `“${control.label}” is a sensitive field. I won't point into it or type there — that part is yours.`,
    };
  }
  if (isRiskyLabel(control.label)) {
    return {
      state: 'consent-required', control, mayActWithoutAsking: false,
      spoken: `Next step for “${goal}” is “${control.label}”, which acts on the outside world. Yes, or not now? Nothing runs until you answer.`,
    };
  }
  if (mark.outcome === 'best-guess') {
    return {
      state: 'best-guess', control, mayActWithoutAsking: false,
      spoken: `Best guess for the next step: “${control.label}”. Check it looks right before you press it.`,
    };
  }
  return {
    state: 'ready', control, mayActWithoutAsking: true,
    spoken: `Next step: “${control.label}”. It is the control ${sourceName(control.source)} reported.`,
  };
}

export interface WalkthroughStep {
  controlId: string;
  label: string;
}

export interface Walkthrough {
  goal: string;
  steps: WalkthroughStep[];
}

export interface ReplayResult {
  /** Steps verified present, in order, up to any stop. */
  verified: WalkthroughStep[];
  /** Index of the step that stopped replay, or null when all verified. */
  stoppedAt: number | null;
  spoken: string;
}

/**
 * Replay a kept walkthrough against a fresh control list, model-free.
 * A step verifies only when the same id still carries the same label;
 * a missing or renamed control stops replay honestly at that step, and a
 * sensitive step refuses even in replay.
 */
export function replayWalkthrough(walkthrough: Walkthrough, controls: ScreenControl[]): ReplayResult {
  const verified: WalkthroughStep[] = [];
  for (let i = 0; i < walkthrough.steps.length; i++) {
    const step = walkthrough.steps[i];
    if (isSensitiveLabel(step.label)) {
      return {
        verified, stoppedAt: i,
        spoken: `Stopping at step ${i + 1}: “${step.label}” is a sensitive field, and replay never enters those.`,
      };
    }
    const live = controls.find((c) => c.id === step.controlId);
    if (!live || normalize(live.label) !== normalize(step.label)) {
      return {
        verified, stoppedAt: i,
        spoken: `Stopping at step ${i + 1}: “${step.label}” is not on this screen as recorded, so I won't substitute a lookalike.`,
      };
    }
    verified.push(step);
  }
  return {
    verified, stoppedAt: null,
    spoken: walkthrough.steps.length
      ? `All ${walkthrough.steps.length} steps of “${walkthrough.goal}” check out against this screen.`
      : `“${walkthrough.goal}” has no recorded steps yet.`,
  };
}
