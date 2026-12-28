// Filler cleanup for dictated text: deterministic, offline rules —
// no model, no network, same input always gives the same output.
// It only removes what the rules below name, and reports how many of
// each kind went, so the before/after in the panel is checkable.
// Deliberately conservative where a word can carry meaning:
//  - "like" is removed only as a comma-bounded discourse marker
//    ("it was, like, huge") or sentence opener ("Like, I said…").
//    "I like it", "looks like rain" and "was like 'no'" are untouched.
//  - Legitimate doubled words ("had had", "that that", "is is",
//    laughter "ha ha", emphasis "no no") are kept.
//  - A repeat across a full stop ("Stop. Stop.") is kept.

export interface FillerOptions {
  /** um, uh, er, erm, hmm and friends. Default true. */
  fillers?: boolean;
  /** Comma-bounded discourse "like". Default true. */
  like?: boolean;
  /** Discourse "you know". Default false — it can be a real question. */
  youKnow?: boolean;
  /** Immediate word repeats and hyphen stutters. Default true. */
  repeats?: boolean;
}

export interface FillerResult {
  cleaned: string;
  counts: {fillers: number; like: number; youKnow: number; repeats: number};
  total: number;
  changed: boolean;
}

const FILLER_WORDS = 'um+|uh+|uhm+|er+|erm+|hmm+|mm-hmm';
// Doubled words that are grammar or emphasis, not dictation stumbles.
const KEEP_DOUBLED = new Set(['had', 'that', 'is', 'ha', 'no', 'very', 'so']);

export function cleanDictation(
  input: string, options: FillerOptions = {},
): FillerResult {
  const opts = {
    fillers: options.fillers ?? true,
    like: options.like ?? true,
    youKnow: options.youKnow ?? false,
    repeats: options.repeats ?? true,
  };
  const counts = {fillers: 0, like: 0, youKnow: 0, repeats: 0};
  const original = input ?? '';
  let text = original;
  let removedAtStart = false;
  const noteStart = (before: string, after: string) => {
    if (/^\s*[A-Za-z]/.test(before) &&
        before.trimStart().length > after.trimStart().length &&
        !before.trimStart().startsWith(after.trimStart().slice(0, 1))) {
      removedAtStart = true;
    }
  };

  if (opts.repeats) {
    // Hyphen stutter: "I-I-I think" -> "I think".
    text = text.replace(/\b([A-Za-z]+)(?:-\1\b)+/gi, (_m, word: string) => {
      counts.repeats += 1;
      return word;
    });
  }

  if (opts.fillers) {
    const before = text;
    // Filler with its trailing comma: "Um, so…" / "it was um, late".
    text = text.replace(
      new RegExp(`\\b(?:${FILLER_WORDS})\\b\\s*,?\\s*`, 'gi'),
      () => { counts.fillers += 1; return ''; });
    noteStart(before, text);
  }

  if (opts.youKnow) {
    const before = text;
    // Parenthetical ", you know," goes whole, commas included.
    text = text.replace(/,\s*you know\s*,/gi,
      () => { counts.youKnow += 1; return ''; });
    text = text.replace(/(^|[.!?]\s+)you know,\s*/gi,
      (_m, lead: string) => { counts.youKnow += 1; return lead; });
    text = text.replace(/,\s*you know\s*([.!?]|$)/gi,
      (_m, tail: string) => { counts.youKnow += 1; return tail; });
    noteStart(before, text);
  }

  if (opts.like) {
    const before = text;
    // Parenthetical ", like," goes whole, commas included:
    // "I was, like, going" -> "I was going", not "I was, going".
    text = text.replace(/,\s*like\s*,(?!\s*["\u201c'])/gi,
      () => { counts.like += 1; return ''; });
    text = text.replace(/(^|[.!?]\s+)like,\s*/gi,
      (_m, lead: string) => { counts.like += 1; return lead; });
    noteStart(before, text);
  }

  if (opts.repeats) {
    // Immediate repeat joined by a space or comma, same sentence only.
    // Loop: "the the the" needs two passes to collapse fully.
    let previous: string;
    do {
      previous = text;
      text = text.replace(
        /\b([A-Za-z][A-Za-z']*)(\s*,\s*|\s+)\1\b/gi,
        (match, word: string) => {
          if (KEEP_DOUBLED.has(word.toLowerCase())) return match;
          counts.repeats += 1;
          return word;
        });
    } while (text !== previous);
  }

  const total = counts.fillers + counts.like + counts.youKnow +
    counts.repeats;
  if (total > 0) {
    text = text
      .replace(/\s+([,.!?;:])/g, '$1') // no space before punctuation
      .replace(/,\s*,/g, ',') // orphan double comma
      .replace(/,\s*([.!?])/g, '$1') // ",." -> "."
      .replace(/([.!?])\s*,/g, '$1') // ".," -> "."
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/^[,\s]+/, '')
      .replace(/\s+$/, '');
    if (removedAtStart) {
      // "Um, the meeting…" -> "The meeting…", not "the meeting…".
      text = text.replace(/[A-Za-z]/, (c) => c.toUpperCase());
    }
  }

  return {cleaned: text, counts, total, changed: text !== original};
}
