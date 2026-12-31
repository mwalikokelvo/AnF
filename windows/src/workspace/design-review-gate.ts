/**
 * Design review gate — original, local-only checks for a screen before it
 * ships: colour-token contrast (WCAG), a live type-scale specimen, named
 * design-word / AI-slop heuristics on pasted CSS or copy, pinned review
 * annotations, a storyboard approve-before-render gate, and app-icon size
 * coverage. Pure functions, no network, no copied assets or look: the user
 * pastes their own tokens/copy and gets a verdict plus a receipt.
 *
 * Lessons adopted as principles (not assets): type/colour *systems* with a
 * live preview instead of picked hexes; annotate the interface per frame;
 * name the design word instead of "make it pop"; approve the storyboard
 * grid before rendering; check the details users notice before shipping.
 */

export type Severity = 'blocker' | 'warn' | 'info';

export interface Finding {
  severity: Severity;
  rule: string;
  message: string;
}

export interface ColourToken {
  name: string;
  value: string;
  rgb: [number, number, number];
}

export interface ContrastResult {
  fg: string;
  bg: string;
  ratio: number;
  aaNormal: boolean;
  aaLarge: boolean;
}

export interface Annotation {
  id: number;
  frame: string;
  x: number; // percent 0..100
  y: number; // percent 0..100
  note: string;
  severity: Severity;
  resolved: boolean;
}

export interface StoryFrame {
  title: string;
  shot: string;
  seconds: number;
  approved: boolean;
}

export interface GateInput {
  tokenCss: string;
  copyOrCss: string;
  basePx: number;
  ratio: number;
  iconSourcePx: number;
  annotations: Annotation[];
  frames: StoryFrame[];
}

export interface GateResult {
  ready: boolean;
  tokens: ColourToken[];
  contrasts: ContrastResult[];
  typeScale: { step: string; px: number }[];
  iconSizes: number[];
  findings: Finding[];
  openBlockers: number;
  unapprovedFrames: number;
  totalSeconds: number;
}

const MAX_INPUT = 20000;
const MAX_NOTE = 280;

/** Parse #rgb, #rrggbb, #rrggbbaa (alpha ignored, noted by caller) and rgb(). */
export function parseColour(raw: string): [number, number, number] | null {
  const v = raw.trim().toLowerCase();
  const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hex) {
    const s = hex[1];
    if (s.length === 3) {
      return [0, 1, 2].map((i) => parseInt(s[i] + s[i], 16)) as [number, number, number];
    }
    return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) as [number, number, number];
  }
  const rgb = v.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/);
  if (rgb) {
    const parts = [1, 2, 3].map((i) => Number(rgb[i]));
    if (parts.every((n) => n >= 0 && n <= 255)) return parts as [number, number, number];
  }
  return null;
}

function luminance([r, g, b]: [number, number, number]): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** WCAG 2.x contrast ratio, 1..21. */
export function contrastRatio(
  a: [number, number, number],
  b: [number, number, number],
): number {
  return Math.round(rawContrast(a, b) * 100) / 100;
}

function rawContrast(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Extract `--name: colour;` custom properties. Non-colour tokens are
 * skipped (never echoed back), duplicates keep the last value and warn —
 * that is what the browser would do, so the gate must match it.
 */
export function parseTokens(css: string): { tokens: ColourToken[]; findings: Finding[] } {
  const findings: Finding[] = [];
  const byName = new Map<string, ColourToken>();
  if (css.length > MAX_INPUT) findings.push({severity: 'blocker', rule: 'input-limit', message: 'Token input exceeds 20,000 characters; the checked prefix is incomplete.'});
  const text = css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, '').slice(0, MAX_INPUT);
  const re = /--([a-z0-9-]+)\s*:\s*([^;{}]+);/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const name = m[1].toLowerCase();
    const value = m[2].trim();
    const rgb = parseColour(value);
    if (!rgb) continue;
    if (byName.has(name)) {
      findings.push({
        severity: 'warn',
        rule: 'duplicate-token',
        message: `--${name} is defined more than once; the last value wins in the browser, so the gate checked the last one.`,
      });
    }
    if (/^#[0-9a-f]{8}$/i.test(value) || /^rgba\(/i.test(value)) {
      findings.push({
        severity: 'info',
        rule: 'alpha-token',
        message: `--${name} has alpha; contrast was checked as if fully opaque — verify it over its real background.`,
      });
    }
    byName.set(name, { name, value, rgb });
  }
  if (byName.size === 0) {
    findings.push({
      severity: 'blocker',
      rule: 'no-tokens',
      message: 'No colour tokens found. Paste CSS custom properties like --ink:#edf4ef; --bg:#101e21;',
    });
  }
  return { tokens: [...byName.values()], findings };
}

const PAIRS: [string, string][] = [
  ['ink', 'bg'],
  ['ink', 'surface'],
  ['muted', 'bg'],
  ['muted', 'surface'],
  ['accent-ink', 'accent'],
  ['accent', 'bg'],
];

export function checkContrasts(tokens: ColourToken[]): {
  contrasts: ContrastResult[];
  findings: Finding[];
} {
  const byName = new Map(tokens.map((t) => [t.name, t]));
  const contrasts: ContrastResult[] = [];
  const findings: Finding[] = [];
  for (const [fgName, bgName] of PAIRS) {
    const fg = byName.get(fgName);
    const bg = byName.get(bgName);
    if (!fg || !bg) continue;
    const exact = rawContrast(fg.rgb, bg.rgb);
    const ratio = Math.floor(exact * 100) / 100;
    const result: ContrastResult = {
      fg: fgName,
      bg: bgName,
      ratio,
      aaNormal: exact >= 4.5,
      aaLarge: exact >= 3,
    };
    contrasts.push(result);
    if (!result.aaNormal) {
      findings.push({
        severity: result.aaLarge ? 'warn' : 'blocker',
        rule: 'contrast',
        message:
          `--${fgName} on --${bgName} is ${ratio}:1 — ` +
          (result.aaLarge
            ? 'passes AA for large text only (needs 4.5:1 for body text).'
            : 'fails AA even for large text (needs 3:1, body text 4.5:1).'),
      });
    }
  }
  if (tokens.length > 0 && contrasts.length === 0) {
    findings.push({
      severity: 'warn',
      rule: 'no-known-pairs',
      message:
        'Tokens parsed, but none of the checked pairs (--ink/--muted/--accent-ink on --bg/--surface/--accent) were present, so no contrast was verified.',
    });
  }
  return { contrasts, findings };
}

/** Modular type scale specimen; body step is the base size. */
export function typeScale(basePx: number, ratio: number): { step: string; px: number }[] {
  const base = Math.min(24, Math.max(10, Number.isFinite(basePx) ? basePx : 16));
  const r = Math.min(1.618, Math.max(1.05, Number.isFinite(ratio) ? ratio : 1.25));
  const steps: [string, number][] = [
    ['caption', -1],
    ['body', 0],
    ['lead', 1],
    ['h3', 2],
    ['h2', 3],
    ['h1', 4],
  ];
  return steps.map(([step, n]) => ({ step, px: Math.round(base * Math.pow(r, n) * 10) / 10 }));
}

/**
 * Named design words to use instead of vague asks, plus slop tells.
 * Heuristics on pasted text only — labelled as such in every message.
 */
export const DESIGN_WORDS: { vague: string; instead: string }[] = [
  { vague: 'make it pop', instead: 'visual hierarchy: one dominant element, the rest quieter' },
  { vague: 'beautiful', instead: 'name the style and the spacing/typography rules that make it so' },
  { vague: 'modern', instead: 'name the concrete style (e.g. flat, glass, brutalist) and its tokens' },
  { vague: 'clean', instead: 'say what is removed: fewer borders, more whitespace, one accent' },
  { vague: 'dropdown', instead: 'name the control: select, combobox, menu, or disclosure' },
  { vague: 'make it look better', instead: 'critique first: hierarchy, contrast, alignment, then polish' },
];

const SLOP_PATTERNS: { rule: string; re: RegExp; message: string }[] = [
  {
    rule: 'gradient-text',
    re: /background-clip\s*:\s*text|-webkit-text-fill-color\s*:\s*transparent/i,
    message: 'Gradient-clipped headline text is a common AI-generated tell; solid ink with real hierarchy reads as designed.',
  },
  {
    rule: 'purple-blue-gradient',
    re: /linear-gradient\([^)]*(#7c3aed|#8b5cf6|#6366f1|#3b82f6|purple|violet)[^)]*(#3b82f6|#06b6d4|blue|cyan)/i,
    message: 'Purple-to-blue gradient is a default AI palette tell; pick colours from the token system instead.',
  },
  {
    rule: 'generic-fade-up',
    re: /fade[-_ ]?up|translateY\(\s*(2[0-9]|3[0-9])px\s*\)[^}]*opacity\s*:\s*0/i,
    message: 'Generic fade-up on everything is a motion tell; name the motion per element (or none) and honour reduced-motion.',
  },
  {
    rule: 'lorem',
    re: /lorem ipsum/i,
    message: 'Placeholder lorem text still present — real copy changes layout; check with the real words.',
  },
  {
    rule: 'blur-overuse',
    re: /backdrop-filter\s*:\s*blur\(\s*([2-9][0-9]|[0-9]{3,})px/i,
    message: 'Heavy progressive/backdrop blur can hurt legibility and frame rate; verify text over it still passes contrast.',
  },
];

export function scanCopy(text: string): Finding[] {
  const findings: Finding[] = [];
  if (text.length > MAX_INPUT) findings.push({severity: 'blocker', rule: 'input-limit', message: 'Copy/CSS exceeds 20,000 characters; the checked prefix is incomplete.'});
  const sample = text.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, '').slice(0, MAX_INPUT);
  if (!sample.trim()) return findings;
  for (const p of SLOP_PATTERNS) {
    if (p.re.test(sample)) {
      findings.push({ severity: 'warn', rule: p.rule, message: p.message + ' (heuristic on pasted text)' });
    }
  }
  const lower = sample.toLowerCase();
  for (const w of DESIGN_WORDS) {
    if (lower.includes(w.vague)) {
      findings.push({
        severity: 'info',
        rule: 'vague-word',
        message: `“${w.vague}” is not an instruction an agent can execute — say instead: ${w.instead}.`,
      });
    }
  }
  if (/font-variant-numeric/.test(lower) === false && /\b\d{1,3}(,\d{3})+\b|\$\s?\d/.test(sample)) {
    findings.push({
      severity: 'info',
      rule: 'tabular-numbers',
      message: 'Numbers that align in columns need tabular figures (font-variant-numeric: tabular-nums) or they jitter as they change. (heuristic)',
    });
  }
  return findings;
}

/** Validate + normalise one pinned annotation. Returns null when unusable. */
export function makeAnnotation(
  id: number,
  frame: string,
  x: number,
  y: number,
  note: string,
  severity: Severity,
): Annotation | null {
  const clean = note.trim().slice(0, MAX_NOTE);
  if (!clean || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    id,
    frame: (frame.trim() || 'screen').slice(0, 60),
    x: Math.round(Math.min(100, Math.max(0, x)) * 10) / 10,
    y: Math.round(Math.min(100, Math.max(0, y)) * 10) / 10,
    note: clean,
    severity: ['blocker', 'warn', 'info'].includes(severity) ? severity : 'warn',
    resolved: false,
  };
}

/** Parse storyboard lines: "Title | shot | seconds" (shot/seconds optional). */
export function parseFrames(text: string): StoryFrame[] {
  if (text.length > MAX_INPUT) throw new Error('Storyboard exceeds 20,000 characters. Split it before review.');
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length > 24) throw new Error('Storyboard has more than 24 frames. Split it before review; no frames were approved.');
  return lines.map((line) => {
      const parts = line.split('|').map((s) => s.trim());
      const [title, shot, secs] = parts;
      if (parts.length > 3 || title.length > 80 || (shot ?? '').length > 40) throw new Error('Storyboard frame has too many fields or exceeds title/shot limits. Shorten it before review.');
      const seconds = secs ? Number(secs) : 3;
      if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 60) throw new Error('A storyboard frame must have a duration greater than 0 and at most 60 seconds. Review the actual duration before approval.');
      return {
        title: title || 'Untitled frame',
        shot: shot || 'wide',
        seconds,
        approved: false,
      };
    });
}

const ICON_SIZES = [16, 32, 48, 64, 128, 192, 256, 512];

/** Icon sizes a source image can honestly supply without upscaling. */
export function iconCoverage(sourcePx: number): { sizes: number[]; findings: Finding[] } {
  const findings: Finding[] = [];
  if (!Number.isFinite(sourcePx) || sourcePx <= 0) return { sizes: [], findings };
  const sizes = ICON_SIZES.filter((s) => s <= sourcePx);
  if (sourcePx < 512) {
    findings.push({
      severity: 'warn',
      rule: 'icon-source',
      message: `Icon source is ${Math.round(sourcePx)}px; sizes above that (${ICON_SIZES.filter((s) => s > sourcePx).join(', ')}) would be upscaled and soft. Supply a 512px+ master.`,
    });
  }
  return { sizes, findings };
}

/** Run every check and decide: ready only with no blockers anywhere. */
export function runGate(input: GateInput): GateResult {
  const { tokens, findings: tokenFindings } = parseTokens(input.tokenCss);
  const { contrasts, findings: contrastFindings } = checkContrasts(tokens);
  const scale = typeScale(input.basePx, input.ratio);
  const { sizes, findings: iconFindings } = iconCoverage(input.iconSourcePx);
  const findings: Finding[] = [
    ...tokenFindings,
    ...contrastFindings,
    ...scanCopy(input.copyOrCss),
    ...iconFindings,
  ];
  const body = scale.find((s) => s.step === 'body');
  if (body && body.px < 14) {
    findings.push({
      severity: 'warn',
      rule: 'body-size',
      message: `Body text at ${body.px}px is below the 14px floor most readers need on a phone.`,
    });
  }
  const openBlockers = input.annotations.filter((a) => !a.resolved && a.severity === 'blocker').length;
  const openNotes = input.annotations.filter((a) => !a.resolved && a.severity !== 'blocker').length;
  if (openBlockers > 0) {
    findings.push({
      severity: 'blocker',
      rule: 'open-annotations',
      message: `${openBlockers} blocker annotation(s) still open on the review pins.`,
    });
  }
  if (openNotes > 0) {
    findings.push({
      severity: 'info',
      rule: 'open-notes',
      message: `${openNotes} non-blocker annotation(s) still open — ship decision is yours, they are listed in the receipt.`,
    });
  }
  const unapprovedFrames = input.frames.filter((f) => !f.approved).length;
  const totalSeconds = input.frames.reduce((sum, f) => sum + f.seconds, 0);
  if (input.frames.length > 0 && unapprovedFrames > 0) {
    findings.push({
      severity: 'blocker',
      rule: 'storyboard-gate',
      message: `${unapprovedFrames} of ${input.frames.length} storyboard frame(s) not approved — approve the grid before rendering, not after.`,
    });
  }
  const ready = !findings.some((f) => f.severity === 'blocker');
  return {
    ready,
    tokens,
    contrasts,
    typeScale: scale,
    iconSizes: sizes,
    findings,
    openBlockers,
    unapprovedFrames,
    totalSeconds,
  };
}

const CREDENTIAL_SHAPED = /\b(sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{8,}|Bearer\s+[A-Za-z0-9._-]{8,}|AKIA[0-9A-Z]{12,})/g;

/** Escape user text for the markdown receipt; redact credential-shaped text. */
export function receiptText(raw: string): string {
  return raw
    .replace(CREDENTIAL_SHAPED, '[redacted credential-shaped text]')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
}

/** Markdown receipt for today's log / download. Raw pastes are never included. */
export function gateReceipt(
  result: GateResult,
  annotations: Annotation[],
  frames: StoryFrame[],
  date: string,
): string {
  const lines: string[] = [
    `## Design review gate — ${date}`,
    '',
    `Verdict: **${result.ready ? 'READY' : 'NOT READY'}** ` +
      `(${result.findings.filter((f) => f.severity === 'blocker').length} blocker(s), ` +
      `${result.findings.filter((f) => f.severity === 'warn').length} warning(s))`,
    '',
    '### Colour tokens checked',
    ...(result.tokens.length
      ? result.tokens.map((t) => `- --${t.name}: ${t.value}`)
      : ['- none parsed']),
    '',
    '### Contrast (WCAG)',
    ...(result.contrasts.length
      ? result.contrasts.map(
          (c) =>
            `- --${c.fg} on --${c.bg}: ${c.ratio}:1 — AA body ${c.aaNormal ? 'pass' : 'FAIL'}, AA large ${c.aaLarge ? 'pass' : 'FAIL'}`,
        )
      : ['- no known pairs present']),
    '',
    '### Type scale',
    ...result.typeScale.map((s) => `- ${s.step}: ${s.px}px`),
  ];
  if (result.iconSizes.length) {
    lines.push('', `### Icon sizes honestly covered`, `- ${result.iconSizes.join(', ')}px`);
  }
  if (frames.length) {
    lines.push(
      '',
      `### Storyboard (${result.totalSeconds}s total, approve before render)`,
      ...frames.map(
        (f, i) =>
          `- [${f.approved ? 'x' : ' '}] ${i + 1}. ${receiptText(f.title)} — ${receiptText(f.shot)}, ${f.seconds}s`,
      ),
    );
  }
  if (annotations.length) {
    lines.push(
      '',
      '### Review pins',
      ...annotations.map(
        (a) =>
          `- [${a.resolved ? 'x' : ' '}] ${a.severity} · ${receiptText(a.frame)} @ ${a.x}%,${a.y}% — ${receiptText(a.note)}`,
      ),
    );
  }
  lines.push(
    '',
    '### Findings',
    ...(result.findings.length
      ? result.findings.map((f) => `- ${f.severity} (${f.rule}): ${receiptText(f.message)}`)
      : ['- none']),
    '',
    '_Local check only: pasted tokens/copy were not sent anywhere, and the raw paste is not in this receipt._',
  );
  return lines.join('\n');
}
