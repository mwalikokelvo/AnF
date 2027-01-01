// Reactive onboarding companion (AnF original, Dec 31): a small local
// sprout character that reacts while a person fills a form — eyes follow
// the pointer, typing makes it lean in, and a secret/password field makes
// it look away and cover its eyes. Pattern studied from a public reactive
// login-form example (AGPL); no code, assets or look copied — this SVG,
// state machine and wording are original to AnF.
//
// Privacy by construction: the watcher reads only field metadata (type,
// autocomplete, name, label). It never reads a field's value, never sends
// anything anywhere, and adds no input lag — listeners are passive and the
// only work per event is setting a data attribute / CSS variables.
// prefers-reduced-motion renders a still character (the secret look-away
// pose stays, without animation). The character is aria-hidden decoration;
// the form keeps its own labels and status text.
import {h} from '../views/dom';
import './reactive-companion.css';

export type CompanionMood = 'idle' | 'attentive' | 'typing' | 'secret' | 'success' | 'error';

/** Field metadata the companion may look at. Deliberately no value. */
export interface FieldMeta {
  type?: string;
  autocomplete?: string;
  name?: string;
  id?: string;
  ariaLabel?: string;
}

const SECRET_WORDS = /(pass(word|phrase|code)?|secret|api[-_ ]?key|access[-_ ]?key|private[-_ ]?key|\bpin\b|\botp\b|one[-_ ]?time[-_ ]?code|auth[-_ ]?token|\btoken\b)/i;

/** True when a field holds a secret the companion must not watch. */
export function isSecretField(meta: FieldMeta): boolean {
  if ((meta.type ?? '').toLowerCase() === 'password') return true;
  const auto = (meta.autocomplete ?? '').toLowerCase();
  if (auto.includes('password') || auto === 'one-time-code') return true;
  return SECRET_WORDS.test([meta.name, meta.id, meta.ariaLabel].filter(Boolean).join(' '));
}

/** Mood for a focused field: secret fields always win over typing. */
export function moodForField(meta: FieldMeta | undefined, typing: boolean): CompanionMood {
  if (!meta) return 'idle';
  if (isSecretField(meta)) return 'secret';
  return typing ? 'typing' : 'attentive';
}

export interface CompanionPose {
  /** Mood actually rendered; reduced motion collapses motion, not meaning. */
  rendered: CompanionMood | 'still';
  lookAway: boolean;
  animated: boolean;
}

/** Reduced motion: still character, but the secret look-away pose remains. */
export function poseFor(mood: CompanionMood, reducedMotion: boolean): CompanionPose {
  return {
    rendered: reducedMotion ? 'still' : mood,
    lookAway: mood === 'secret',
    animated: !reducedMotion,
  };
}

/** Pupil offset toward a pointer delta, clamped so eyes never leave the face. */
export function gazeOffset(dx: number, dy: number, max = 3): {x: number; y: number} {
  const len = Math.hypot(dx, dy);
  if (!Number.isFinite(len) || len === 0) return {x: 0, y: 0};
  const scale = Math.min(1, len / 240) * max / len;
  return {x: dx * scale, y: dy * scale};
}

export const COMPANION_CAPTIONS: Record<CompanionMood, string> = {
  idle: 'Here with you.',
  attentive: 'I see you.',
  typing: 'Go on — I am listening.',
  secret: 'Not looking. That one is yours.',
  success: 'That worked.',
  error: 'Hmm — one more try.',
};

function fieldMeta(el: EventTarget | null): FieldMeta | undefined {
  if (!(el instanceof HTMLElement)) return undefined;
  const input = el as HTMLInputElement;
  if (!('type' in input) && el.tagName !== 'TEXTAREA' && el.tagName !== 'SELECT') return undefined;
  return {
    type: input.type,
    autocomplete: el.getAttribute('autocomplete') ?? undefined,
    name: el.getAttribute('name') ?? undefined,
    id: el.id || undefined,
    ariaLabel: el.getAttribute('aria-label') ?? undefined,
  };
}

export interface ReactiveCompanion {
  root: HTMLElement;
  mood(): CompanionMood;
  setMood(mood: CompanionMood, caption?: string): void;
  /** Watch a form/card subtree for pointer, focus and typing. Returns unwatch. */
  watch(scope: HTMLElement): () => void;
  destroy(): void;
}

export function createReactiveCompanion(options?: {reducedMotion?: boolean}): ReactiveCompanion {
  // Reduced motion is tracked live, not sampled once: toggling the OS
  // setting mid-session stills/animates the companion immediately.
  const motionQuery = options?.reducedMotion === undefined && typeof matchMedia === 'function'
    ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;
  let reduced = options?.reducedMotion ?? motionQuery?.matches ?? false;
  let mood: CompanionMood = 'idle';
  let settle: ReturnType<typeof setTimeout> | undefined;

  // Original sprout: round deep-green body, gold leaf, cream face.
  const face = h('div', {class: 'anf-companion-face', 'aria-hidden': 'true', html:
    '<svg viewBox="0 0 96 96" role="presentation" focusable="false">' +
    '<path class="ac-leaf" d="M48 14c2-8 10-12 18-11-1 8-7 14-15 14z"/>' +
    '<path class="ac-stem" d="M48 26c0-5 1-9 3-12" fill="none"/>' +
    '<ellipse class="ac-body" cx="48" cy="58" rx="34" ry="30"/>' +
    '<ellipse class="ac-belly" cx="48" cy="66" rx="21" ry="18"/>' +
    '<g class="ac-eyes"><circle class="ac-eye" cx="37" cy="54" r="6.5"/><circle class="ac-eye" cx="59" cy="54" r="6.5"/>' +
    '<circle class="ac-pupil" cx="37" cy="54" r="3"/><circle class="ac-pupil" cx="59" cy="54" r="3"/></g>' +
    '<path class="ac-mouth" d="M42 68q6 5 12 0" fill="none"/>' +
    '<circle class="ac-cheek" cx="28" cy="64" r="4"/><circle class="ac-cheek" cx="68" cy="64" r="4"/>' +
    '<ellipse class="ac-paw ac-paw-left" cx="30" cy="82" rx="9" ry="6"/>' +
    '<ellipse class="ac-paw ac-paw-right" cx="66" cy="82" rx="9" ry="6"/>' +
    '</svg>'});
  const caption = h('p', {class: 'anf-companion-caption', 'aria-hidden': 'true', text: COMPANION_CAPTIONS.idle});
  const root = h('div', {class: 'anf-companion', 'data-mood': 'idle'}, face, caption);

  const apply = () => {
    const pose = poseFor(mood, reduced);
    root.dataset.mood = pose.rendered;
    root.dataset.lookAway = String(pose.lookAway);
    root.classList.toggle('is-still', !pose.animated);
  };
  const setMood = (next: CompanionMood, text?: string) => {
    // Any newer mood cancels a pending settle, so a stale timer can never
    // clobber it — above all the secret look-away (PR #675 review).
    if (settle) { clearTimeout(settle); settle = undefined; }
    if (next === mood && !text) return;
    mood = next;
    caption.textContent = text ?? COMPANION_CAPTIONS[next];
    apply();
  };
  const settleLater = (ms: number, to: CompanionMood) => {
    if (settle) clearTimeout(settle);
    settle = setTimeout(() => setMood(to), ms);
  };

  const watch = (scope: HTMLElement) => {
    const onPointer = (e: PointerEvent) => {
      if (reduced || mood === 'secret') return;
      const r = face.getBoundingClientRect();
      const g = gazeOffset(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      face.style.setProperty('--ac-gx', `${g.x.toFixed(2)}px`);
      face.style.setProperty('--ac-gy', `${g.y.toFixed(2)}px`);
      if (mood === 'idle') setMood('attentive');
    };
    const onFocus = (e: FocusEvent) => {
      const meta = fieldMeta(e.target);
      if (meta) setMood(moodForField(meta, false));
      else if (mood === 'idle') setMood('attentive');
    };
    const onInput = (e: Event) => {
      const meta = fieldMeta(e.target);
      if (!meta) return;
      setMood(moodForField(meta, true));
      if (!isSecretField(meta)) settleLater(1100, 'attentive');
    };
    const onFocusOut = (e: FocusEvent) => {
      if (!scope.contains(e.relatedTarget as Node | null)) settleLater(250, 'idle');
    };
    const onLeave = () => { if (mood === 'attentive') setMood('idle'); };
    scope.addEventListener('pointermove', onPointer, {passive: true});
    scope.addEventListener('focusin', onFocus);
    scope.addEventListener('input', onInput, {passive: true});
    scope.addEventListener('focusout', onFocusOut);
    scope.addEventListener('pointerleave', onLeave);
    return () => {
      scope.removeEventListener('pointermove', onPointer);
      scope.removeEventListener('focusin', onFocus);
      scope.removeEventListener('input', onInput);
      scope.removeEventListener('focusout', onFocusOut);
      scope.removeEventListener('pointerleave', onLeave);
    };
  };

  const onMotionChange = (e: MediaQueryListEvent) => { reduced = e.matches; apply(); };
  motionQuery?.addEventListener?.('change', onMotionChange);
  apply();
  return {
    root,
    mood: () => mood,
    setMood: (next, text) => {
      setMood(next, text);
      if (next === 'success' || next === 'error') settleLater(2600, 'idle');
    },
    watch,
    destroy: () => { if (settle) clearTimeout(settle); motionQuery?.removeEventListener?.('change', onMotionChange); root.remove(); },
  };
}
