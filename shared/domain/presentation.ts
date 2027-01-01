// Voice presentation control — original, local only.
//
// A tiny command grammar covers the live job: reference ("Genesis 1
// verse 2"), next, back, translation ("give me the KJV translation",
// "Spanish", "bilingual"). The operator surface and the audience
// surface are different: the operator sees controls and both texts,
// the audience sees only the chosen language(s), never the controls.
// A misheard command fails safe — no jump, the reason is named.
//
// Slides are the user's own text pairs (reference + English + Spanish,
// with optional extra translation variants per slide). Nothing is
// fetched; no bundled scripture or slide content ships with this.

export interface Slide {
  id: string;
  /** e.g. "Genesis 1:2" — spoken references match against this. */
  reference: string;
  english: string;
  spanish: string;
  /** Extra named variants, e.g. { KJV: '…', BSB: '…' }. */
  variants: Record<string, string>;
}

export type AudienceMode = 'english' | 'spanish' | 'bilingual';

export interface DeckState {
  slides: Slide[];
  index: number;
  /** Active named variant, or null for the slide's English text. */
  variant: string | null;
  audience: AudienceMode;
}

export const MAX_SLIDES = 200;
export const emptyDeck = (): DeckState => ({
  slides: [], index: 0, variant: null, audience: 'bilingual',
});

const clean = (v: unknown, cap: number): string =>
  typeof v === 'string' ? v.trim().slice(0, cap) : '';

export function sanitizeDeck(raw: unknown): DeckState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const slides = (Array.isArray(r.slides) ? r.slides : [])
    .filter((s): s is Slide => !!s && typeof s === 'object')
    .map((s, i) => {
      const variants: Record<string, string> = {};
      if (s.variants && typeof s.variants === 'object')
        for (const [k, v] of Object.entries(s.variants).slice(0, 8)) {
          const text = clean(v, 4000);
          const name = clean(k, 24).toUpperCase();
          if (text && name) variants[name] = text;
        }
      return {
        id: clean(s.id, 80) || `slide-${i}`,
        reference: clean(s.reference, 120),
        english: clean(s.english, 4000),
        spanish: clean(s.spanish, 4000),
        variants,
      };
    })
    .filter((s) => s.reference || s.english || s.spanish)
    .slice(0, MAX_SLIDES);
  const index = typeof r.index === 'number' && Number.isFinite(r.index)
    ? Math.min(Math.max(0, Math.floor(r.index)), Math.max(0, slides.length - 1)) : 0;
  return {
    slides, index,
    variant: typeof r.variant === 'string' && r.variant ? r.variant.slice(0, 24).toUpperCase() : null,
    audience: r.audience === 'english' || r.audience === 'spanish' ? r.audience : 'bilingual',
  };
}

let seq = 0;
export function addSlide(
  d: DeckState, reference: string, english: string, spanish: string,
  variantName = '', variantText = '',
): { state: DeckState; error?: string } {
  const ref = reference.trim().slice(0, 120);
  if (!ref) return { state: d, error: 'Give the slide a reference first (e.g. Genesis 1:2).' };
  if (!english.trim() && !spanish.trim())
    return { state: d, error: 'Add the English or Spanish text for this slide.' };
  if (d.slides.length >= MAX_SLIDES)
    return { state: d, error: `Deck is full (${MAX_SLIDES} slides). Nothing is silently dropped.` };
  // Oversized text is refused, never silently truncated and cleared.
  for (const [label, value, cap] of [
    ['reference', reference, 120], ['English text', english, 4000],
    ['Spanish text', spanish, 4000], ['translation name', variantName, 24],
    ['translation text', variantText, 4000],
  ] as const)
    if (value.trim().length > cap)
      return { state: d, error: `${label} is ${value.trim().length} characters; the limit is ${cap}. Shorten it — nothing was saved or cleared.` };
  if (!!variantName.trim() !== !!variantText.trim())
    return { state: d, error: 'Translation needs both a name and its text — one without the other would be silently dropped. Nothing was saved or cleared.' };
  if (d.slides.some((s) => normalizeReference(s.reference) === normalizeReference(ref)))
    return { state: d, error: `"${ref}" is already in the deck; a second slide with that reference could never be reached by voice. Nothing was saved or cleared.` };
  const variants: Record<string, string> = {};
  if (variantName.trim() && variantText.trim())
    variants[variantName.trim().toUpperCase().slice(0, 24)] = variantText.trim().slice(0, 4000);
  const slide: Slide = {
    id: `slide-${Date.now()}-${++seq}`, reference: ref,
    english: english.trim().slice(0, 4000),
    spanish: spanish.trim().slice(0, 4000), variants,
  };
  return { state: { ...d, slides: [...d.slides, slide],
    index: d.slides.length ? d.index : 0 } };
}

export const currentSlide = (d: DeckState): Slide | null =>
  d.slides[d.index] ?? null;

/** Remove the current slide (explicit operator action); index clamps. */
export function removeCurrentSlide(d: DeckState): { state: DeckState; error?: string } {
  const slide = currentSlide(d);
  if (!slide) return { state: d, error: 'No slide to remove.' };
  const slides = d.slides.filter((_, i) => i !== d.index);
  return { state: { ...d, slides,
    index: Math.min(d.index, Math.max(0, slides.length - 1)) } };
}

/** What the audience surface shows — never operator controls. */
export function audienceText(d: DeckState): { reference: string; lines: string[] } {
  const slide = currentSlide(d);
  if (!slide) return { reference: '', lines: ['(no slide)'] };
  const primary = (d.variant && slide.variants[d.variant]) || slide.english;
  const lines =
    d.audience === 'english' ? [primary || slide.spanish] :
    d.audience === 'spanish' ? [slide.spanish || primary] :
    [primary, slide.spanish].filter(Boolean);
  return { reference: slide.reference, lines: lines.length ? lines : ['(empty slide)'] };
}

// --- Command grammar ----------------------------------------------------

export type Command =
  | { kind: 'next' } | { kind: 'back' }
  | { kind: 'reference'; reference: string }
  | { kind: 'variant'; name: string }
  | { kind: 'audience'; mode: AudienceMode }
  | { kind: 'unknown'; heard: string };

const norm = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,!?;'"']/g, ' ').replace(/\s+/g, ' ').trim();

/** "genesis 1 verse 2" / "genesis 1:2" / "genesis chapter 1 verse 2" → "genesis 1:2" */
export function normalizeReference(spoken: string): string {
  return norm(spoken)
    .replace(/\bchapter\b/g, '')
    .replace(/\bverse\b/g, ':')
    .replace(/\s*:\s*/g, ':')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseCommand(spoken: string, knownVariants: string[] = []): Command {
  const heard = norm(spoken);
  if (!heard) return { kind: 'unknown', heard };
  if (/^(next|next verse|next slide|forward|continue|adelante|siguiente)$/.test(heard))
    return { kind: 'next' };
  if (/^(back|go back|previous|previous verse|previous slide|atras|anterior)$/.test(heard))
    return { kind: 'back' };
  if (/\b(bilingual|both languages|english and spanish|spanish and english)\b/.test(heard))
    return { kind: 'audience', mode: 'bilingual' };
  if (/^(spanish|en espanol|espanol)$/.test(heard) ||
      /\b(spanish|espanol) (translation|version|please)\b/.test(heard) ||
      /\bgive me (the )?spanish\b/.test(heard))
    return { kind: 'audience', mode: 'spanish' };
  if (/^(english|en ingles)$/.test(heard) ||
      /\benglish (translation|version|please)\b/.test(heard) ||
      /\bgive me (the )?english\b/.test(heard))
    return { kind: 'audience', mode: 'english' };
  // Exact saved translation names first: "King James Version" must not
  // be chopped to "JAMES" by the generic pattern below.
  const bare = heard.replace(/^(?:give me|show|switch to|use)\s+(?:the\s+)?/, '');
  for (const v of knownVariants)
    if (bare === v.toLowerCase() || heard === v.toLowerCase())
      return { kind: 'variant', name: v.toUpperCase() };
  if (/^(base|default|original)( translation| version| text)?$/.test(bare))
    return { kind: 'variant', name: '' };
  // "give me the KJV translation" / "KJV translation" / "switch to BSB"
  const variantMatch = heard.match(
    /(?:give me|show|switch to|use)?\s*(?:the\s+)?([a-z]{2,12})\s+(?:translation|version)\b/);
  if (variantMatch) {
    const name = variantMatch[1].toUpperCase();
    if (name !== 'SPANISH' && name !== 'ENGLISH')
      return { kind: 'variant', name };
  }
  // Reference: words plus a chapter:verse or chapter verse shape,
  // with an optional spoken lead-in ("go to Genesis 1:2").
  const refText = heard.replace(/^(?:go to|jump to|show me|show|open|read)\s+/, '');
  if (/\d+\s*:\s*\d+/.test(refText) || /\bverse\s+\d+/.test(refText) ||
      /^(?:\d+ )?[a-z ]+\d+( \d+)?$/.test(refText))
    return { kind: 'reference', reference: normalizeReference(refText) };
  return { kind: 'unknown', heard };
}

export interface CommandResult {
  state: DeckState;
  /** Plain-language receipt of what happened (or why nothing moved). */
  message: string;
  moved: boolean;
}

/**
 * Apply a spoken/typed command. Mishearing fails safe: an unknown
 * command, an unknown reference, or an unknown translation changes
 * nothing and names what was heard.
 */
export function applyCommand(d: DeckState, spoken: string): CommandResult {
  const known = [...new Set(d.slides.flatMap((s) => Object.keys(s.variants)))];
  const cmd = parseCommand(spoken, known);
  const stay = (message: string): CommandResult => ({ state: d, message, moved: false });
  if (!d.slides.length) return stay('No slides yet — add a slide before presenting.');
  switch (cmd.kind) {
    case 'next': {
      if (d.index >= d.slides.length - 1)
        return stay(`Already at the last slide (${currentSlide(d)?.reference}). Nothing moved.`);
      const state = { ...d, index: d.index + 1 };
      return { state, moved: true, message: `Next: ${currentSlide(state)?.reference}.` };
    }
    case 'back': {
      if (d.index <= 0)
        return stay(`Already at the first slide (${currentSlide(d)?.reference}). Nothing moved.`);
      const state = { ...d, index: d.index - 1 };
      return { state, moved: true, message: `Back: ${currentSlide(state)?.reference}.` };
    }
    case 'reference': {
      const wanted = normalizeReference(cmd.reference);
      const at = d.slides.findIndex((s) => normalizeReference(s.reference) === wanted);
      if (at < 0)
        return stay(`No slide matches "${cmd.reference}". Nothing moved — check the reference.`);
      const state = { ...d, index: at };
      return { state, moved: at !== d.index, message: `Showing ${d.slides[at].reference}.` };
    }
    case 'variant': {
      if (!cmd.name)
        return { state: { ...d, variant: null }, moved: false,
          message: 'Translation: base English text.' };
      const slide = currentSlide(d);
      if (!slide?.variants[cmd.name] && !known.includes(cmd.name))
        return stay(`No "${cmd.name}" translation in this deck. Nothing changed.`);
      const state = { ...d, variant: cmd.name, audience: d.audience === 'spanish' ? 'bilingual' as const : d.audience };
      return { state, moved: false,
        message: slide?.variants[cmd.name]
          ? `Translation: ${cmd.name}.`
          : `Translation set to ${cmd.name}; this slide has no ${cmd.name} text, so its English shows.` };
    }
    case 'audience': {
      // "English" also restores the base English text (clears variant).
      const state = { ...d, audience: cmd.mode,
        variant: cmd.mode === 'english' ? null : d.variant };
      return { state, moved: false,
        message: `Audience screen: ${cmd.mode === 'bilingual' ? 'English + Spanish' : cmd.mode}.` };
    }
    default:
      return stay(`Not understood: "${cmd.heard}". Nothing moved. Try a reference, "next", "back", or a translation name.`);
  }
}
