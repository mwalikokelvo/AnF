/**
 * Voice Studio core — original, local-first text-to-speech studio logic.
 *
 * Pattern adopted from studying free cloud TTS tools (voice library with
 * search/filter/preview, character caps with chunk-and-stitch, pause tags,
 * speaking styles, file-to-speech, own-voice clone consent, voice design
 * briefs, dubbing/transcription/music job packets, licence receipts).
 * Nothing here calls a cloud service, solves a captcha, or uploads text.
 * Device voices are stock voices — never the user's voice pack, and a
 * clone/design packet is a job description, not rendered audio.
 */

export interface ScriptChunk {
  index: number;
  text: string;
  speaker: string | null;
  pauseAfterMs: number;
}

export interface VoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

export interface ServiceTruth {
  name: string;
  videoClaim: string;
  checked: string;
  verdict: 'mostly-true' | 'misleading' | 'false-for-publishing';
  limits: string;
}

/** Claims from the studied reel, checked against primary pages (Dec 23-27). */
export const SERVICE_TRUTH: ServiceTruth[] = [
  {
    name: 'Speechma',
    videoClaim: '400+ voices, 60 languages, unlimited, no sign-up',
    checked: 'Primary FAQ (crawled Dec 23): 2,300+ voices, 75+ languages, no account, MP3 download, commercial use included.',
    verdict: 'mostly-true',
    limits: '2,000 characters per conversion (1,000 character voices), a 5-digit security code every generation, ads. "Unlimited" means unlimited conversions with manual stitching; automation/captcha-solving is banned, the API is paid.',
  },
  {
    name: 'Lovevoice',
    videoClaim: 'Nearly 300 voices, 70+ languages, unlimited usage at no cost',
    checked: 'Homepage counts match (~300 voices, 70+ languages); pricing is one-time character packs, commercial rights on paid packs.',
    verdict: 'misleading',
    limits: 'Free guest box is 1,000 characters and asks sign-in for more; no published free daily allowance. Paid packs: 1 character = 1 credit, MP3 only, files stored 24 hours, 20,000 characters per conversion.',
  },
  {
    name: 'NaturalReader',
    videoClaim: '200+ natural voices and clone your own voice',
    checked: 'Voice library and cloning exist; free tier is personal listening with daily character caps and no MP3 export.',
    verdict: 'false-for-publishing',
    limits: 'Publishing (YouTube/podcast/classroom) needs the separate Commercial product with per-character credits. Clone requires informed consent/authorization evidence.',
  },
];

export const STYLE_PRESETS = [
  { id: 'natural', label: 'Natural', rate: 1, pitch: 1 },
  { id: 'narrator', label: 'Narrator', rate: 0.92, pitch: 0.95 },
  { id: 'storyteller', label: 'Storyteller', rate: 0.95, pitch: 1.05 },
  { id: 'newsreader', label: 'Newsreader', rate: 1.05, pitch: 1 },
  { id: 'trailer', label: 'Trailer', rate: 0.85, pitch: 0.8 },
  { id: 'cheerful', label: 'Cheerful', rate: 1.08, pitch: 1.15 },
  { id: 'whisper', label: 'Whisper-soft', rate: 0.9, pitch: 1.1 },
] as const;

const BREAK_RE = /\[break\s+(\d+(?:\.\d+)?)\s*(ms|s)\]/gi;

/** Split a script into speakable chunks, honouring [break 2s] pause tags
 *  and "Speaker: line" dialogue. Long sentences split at clause marks,
 *  then spaces, then hard — a chunk never exceeds maxChars. */
export function chunkScript(input: string, maxChars = 1800): ScriptChunk[] {
  const cap = Math.max(80, Math.min(20000, Math.floor(maxChars) || 1800));
  const chunks: ScriptChunk[] = [];
  const push = (text: string, speaker: string | null, pauseAfterMs: number) => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (clean) chunks.push({ index: chunks.length, text: clean, speaker, pauseAfterMs });
    else if (pauseAfterMs > 0 && chunks.length) {
      chunks[chunks.length - 1].pauseAfterMs += pauseAfterMs;
    }
  };
  for (const rawLine of String(input ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const dialogue = line.match(/^([A-Z][\w' -]{0,24}):\s+(.+)$/);
    const labelOnly = dialogue && /^(note|warning|chapter|part|step|example|tip)$/i.test(dialogue[1].trim());
    const speaker = dialogue && !labelOnly ? dialogue[1].trim() : null;
    const body = dialogue && !labelOnly ? dialogue[2] : line;
    // Split out pause tags first so they attach to the preceding chunk.
    const parts: { text: string; pause: number }[] = [];
    let last = 0;
    for (const m of body.matchAll(BREAK_RE)) {
      const ms = m[2].toLowerCase() === 's' ? Number(m[1]) * 1000 : Number(m[1]);
      parts.push({ text: body.slice(last, m.index), pause: Math.min(10000, ms) });
      last = (m.index ?? 0) + m[0].length;
    }
    parts.push({ text: body.slice(last), pause: 0 });
    for (const part of parts) {
      const sentences = part.text.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g) ?? [];
      let buffer = '';
      const flush = (pause: number) => { push(buffer, speaker, pause); buffer = ''; };
      for (const sentence of sentences) {
        let rest = sentence.trim();
        while (rest.length > cap) {
          if (buffer) flush(0);
          let cut = Math.max(rest.lastIndexOf(', ', cap), rest.lastIndexOf('; ', cap), rest.lastIndexOf(' ', cap));
          if (cut < cap * 0.4) cut = cap;
          push(rest.slice(0, cut + 1), speaker, 0);
          rest = rest.slice(cut + 1).trim();
        }
        if (buffer && buffer.length + 1 + rest.length > cap) flush(0);
        buffer = buffer ? `${buffer} ${rest}` : rest;
      }
      flush(part.pause);
    }
  }
  return chunks.map((c, i) => ({ ...c, index: i }));
}

/** Apply "word = respelling" pronunciation lines (one per line). */
export function applyPronunciations(text: string, lines: string): string {
  let out = String(text ?? '');
  for (const line of String(lines ?? '').split(/\r?\n/)) {
    const m = line.match(/^\s*(.+?)\s*=\s*(.+?)\s*$/);
    if (!m) continue;
    const escaped = m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), m[2]);
  }
  return out;
}

export interface ScriptEstimate {
  characters: number;
  words: number;
  minutes: number;
  chunksAt2000: number;
  chunksAt1000: number;
  lovevoiceCredits: number;
  naturalReaderCredits: [number, number];
}

export function estimateScript(text: string, rate = 1): ScriptEstimate {
  const clean = String(text ?? '').replace(BREAK_RE, ' ').trim();
  const characters = clean.length;
  const words = clean ? clean.split(/\s+/).length : 0;
  const safeRate = Math.min(2, Math.max(0.5, rate || 1));
  return {
    characters,
    words,
    minutes: words / (150 * safeRate),
    chunksAt2000: Math.ceil(characters / 2000) || 0,
    chunksAt1000: Math.ceil(characters / 1000) || 0,
    lovevoiceCredits: characters,
    naturalReaderCredits: [characters, characters * 20],
  };
}

export function filterVoices<T extends VoiceLike>(
  voices: T[],
  opts: { query?: string; lang?: string; localOnly?: boolean; favourites?: string[] } = {},
): T[] {
  const q = (opts.query ?? '').trim().toLowerCase();
  const lang = (opts.lang ?? '').trim().toLowerCase();
  const favs = new Set(opts.favourites ?? []);
  return voices
    .filter((v) => !q || `${v.name} ${v.lang}`.toLowerCase().includes(q))
    .filter((v) => !lang || v.lang.toLowerCase().startsWith(lang))
    .filter((v) => !opts.localOnly || v.localService)
    .sort((a, b) =>
      Number(favs.has(b.name)) - Number(favs.has(a.name)) ||
      Number(b.default ?? false) - Number(a.default ?? false) ||
      a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
}

export function voiceLanguages(voices: VoiceLike[]): string[] {
  return [...new Set(voices.map((v) => v.lang.split('-')[0].toLowerCase()))].sort();
}

/** The panel promises "Nothing is uploaded", so synthesis — not just the
 *  displayed list — is local-only. Resolve the voice for ONE utterance:
 *  a named selection must exist and be on-device (no silent fallback to a
 *  network or browser-default voice); with no selection, a known on-device
 *  voice is chosen explicitly (local default first) and named to the user.
 *  Anything else is an error and nothing is spoken. */
export function resolveLocalVoice<T extends VoiceLike>(
  voices: T[], selectedName: string,
): { voice: T; error?: undefined } | { voice?: undefined; error: string } {
  const wanted = selectedName.trim();
  if (wanted) {
    const found = voices.find((v) => v.name === wanted);
    if (!found) {
      return { error: `Selected voice “${wanted}” is not available on this device — nothing was spoken. Pick an on-device voice.` };
    }
    if (!found.localService) {
      return { error: `“${found.name}” is a network voice — speaking with it could send your script off this device, so it is never used here. Pick an on-device voice.` };
    }
    return { voice: found };
  }
  const local = voices.filter((v) => v.localService);
  const chosen = local.find((v) => v.default) ?? local[0];
  if (!chosen) {
    return { error: 'No on-device voice is available, so nothing was spoken — a network or unknown default voice would break the nothing-uploaded promise. Export the packet instead.' };
  }
  return { voice: chosen };
}

/** Freeze the queue approved at Play time. Editing/importing mid-run
 *  refreshes the preview chunks but must never substitute what remains
 *  to be spoken. */
export function snapshotQueue(chunks: ScriptChunk[]): readonly ScriptChunk[] {
  return Object.freeze(chunks.map((c) => Object.freeze({ ...c })));
}

export type UtteranceOutcome = 'ended' | 'error';

/** Where playback goes after one utterance. Only a clean end advances;
 *  an error stops the queue where it is — it never marches on to a
 *  dishonest "Finished". */
export function playbackStep(
  index: number, total: number, outcome: UtteranceOutcome,
): { action: 'next'; index: number } | { action: 'finished' } | { action: 'stopped-error'; index: number } {
  if (outcome === 'error') return { action: 'stopped-error', index };
  return index + 1 >= total ? { action: 'finished' } : { action: 'next', index: index + 1 };
}

/** Import plain-text family files; subtitle timing and HTML tags stripped.
 *  PDF/DOC need a real extractor elsewhere — refused honestly, not faked. */
export function extractImportText(fileName: string, content: string): { text: string; error?: string } {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  const raw = String(content ?? '');
  if (['txt', 'md', 'markdown'].includes(ext)) {
    return { text: raw.replace(/^#{1,6}\s+/gm, '').replace(/\*\*([^*]+)\*\*/g, '$1').trim() };
  }
  if (ext === 'srt' || ext === 'vtt') {
    const text = raw.split(/\r?\n/)
      .filter((l) => l.trim() && !/^\d+$/.test(l.trim()) && !l.includes('-->') && l.trim() !== 'WEBVTT')
      .join(' ').replace(/\s+/g, ' ').trim();
    return { text };
  }
  if (ext === 'html' || ext === 'htm') {
    return { text: raw.replace(/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi, ' ').replace(/<style\b[^>]*>[\s\S]*?<\/style\b[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() };
  }
  return { text: '', error: `.${ext || '?'} import is not built here — paste the text, or import .txt/.md/.srt/.vtt/.html. PDF/DOC extraction belongs to the reader lane.` };
}

export interface CloneCheck { ok: boolean; errors: string[]; warnings: string[] }

/** Own-voice clone gate: consent first, sample shape second. No sample is
 *  uploaded by this code; it only validates and writes the job packet. */
export function validateCloneSample(opts: {
  seconds?: number; sizeBytes?: number; consent: boolean; ownVoice: boolean; language: string;
}): CloneCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!opts.consent) errors.push('Consent not recorded — cloning stops here.');
  if (!opts.ownVoice) errors.push('Only your own voice, or a voice with clear written permission. No impersonation.');
  if (!opts.language.trim()) errors.push('Pick the primary language/accent of the sample.');
  if (opts.seconds === undefined) warnings.push('Sample length unknown — record or pick a file so it can be checked.');
  else if (opts.seconds < 5) errors.push(`Sample is ${opts.seconds.toFixed(1)}s — engines want 5-30s of clear speech.`);
  else if (opts.seconds > 120) warnings.push('Sample over 2 minutes — trim to the clearest 30s.');
  if (opts.sizeBytes !== undefined && opts.sizeBytes > 25 * 1024 * 1024) {
    warnings.push('Sample over 25 MB — a smaller MP3/WAV is plenty.');
  }
  return { ok: errors.length === 0, errors, warnings };
}

export function designBrief(opts: {
  age?: string; gender?: string; tone?: string; accent?: string; mood?: string; language: string; script: string;
}): string {
  const desc = [opts.age, opts.gender, opts.tone, opts.accent, opts.mood].filter(Boolean).join(', ') || 'not described yet';
  return [
    '# Voice design brief (original voice, no real person)',
    `Description: ${desc}`,
    `Language: ${opts.language || 'not set'}`,
    `Script characters: ${opts.script.trim().length}`,
    '',
    '## Script', opts.script.trim() || '(empty)',
    '',
    'Engine: not bundled in this panel. Render with a local engine or a',
    'service whose terms you have snapshotted; label output synthetic.',
  ].join('\n');
}

export type JobKind = 'clone' | 'voice-changer' | 'dub' | 'transcribe' | 'music' | 'song' | 'sfx' | 'vocal-remove' | 'voice-cover';

export const JOB_LIMITS: Record<JobKind, string> = {
  clone: 'Sample 5-30s, script up to ~1,000 characters per render on studied services.',
  'voice-changer': 'Source recording up to ~2 minutes plus a 5-30s target sample.',
  dub: 'Short clips dub fastest; studied services cap uploads around 60 MB / a few minutes.',
  transcribe: 'Studied free lane caps audio at ~2 minutes; local Whisper has no such cap.',
  music: 'Instrumental 30s-8min on studied services; original/licensed reference only.',
  song: 'Own lyrics or topic-written lyrics; check language support before rendering.',
  sfx: 'Short clips (3-15s) from a text description.',
  'vocal-remove': 'Song/video up to ~2 minutes on studied services; only rights-held audio.',
  'voice-cover': 'Re-singing is heavy and slow; only upload songs you hold rights to.',
};

export function jobPacket(kind: JobKind, fields: Record<string, string>): string {
  const rows = Object.entries(fields).filter(([, v]) => v.trim())
    .map(([k, v]) => `- ${k}: ${v.trim()}`);
  return [
    `# Voice job packet — ${kind}`,
    `Known limits: ${JOB_LIMITS[kind]}`,
    ...(rows.length ? rows : ['- (no details filled in yet)']),
    '',
    'Status: packet only. No engine ran, nothing was uploaded, no audio',
    'was rendered by this panel. Route to a local engine or a service',
    'whose licence terms are snapshotted in the receipt below.',
  ].join('\n');
}

function srtTime(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60,
    s = Math.floor(ms / 1000) % 60, milli = ms % 1000;
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(milli, 3)}`;
}

/** Estimated subtitle timing from word count — labelled estimate, since
 *  device speech timing is only known while it plays. */
export function buildSrt(chunks: ScriptChunk[], rate = 1): string {
  const safeRate = Math.min(2, Math.max(0.5, rate || 1));
  let cursor = 0;
  return chunks.map((c, i) => {
    const words = c.text.split(/\s+/).filter(Boolean).length;
    const dur = Math.max(0.8, words / (2.5 * safeRate));
    const block = `${i + 1}\n${srtTime(cursor)} --> ${srtTime(cursor + dur)}\n${c.speaker ? `${c.speaker}: ` : ''}${c.text}`;
    cursor += dur + c.pauseAfterMs / 1000;
    return block;
  }).join('\n\n');
}

export function licenceReceipt(opts: {
  title: string; voiceName: string; source: 'device' | 'cloud-stock' | 'clone' | 'designed';
  characters: number; dateIso: string; termsNote?: string;
}): string {
  const label = {
    device: 'Device stock voice — synthetic, not a voice pack, not a real person.',
    'cloud-stock': 'Cloud stock voice — synthetic; text left the device; terms snapshot required.',
    clone: 'Cloned voice — consent recorded before rendering; label synthetic wherever published.',
    designed: 'Designed original voice — synthetic, no real person imitated.',
  }[opts.source];
  return [
    `# Voice receipt — ${opts.title || 'untitled'}`,
    `Date: ${opts.dateIso}`,
    `Voice: ${opts.voiceName || 'not chosen'}`,
    `Source: ${opts.source}`,
    `Label: ${label}`,
    `Characters: ${opts.characters}`,
    `Terms: ${opts.termsNote?.trim() || 'no cloud terms — rendered/played locally'}`,
    'Rights in the script itself stay with its owner; this receipt covers',
    'the voice route only.',
  ].join('\n');
}

export interface HistoryEntry { title: string; characters: number; voice: string; at: string }
const HISTORY_KEY = 'anf.voice-studio.history.v1';
const FAV_KEY = 'anf.voice-studio.favourites.v1';

export function loadHistory(storage: Pick<Storage, 'getItem'>): HistoryEntry[] {
  try {
    const parsed = JSON.parse(storage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.title === 'string').slice(0, 30) : [];
  } catch { return []; }
}

export function addHistory(storage: Pick<Storage, 'getItem' | 'setItem'>, entry: HistoryEntry): HistoryEntry[] {
  const next = [entry, ...loadHistory(storage)].slice(0, 30);
  storage.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function loadFavourites(storage: Pick<Storage, 'getItem'>): string[] {
  try {
    const parsed = JSON.parse(storage.getItem(FAV_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch { return []; }
}

export function toggleFavourite(storage: Pick<Storage, 'getItem' | 'setItem'>, name: string): string[] {
  const current = loadFavourites(storage);
  const next = current.includes(name) ? current.filter((n) => n !== name) : [...current, name];
  storage.setItem(FAV_KEY, JSON.stringify(next));
  return next;
}
