// Link guard + paste hygiene — original, local only.
//
// Eyes cannot verify a domain: a Cyrillic lookalike renders identical
// to the Latin letter it replaces. The check here is mechanical —
// punycode labels, mixed scripts inside one label, known confusable
// characters, and brand names hiding in someone else's subdomain —
// and it runs before a user-supplied link is opened. Nothing is
// fetched; the verdict names its reasons.
//
// Paste hygiene strips invisible characters (zero-width, bidi
// overrides, stray controls) that poison search, speech, sync keys
// and prompts, and reports how many were removed. Visible text is
// unchanged. This is hygiene only: no detector-evasion rewriting,
// no "AI likelihood" score — those claims are not made here.

export interface LinkVerdict {
  ok: boolean;
  /** Normalised URL when parseable, else ''. */
  url: string;
  host: string;
  /** 'safe' = no signal found (not a guarantee), 'warn' = lookalike signals. */
  level: 'safe' | 'warn' | 'invalid';
  reasons: string[];
}

// Script ranges that matter for lookalike domains.
const SCRIPTS: [string, RegExp][] = [
  ['Latin', /[A-Za-z\u00C0-\u024F]/],
  ['Cyrillic', /[\u0400-\u04FF]/],
  ['Greek', /[\u0370-\u03FF]/],
  ['Armenian', /[\u0530-\u058F]/],
  ['Cherokee', /[\u13A0-\u13FF]/],
  ['fullwidth', /[\uFF01-\uFF5E]/],
];

// Characters that impersonate Latin letters in domains.
const CONFUSABLES = new Map<string, string>([
  ['\u0430', 'a'], ['\u0435', 'e'], ['\u043E', 'o'], ['\u0440', 'p'],
  ['\u0441', 'c'], ['\u0443', 'y'], ['\u0445', 'x'], ['\u0456', 'i'],
  ['\u0458', 'j'], ['\u0455', 's'], ['\u04BB', 'h'], ['\u0501', 'd'],
  ['\u03B1', 'a'], ['\u03BF', 'o'], ['\u03C1', 'p'], ['\u03BD', 'v'],
  ['\u03BA', 'k'], ['\u03C4', 't'], ['\u03C7', 'x'], ['\u0454', 'e'],
  ['\u1D00', 'a'], ['\u0261', 'g'], ['\u2113', 'l'], ['\u2010', '-'],
  ['\u04CF', 'l'], ['\u0454', 'e'],
]);

// Brand tokens that should be the registrable domain, not a subdomain
// decoration on somebody else's domain (usps.example-ops.com shape).
const BRANDS = [
  'amazon', 'apple', 'google', 'microsoft', 'paypal', 'netflix',
  'facebook', 'instagram', 'whatsapp', 'usps', 'fedex', 'ups', 'dhl',
  'chase', 'wellsfargo', 'bankofamerica', 'citibank', 'coinbase',
  'binance', 'steam', 'spotify', 'youtube', 'github', 'icloud',
];

/** Decode one punycode label (xn--…) for display; '' when undecodable. */
export function decodePunycodeLabel(label: string): string {
  if (!label.toLowerCase().startsWith('xn--')) return label;
  try {
    // URL hostname parsing already punycodes; decode via IDNA in reverse
    // is not exposed, so use the platform decoder when present.
    const dec = (globalThis as { punycode?: { toUnicode(s: string): string } }).punycode;
    return dec ? dec.toUnicode(label) : '';
  } catch { return ''; }
}

export function analyzeLink(raw: string): LinkVerdict {
  const input = String(raw ?? '').trim();
  if (!input) return { ok: false, url: '', host: '', level: 'invalid',
    reasons: ['Nothing to check — paste a link first.'] };
  // Invisible characters in a link are a signal by themselves.
  const hygiene = stripInvisible(input);
  const reasons: string[] = [];
  if (hygiene.removed > 0)
    reasons.push(`${hygiene.removed} invisible character(s) hidden in the link text.`);
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(hygiene.text)
      ? hygiene.text : `https://${hygiene.text}`);
  } catch {
    return { ok: false, url: '', host: '', level: 'invalid',
      reasons: [...reasons, 'That does not parse as a link.'] };
  }
  const badScheme = url.protocol !== 'https:' && url.protocol !== 'http:';
  if (badScheme)
    reasons.push(`Scheme is ${url.protocol} — not a normal web link; it will not be opened from here.`);
  else if (url.protocol === 'http:')
    reasons.push('Plain http, not encrypted — anything typed there can be read in transit.');
  if (url.username || url.password)
    reasons.push('Link carries embedded credentials (user@host shape) — a classic disguise.');
  const host = url.hostname;
  // Check the raw host text too: URL parsing punycodes Unicode hosts,
  // which would hide the very characters we must name.
  const rawHost = (hygiene.text.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .split(/[/?#]/)[0].split('@').pop() ?? '').split(':')[0];
  const labels = rawHost.split('.').filter(Boolean);
  // Percent-encoded Unicode hosts normalise to punycode in url.hostname
  // while rawHost hides it — check the normalised labels too.
  for (const label of host.split('.').filter(Boolean))
    if (label.toLowerCase().startsWith('xn--') &&
        !labels.some((l) => l.toLowerCase() === label.toLowerCase()))
      reasons.push(`Punycode label "${label}" in the normalised host — ` +
        'an internationalised name that can impersonate a Latin one.');
  for (const label of labels) {
    if (label.toLowerCase().startsWith('xn--')) {
      const decoded = decodePunycodeLabel(label);
      reasons.push(`Punycode label "${label}"${decoded ? ` decodes to "${decoded}"` : ''} — ` +
        'an internationalised name that can impersonate a Latin one.');
    }
    const scripts = SCRIPTS.filter(([, re]) => re.test(label)).map(([n]) => n);
    if (scripts.length > 1)
      reasons.push(`Label "${label}" mixes scripts (${scripts.join(' + ')}) — lookalike letters hide here.`);
    for (const ch of label) {
      const impersonates = CONFUSABLES.get(ch.toLowerCase());
      if (impersonates)
        reasons.push(`Character "${ch}" (U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}) ` +
          `impersonates Latin "${impersonates}" in "${label}".`);
    }
    const skeleton = [...label.toLowerCase()]
      .map((ch) => CONFUSABLES.get(ch) ?? ch).join('');
    if (skeleton !== label.toLowerCase() && BRANDS.includes(skeleton))
      reasons.push(`Label "${label}" is a lookalike spelling of "${skeleton}".`);
    if (/\d/.test(label) && /[a-z]/i.test(label)) {
      const swapped = label.toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l');
      const hit = BRANDS.find((b) => swapped.split('-').some((seg) =>
        seg === b || (b.length >= 5 && seg.startsWith(b))));
      if (hit)
        reasons.push(`Label "${label}" uses digit-for-letter swaps (0/o, 1/l) inside a brand-like name ("${hit}").`);
    }
  }
  // Brand in subdomain of a different registrable domain. Multi-label
  // public suffixes (co.uk, com.au, …) make the registrable domain
  // three labels, so www.amazon.co.uk is the brand itself, not a
  // deceptive subdomain of co.uk.
  const hostLabels = host.split('.').filter(Boolean);
  const MULTI_SUFFIX = new Set(['co', 'com', 'org', 'net', 'ac', 'gov', 'edu', 'sch', 'nhs', 'police', 'mod']);
  const suffixLabels = hostLabels.length >= 3 &&
    hostLabels[hostLabels.length - 1].length === 2 &&
    MULTI_SUFFIX.has(hostLabels[hostLabels.length - 2]) ? 3 : 2;
  if (hostLabels.length > suffixLabels) {
    const registrable = hostLabels.slice(-suffixLabels).join('.');
    for (const sub of hostLabels.slice(0, -suffixLabels)) {
      const token = sub.toLowerCase().replace(/[^a-z]/g, '');
      const segments = sub.toLowerCase().split('-');
      const brand = BRANDS.find((b) => segments.includes(b) ||
        (b.length >= 5 && token.startsWith(b)));
      if (brand && !registrable.startsWith(`${brand}.`))
        reasons.push(`"${brand}" appears in a subdomain of ${registrable} — ` +
          'the real site is the registrable domain, not the brand word in front.');
    }
  }
  const registrableLabel = hostLabels[hostLabels.length - suffixLabels] ?? '';
  if (registrableLabel && !BRANDS.includes(registrableLabel)) {
    const brand = BRANDS.find((b) => registrableLabel.split('-').includes(b));
    if (brand)
      reasons.push(`"${brand}" is built into the registrable domain ` +
        `${hostLabels.slice(-suffixLabels).join('.')} — that is not the brand's own domain.`);
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':'))
    reasons.push('Host is a raw IP address, not a named site.');
  const unique = [...new Set(reasons)];
  return {
    ok: unique.length === 0,
    url: url.toString(),
    host,
    level: badScheme ? 'invalid' : unique.length ? 'warn' : 'safe',
    reasons: unique.length ? unique
      : ['No lookalike signals found. That is not a guarantee — a password manager refusing to autofill is another alarm.'],
  };
}

// --- Paste hygiene ------------------------------------------------------

export interface HygieneResult {
  text: string;
  removed: number;
  /** Count per category, only categories that occurred. */
  byCategory: Record<string, number>;
}

const CATEGORIES: [string, RegExp][] = [
  ['zero-width', /[\u200B-\u200D\uFEFF\u2060\u180E]/g],
  ['bidi-override', /[\u202A-\u202E\u2066-\u2069]/g],
  ['soft-hyphen', /\u00AD/g],
  // Controls except tab/newline/carriage-return, which are real text.
  ['control', /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g],
  ['tag-character', /[\u{E0000}-\u{E007F}]/gu],
  ['variation-selector', /[\uFE00-\uFE0F]/g],
];

/**
 * Strip invisible characters; report the count. Visible text —
 * including tabs, newlines, accents and emoji bases — is unchanged.
 * Note: variation selectors are stripped, so emoji presentation may
 * fall back to its default form; that is named in the panel.
 */
export function stripInvisible(source: string): HygieneResult {
  let text = String(source ?? '');
  const byCategory: Record<string, number> = {};
  let removed = 0;
  for (const [name, re] of CATEGORIES) {
    const matches = text.match(re);
    if (matches?.length) {
      byCategory[name] = matches.length;
      removed += matches.length;
      text = text.replace(re, '');
    }
  }
  return { text, removed, byCategory };
}

export function hygieneSummary(r: HygieneResult): string {
  if (!r.removed) return 'No invisible characters found. Text is unchanged.';
  const parts = Object.entries(r.byCategory).map(([k, v]) => `${v} ${k}`);
  return `Removed ${r.removed} invisible character(s): ${parts.join(', ')}. Letters unchanged; emoji sequences and joiner-using scripts may render differently.`;
}
