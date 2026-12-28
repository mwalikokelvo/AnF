// Screen context — grant, indicator, routing and mention core.
// Pure and deterministic: no capture, no network, no storage in here.
// Callers (Windows getDisplayMedia picker, Android MediaProjection
// consent) obtain the operating system's own grant first; this core
// decides what may happen with a frame once the user has granted it.
//
// Hard rules, in code rather than in a prompt:
// - Capture is off until the user grants one app/window (or the whole
//   screen, explicitly). An excluded app/window is refused even when a
//   broader grant exists — exclusion always wins.
// - The indicator is visible in every state, live or off, so "is it
//   watching?" always has an on-screen answer. One tap stops, from
//   any state, and stopping drops the frame and the mention memory.
// - Nothing is stored by default. A frame lives in memory for the
//   look the user asked for; keeping it needs its own explicit tap.
// - A private screen never goes to a training (Tier B) provider, even
//   with a cloud grant. Cloud vision needs an explicit per-session
//   grant on top of the capture grant, and then Tier A only. Local
//   vision/OCR is the default route; when no local vision is capable
//   the honest fallback is OCR text, labelled as OCR, never dressed
//   up as understanding the picture.

export type CaptureState =
  | 'off' | 'requesting' | 'live' | 'denied' | 'excluded' | 'stopped';

export interface GrantScope {
  /** App or window label the user picked in the OS picker, if known. */
  appLabel: string;
  /** 'window' | 'screen' | 'tab' as reported by the platform. */
  surface: 'window' | 'screen' | 'tab' | 'unknown';
}

export interface Indicator {
  visible: true;
  state: CaptureState;
  /** Short pill text, e.g. "Screen: off" / "Screen: LIVE — Notes". */
  label: string;
  live: boolean;
}

export function indicatorFor(state: CaptureState, scope?: GrantScope | null): Indicator {
  const where = scope?.appLabel ? ` — ${scope.appLabel}` : '';
  const label =
    state === 'live' ? `Screen: LIVE${where}` :
    state === 'requesting' ? 'Screen: waiting for your pick…' :
    state === 'denied' ? 'Screen: off (grant declined)' :
    state === 'excluded' ? 'Screen: off (excluded app)' :
    state === 'stopped' ? 'Screen: off (stopped)' :
    'Screen: off';
  return { visible: true, state, label, live: state === 'live' };
}

/** Apps a screen look should never touch unless the user removes them. */
export const DEFAULT_EXCLUDED = [
  'password', '1password', 'bitwarden', 'keepass', 'bank', 'banking',
  'authenticator', 'wallet',
];

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

export interface GrantVerdict {
  allowed: boolean;
  state: CaptureState;
  reason: string;
}

/**
 * Decide a capture grant. `grantedApps` is the per-app allow list the
 * user built; an empty list means "ask every time" (the OS picker is
 * the ask), never "allow everything silently". Exclusion wins over
 * both the allow list and a whole-screen grant.
 */
export function evaluateGrant(
  scope: GrantScope,
  opts: { excluded?: string[]; grantedApps?: string[]; userPickedThisTime: boolean },
): GrantVerdict {
  const app = norm(scope.appLabel);
  const excluded = [...DEFAULT_EXCLUDED, ...(opts.excluded ?? [])].map(norm).filter(Boolean);
  if (app && excluded.some((e) => app.includes(e))) {
    return {
      allowed: false, state: 'excluded',
      reason: `“${scope.appLabel}” is on the exclude list, so screen context stays off for it. Remove it from the list yourself if you really want it looked at.`,
    };
  }
  if (!opts.userPickedThisTime && !(app && (opts.grantedApps ?? []).map(norm).includes(app))) {
    return {
      allowed: false, state: 'off',
      reason: 'No grant for this app yet. Pick the window or screen yourself — nothing is captured before that.',
    };
  }
  return {
    allowed: true, state: 'live',
    reason: scope.surface === 'screen'
      ? 'Whole screen granted by your pick. Notifications and background windows are in view too — stop any time with one tap.'
      : `Granted for ${scope.appLabel || 'the window you picked'} only.`,
  };
}

// ---- Vision routing -------------------------------------------------------

export type VisionRoute = 'local-vision' | 'local-ocr' | 'tier-a-cloud' | 'tier-b-cloud-public' | 'refused';

export interface RouteVerdict {
  route: VisionRoute;
  /** One honest line naming where the frame goes (or does not). */
  label: string;
}

export function decideVisionRoute(input: {
  /** A live screen is always private. A user-picked public image may not be. */
  sensitivity: 'private-screen' | 'public-image';
  localVisionCapable: boolean;
  localOcrCapable: boolean;
  /** Explicit per-session cloud grant, separate from the capture grant. */
  cloudGrant: boolean;
  /** Provider tier the user configured, if any. */
  providerTier: 'A' | 'B' | null;
}): RouteVerdict {
  if (input.localVisionCapable) {
    return { route: 'local-vision', label: 'Route chosen: local vision on this device. This decision alone looked at nothing and nothing left the device.' };
  }
  if (input.cloudGrant && input.providerTier === 'A') {
    return { route: 'tier-a-cloud', label: 'Route chosen: your Tier A (private-ok, no-training) provider, under your explicit cloud grant for this session. This decision alone sent nothing.' };
  }
  if (input.cloudGrant && input.providerTier === 'B' && input.sensitivity === 'public-image') {
    return { route: 'tier-b-cloud-public', label: 'Route chosen: Tier B cloud for a public image, under your explicit cloud grant. This decision alone sent nothing. A private screen would never take this route.' };
  }
  if (input.localOcrCapable) {
    const why = input.providerTier === 'B' && input.sensitivity === 'private-screen'
      ? 'Your configured provider is Tier B (may train on inputs), so a private screen never goes there. '
      : !input.cloudGrant
        ? 'No cloud grant for this session, so nothing was sent anywhere. '
        : '';
    return { route: 'local-ocr', label: `${why}Read on this device with OCR — text only, not picture understanding.` };
  }
  return {
    route: 'refused',
    label: input.providerTier === 'B' && input.sensitivity === 'private-screen'
      ? 'Refused: the only configured provider is Tier B (may train on inputs) and a private screen never goes there. No local vision/OCR is ready either, so nothing was looked at.'
      : 'Refused: no local vision/OCR is ready and there is no explicit Tier A cloud grant, so nothing was looked at or sent.',
  };
}

// ---- Frame retention ------------------------------------------------------

export interface FramePolicy {
  storeByDefault: false;
  /** Keeping a frame needs this separate, explicit user tap. */
  keepRequiresTap: true;
}
export const FRAME_POLICY: FramePolicy = { storeByDefault: false, keepRequiresTap: true };

/** Returns the frame only when the user explicitly tapped keep. */
export function retainFrame<T>(frame: T, userTappedKeep: boolean): T | null {
  return userTappedKeep ? frame : null;
}

// ---- Annotation geometry --------------------------------------------------

export interface ScreenElement {
  id: string;
  label: string;
  rect: { x: number; y: number; width: number; height: number };
  source: 'os' | 'ocr' | 'user-list';
}

export interface Annotation extends ScreenElement {
  /** Box as percentages of the frame, clamped inside it. */
  boxPct: { left: number; top: number; width: number; height: number };
}

/** Clamp reported rects into the frame; drop degenerate/off-frame ones. */
export function annotate(
  elements: ScreenElement[],
  frame: { width: number; height: number },
): Annotation[] {
  if (!(frame.width > 0 && frame.height > 0)) return [];
  const out: Annotation[] = [];
  for (const el of elements) {
    const x = Math.max(0, Math.min(el.rect.x, frame.width));
    const y = Math.max(0, Math.min(el.rect.y, frame.height));
    const right = Math.max(x, Math.min(el.rect.x + el.rect.width, frame.width));
    const bottom = Math.max(y, Math.min(el.rect.y + el.rect.height, frame.height));
    if (right - x < 2 || bottom - y < 2) continue;
    out.push({
      ...el,
      rect: { x, y, width: right - x, height: bottom - y },
      boxPct: {
        left: +((x / frame.width) * 100).toFixed(4),
        top: +((y / frame.height) * 100).toFixed(4),
        width: +(((right - x) / frame.width) * 100).toFixed(4),
        height: +(((bottom - y) / frame.height) * 100).toFixed(4),
      },
    });
  }
  return out;
}

// ---- Session mention memory ("this" / "it") -------------------------------

export type MentionResult =
  | { kind: 'resolved'; element: ScreenElement; spoken: string }
  | { kind: 'clarify'; candidates: ScreenElement[]; spoken: string };

/**
 * Remembers elements the user and assistant have mentioned this
 * session, so "open this" / "what is it?" can resolve against the
 * annotated screen. Ambiguity clarifies; it never guesses. Stopping
 * capture clears it (call `clear()` on stop).
 */
export class MentionMemory {
  private mentioned: ScreenElement[] = [];
  private cap: number;
  constructor(cap = 12) { this.cap = cap; }

  remember(element: ScreenElement): void {
    this.mentioned = [element, ...this.mentioned.filter((e) => e.id !== element.id)]
      .slice(0, this.cap);
  }

  clear(): void { this.mentioned = []; }
  get size(): number { return this.mentioned.length; }

  resolve(utterance: string, onScreen: ScreenElement[] = []): MentionResult {
    const text = ` ${norm(utterance)} `;
    const named = onScreen.filter((e) => {
      const label = norm(e.label);
      return label.length > 2 && text.includes(` ${label} `);
    });
    if (named.length === 1) {
      return { kind: 'resolved', element: named[0], spoken: `“${named[0].label}” — the one marked on screen.` };
    }
    if (named.length > 1) {
      return {
        kind: 'clarify', candidates: named,
        spoken: `More than one marked element fits that (${named.map((e) => `“${e.label}”`).join(', ')}). Which one?`,
      };
    }
    if (/\b(this|it|that|them|those)\b/.test(text)) {
      const stillThere = this.mentioned.filter(
        (e) => !onScreen.length || onScreen.some((s) => s.id === e.id),
      );
      if (stillThere.length === 1) {
        return { kind: 'resolved', element: stillThere[0], spoken: `“${stillThere[0].label}” — the one we just mentioned.` };
      }
      if (stillThere.length > 1) {
        // Most recent wins only when the runner-up is clearly older
        // in the conversation, i.e. not mentioned in the same breath.
        return {
          kind: 'clarify', candidates: stillThere.slice(0, 3),
          spoken: `Do you mean ${stillThere.slice(0, 3).map((e) => `“${e.label}”`).join(', or ')}? I won't guess.`,
        };
      }
      return {
        kind: 'clarify', candidates: [],
        spoken: 'Nothing on screen has been mentioned yet this session, so “this” has nothing to point at. Name it or tap it first.',
      };
    }
    return {
      kind: 'clarify', candidates: [],
      spoken: 'Name the element, or say “this” after we have mentioned one.',
    };
  }
}

// ---- Recipe / handwriting OCR fallback ------------------------------------

export interface RecipeRead {
  title: string | null;
  ingredients: string[];
  /** Honest provenance line for the receipt. */
  sourceLabel: string;
}

const QUANTITY_RE = /^[\s\-•*]*((\d+([./]\d+)?|\d+\s+\d+\/\d+|½|¼|¾|⅓|⅔)\s*(cups?|tbsp|tablespoons?|tsp|teaspoons?|g|grams?|kg|ml|l|oz|lb|pinch|cloves?|cans?|sticks?|slices?)?\b.*)$/i;

/**
 * Turn OCR/vision text of a recipe (the handwritten-card journey)
 * into an ingredient list. Lines without a quantity are not promoted
 * to ingredients; the first short non-quantity line is the title.
 */
export function parseRecipeText(text: string, source: 'local-vision' | 'local-ocr' | 'tier-a-cloud'): RecipeRead {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/^#+\s*/, '').trim()).filter(Boolean);
  const ingredients: string[] = [];
  let title: string | null = null;
  let inIngredients = false;
  let inInstructions = false;
  for (const line of lines) {
    if (/^ingredients?\b/i.test(line)) { inIngredients = true; inInstructions = false; continue; }
    if (/^(method|instructions?|directions?|steps?)\b/i.test(line)) { inIngredients = false; inInstructions = true; continue; }
    if (inInstructions) continue; // numbered steps are not ingredients
    const m = line.match(QUANTITY_RE);
    if (m && /\d|½|¼|¾|⅓|⅔/.test(line)) {
      ingredients.push(m[1].replace(/\s+/g, ' ').trim());
    } else if (inIngredients && line.length <= 80 && !/[.!?]$/.test(line)) {
      ingredients.push(line.replace(/^[\s\-•*]+/, ''));
    } else if (!title && line.length <= 60 && !ingredients.length) {
      title = line;
    }
  }
  const sourceLabel =
    source === 'local-vision' ? 'Read by local vision on this device.' :
    source === 'local-ocr' ? 'Read by OCR on this device — handwriting can be misread, check quantities before cooking.' :
    'Read by your Tier A provider under your explicit cloud grant.';
  return { title, ingredients, sourceLabel };
}

// ---- Latency receipt --------------------------------------------------------

export interface LatencyStage { stage: string; ms: number }

export function latencyReceipt(stages: LatencyStage[]): string {
  const total = stages.reduce((sum, s) => sum + s.ms, 0);
  const parts = stages.map((s) => `${s.stage} ${Math.round(s.ms)} ms`);
  return `Latency: ${parts.join(' · ')} · total ${Math.round(total)} ms (measured, this device).`;
}

export async function timed<T>(stage: string, stages: LatencyStage[], fn: () => Promise<T>): Promise<T> {
  const t0 = performance.now();
  try { return await fn(); }
  finally { stages.push({ stage, ms: performance.now() - t0 }); }
}

// ---- Adjacent capabilities (get-all default) ------------------------------

/** Annotation export: the marked frame's data, portable and honest. */
export function annotationExport(
  elements: ScreenElement[],
  frame: {width: number; height: number},
  scope: GrantScope | null,
): string {
  return JSON.stringify({
    kind: 'anf-screen-context-annotations',
    version: 1,
    scope: scope ? {appLabel: scope.appLabel, surface: scope.surface} : null,
    frame,
    storedByDefault: false,
    elements: annotate(elements, frame).map((a) => ({
      id: a.id, label: a.label, source: a.source, rect: a.rect,
      boxPct: {
        left: +a.boxPct.left.toFixed(2), top: +a.boxPct.top.toFixed(2),
        width: +a.boxPct.width.toFixed(2), height: +a.boxPct.height.toFixed(2),
      },
    })),
  }, null, 2);
}

export type TargetSurface = 'window' | 'tab' | 'screen';

/**
 * Window/app targeting: what the user asks the OS picker to prefer,
 * and whether a named target app may be looked at at all. The picker
 * still has the final say — targeting narrows, never bypasses grant.
 */
export function targetingVerdict(
  targetApp: string,
  surface: TargetSurface,
  opts: {excluded?: string[]; grantedApps?: string[]},
): {ok: boolean; note: string; pickerHint: {displaySurface: TargetSurface}} {
  const app = norm(targetApp);
  const excluded = [...DEFAULT_EXCLUDED, ...(opts.excluded ?? [])].map(norm).filter(Boolean);
  if (app && excluded.some((e) => app.includes(e))) {
    return {
      ok: false, pickerHint: {displaySurface: surface},
      note: `“${targetApp}” is excluded — targeting refuses it before the picker even opens.`,
    };
  }
  const known = app && (opts.grantedApps ?? []).map(norm).includes(app);
  return {
    ok: true, pickerHint: {displaySurface: surface},
    note: app
      ? `Targeting ${surface} “${targetApp}”${known ? ' (granted before; picker still confirms)' : ''}. Pick it in the system picker to grant.`
      : `Targeting a ${surface}. Pick it in the system picker to grant.`,
  };
}

/** Handwriting/OCR intake verdict for a user-picked image file. */
export function imageIntakeVerdict(file: {type: string; size: number}): {ok: boolean; note: string} {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
    return {ok: false, note: 'Pick a PNG, JPEG or WebP image of the card/page. Nothing was read.'};
  }
  if (file.size > 15 * 1024 * 1024) {
    return {ok: false, note: 'That image is over 15 MB. A smaller photo reads faster and stays on-device; nothing was read.'};
  }
  return {ok: true, note: 'Image accepted for on-device OCR/handwriting read. It is not stored or sent by default.'};
}
