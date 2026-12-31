/**
 * Competitor-radar slices, original and local-only: absolute timestamp
 * media commands, offline playlist editing helpers, a personal listening
 * story, share-card text, narration presets, home-feed dismissals and the
 * AI-features user toggle. Pure functions; UI wiring lives in the surfaces
 * that own playback, home and settings.
 */

/** "go to 1:23", "jump to 1:02:03", "seek to 90 seconds",
 * "skip to 2 minutes 10 seconds" -> absolute seconds. Null otherwise.
 * A bare "at 1:23" is not a media command (it is a reminder time). */
export function parseTimestampCommand(said: string): number | null {
  const s = said.toLowerCase().replace(/[.!?]+$/, '').trim();
  const verb = /^(?:go|jump|seek|skip|move|fast[- ]?forward|rewind)\s+to\s+(?:the\s+)?(.+)$/.exec(s);
  if (!verb) return null;
  const rest = verb[1].trim();
  const clock = /^(\d{1,3}):([0-5]\d)(?::([0-5]\d))?$/.exec(rest);
  if (clock) {
    const a = Number(clock[1]), b = Number(clock[2]), c = clock[3] === undefined ? null : Number(clock[3]);
    return c === null ? a * 60 + b : a * 3600 + b * 60 + c;
  }
  const words = /^(?:(\d{1,4})\s*(?:hours?|hrs?|h))?\s*(?:(\d{1,4})\s*(?:minutes?|mins?|m))?\s*(?:(\d{1,4})\s*(?:seconds?|secs?|s))?$/.exec(rest);
  if (words && (words[1] || words[2] || words[3])) {
    const total = Number(words[1] || 0) * 3600 + Number(words[2] || 0) * 60 + Number(words[3] || 0);
    return total > 0 && total <= 24 * 3600 ? total : null;
  }
  return null;
}

export function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return (h ? h + ':' : '') + mm + ':' + String(sec).padStart(2, '0');
}

/** Move one id up/down in a playlist order. Returns a new order; a move
 * past either end (or an unknown id) returns the order unchanged. */
export function moveInOrder(order: string[], id: string, direction: -1 | 1): string[] {
  const i = order.indexOf(id), j = i + direction;
  if (i < 0 || j < 0 || j >= order.length) return [...order];
  const next = [...order];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** A usable playlist name, or null: trimmed, 1-80 chars, no control chars. */
export function playlistName(value: string): string | null {
  const name = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return name && name.length <= 80 ? name : null;
}

export interface ListeningStoryInput {
  totalSeconds: number;
  topTitle?: string;
  topArtist?: string;
  topGenre?: string;
  distinctTracks: number;
}

/** A personal listening story from local totals only. Empty when nothing
 * was heard — no invented story. */
export function listeningStory(input: ListeningStoryInput): string[] {
  if (!Number.isFinite(input.totalSeconds) || input.totalSeconds < 60) return [];
  const minutes = Math.floor(input.totalSeconds / 60);
  const lines = [
    minutes >= 60
      ? `You have listened for ${Math.floor(minutes / 60)} h ${minutes % 60} min on this device.`
      : `You have listened for ${minutes} min on this device.`,
  ];
  if (input.topTitle) lines.push(`Your most-played track is “${input.topTitle}”.`);
  if (input.topArtist) lines.push(`${input.topArtist} is the artist you return to most.`);
  if (input.topGenre) lines.push(`Your listening leans ${input.topGenre}.`);
  if (input.distinctTracks > 1) lines.push(`That spans ${input.distinctTracks} different tracks.`);
  return lines;
}

/** Wrap text for a share card at a character budget per line. */
export function wrapCardText(text: string, perLine = 28, maxLines = 8): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (line && (line + ' ' + word).length > perLine) { lines.push(line); line = word; }
    else line = line ? line + ' ' + word : word;
    if (lines.length >= maxLines) break;
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/…?$/, '…');
  }
  return lines;
}

export interface NarrationPreset {
  id: string; label: string; rate: number; pitch: number; preferHqVoice: boolean; note: string;
}

/** Named narration / voice HQ presets. Applying one sets rate, pitch and
 * (for HQ presets) prefers a high-quality installed voice when one exists. */
export const NARRATION_PRESETS: readonly NarrationPreset[] = [
  { id: 'studio', label: 'Studio narration (HQ)', rate: 0.92, pitch: 1, preferHqVoice: true, note: 'Slow, clear narration with the best installed voice.' },
  { id: 'audiobook', label: 'Audiobook (HQ)', rate: 1, pitch: 1, preferHqVoice: true, note: 'Natural pace for long listening.' },
  { id: 'podcast', label: 'Podcast pace', rate: 1.25, pitch: 1, preferHqVoice: false, note: 'A little faster, still relaxed.' },
  { id: 'review', label: 'Fast review', rate: 1.75, pitch: 1, preferHqVoice: false, note: 'Skim familiar text quickly.' },
  { id: 'gentle', label: 'Gentle / sleep', rate: 0.8, pitch: 0.9, preferHqVoice: true, note: 'Slow and lower for winding down.' },
];

export function narrationPreset(id: string): NarrationPreset | null {
  return NARRATION_PRESETS.find((p) => p.id === id) ?? null;
}

/** Pick the HQ voice from installed voices: neural/premium/enhanced names
 * first, then a local-service voice, else the first voice. Null if none. */
export function pickHqVoice<T extends { name: string; localService?: boolean }>(voices: T[]): T | null {
  if (!voices.length) return null;
  return voices.find((v) => /neural|premium|enhanced|natural|hq/i.test(v.name))
    ?? voices.find((v) => v.localService)
    ?? voices[0];
}

export const FEED_HIDDEN_KEY = 'anf-home-hidden';
export const AI_FEATURES_KEY = 'anf-ai-features';

/** Home-feed "Remove / Not interested" state: a set of card ids. */
export function parseHiddenCards(raw: string | null): string[] {
  try {
    const value = raw ? JSON.parse(raw) : [];
    return Array.isArray(value) ? [...new Set(value.filter((v) => typeof v === 'string' && v.length <= 80))].slice(0, 100) : [];
  } catch { return []; }
}

export function toggleHiddenCard(hidden: string[], id: string, hide: boolean): string[] {
  return hide ? [...new Set([...hidden, id])].slice(0, 100) : hidden.filter((x) => x !== id);
}

/** AI-features user toggle: on unless the user explicitly turned it off. */
export function aiFeaturesEnabled(raw: string | null): boolean {
  return raw !== 'off';
}
