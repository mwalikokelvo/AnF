/**
 * Voice capture inbox (queue anf-voice-capture-inbox): a spoken idea, task or
 * errand while walking or driving becomes an offline triage card with no screen
 * taps. Cards wait locally until reviewed by voice or screen; capture is
 * reversible through the undo stack. Nothing is transcribed in the cloud here —
 * this module only stores text the on-device ears already produced, and no
 * heard text ever leaves the device from this store.
 */

export type CaptureKind = 'idea' | 'task' | 'errand';
export interface CaptureCard {
  id: string;
  kind: CaptureKind;
  text: string;
  createdAt: number;
  done: boolean;
}

const STORAGE_KEY = 'anf-kevo-capture-inbox';
let memoryCards: CaptureCard[] = [];
let persistedIds = new Set<string>();
let storageWriteFailed = false;
let sequence = 0;

const ERRAND = /\b(buy|pick up|collect|drop off|post|mail|return|fetch|get)\b.*\b(from|at|to|for)\b|\b(shop|store|market|pharmacy|post office)\b/i;
const TASK = /^(call|email|write|finish|send|book|pay|fix|check|review|prepare|read|study|practise|practice)\b|\b(need to|have to|must|should)\b/i;

// One prefix for classifying saved cards and recognizing private dictation.
export const CAPTURE_ADD_PREFIX = /^(?:capture(?!\s+(?:claim|quote)\b)|save this idea|note this idea)(?:\s*[:,-]\s*|\s+|$)/i;

/** Explicit prefix wins ("idea: ...", "errand: ..."); otherwise a light,
 *  honest guess the user can correct at triage. Default is idea: capturing
 *  must never demand the right label while driving. */
export function classifyCapture(raw: string): {kind: CaptureKind; text: string} {
  const text = raw.trim().replace(/\s+/g, ' ').replace(CAPTURE_ADD_PREFIX, '');
  const prefixed = /^(idea|task|errand)\s*[:,-]\s*(.*)$/i.exec(text);
  if (prefixed) return {kind: prefixed[1].toLowerCase() as CaptureKind, text: prefixed[2].trim()};
  if (ERRAND.test(text)) return {kind: 'errand', text};
  if (TASK.test(text)) return {kind: 'task', text};
  return {kind: 'idea', text};
}

function isCard(value: unknown): value is CaptureCard {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  return typeof c.id === 'string' && typeof c.text === 'string'
    && (c.kind === 'idea' || c.kind === 'task' || c.kind === 'errand')
    && typeof c.createdAt === 'number' && typeof c.done === 'boolean';
}

function readCards(): CaptureCard[] {
  if (storageWriteFailed) return memoryCards;
  try {
    if (typeof localStorage === 'undefined') return memoryCards;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      persistedIds.clear();
      return memoryCards;
    }
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed) || !parsed.every(isCard)) return memoryCards;
    persistedIds = new Set(parsed.map(card => card.id));
    return parsed;
  } catch { return memoryCards; }
}

function writeCards(cards: CaptureCard[], sessionFallback = true): boolean {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
      memoryCards = cards;
      persistedIds = new Set(cards.map(card => card.id));
      storageWriteFailed = false;
      return true;
    }
  } catch { /* Fall back only when that can fulfill the requested change. */ }
  if (sessionFallback) {
    memoryCards = cards;
    storageWriteFailed = true;
  }
  return false;
}

export function captureCard(raw: string, now = Date.now()): {card: CaptureCard; persisted: boolean} | null {
  const {kind, text} = classifyCapture(raw);
  if (!text) return null;
  const card: CaptureCard = {id: `cap-${now}-${sequence++}`, kind, text: text.slice(0, 500), createdAt: now, done: false};
  return {card, persisted: writeCards([...readCards(), card])};
}

export function listCaptureCards(includeDone = false): CaptureCard[] {
  const cards = readCards();
  return includeDone ? [...cards] : cards.filter(c => !c.done);
}

export function removeCaptureCard(id: string): boolean {
  const cards = readCards();
  const next = cards.filter(c => c.id !== id);
  if (next.length === cards.length) return false;
  // If the card reached storage, a failed write must not hide it in memory
  // or let the caller report success while it remains on disk.
  const temporary = !persistedIds.has(id);
  return writeCards(next, temporary) || temporary;
}

export type CaptureCompletion =
  | {kind: 'none' | 'ambiguous' | 'denied'}
  | {kind: 'done'; card: CaptureCard; persisted: boolean};

/** Only a unique waiting match may be completed. A durable card must change on disk. */
export function completeCaptureCard(fragment: string): CaptureCompletion {
  const needle = fragment.trim().replace(/\s+/g, ' ').toLowerCase();
  if (!needle) return {kind: 'none'};
  const cards = readCards();
  const matches = cards.filter(c => !c.done && c.text.toLowerCase().includes(needle));
  if (matches.length !== 1) return {kind: matches.length ? 'ambiguous' : 'none'};
  const card = {...matches[0], done: true};
  const temporary = !persistedIds.has(card.id);
  const persisted = writeCards(cards.map(c => c.id === card.id ? card : c), temporary);
  return persisted || temporary ? {kind: 'done', card, persisted} : {kind: 'denied'};
}

export function reopenCaptureCard(id: string): boolean {
  const cards = readCards();
  if (!cards.some(c => c.id === id && c.done)) return false;
  const temporary = !persistedIds.has(id);
  return writeCards(cards.map(c => c.id === id ? {...c, done: false} : c), temporary) || temporary;
}

export function describeCaptureInbox(): string {
  const open = listCaptureCards();
  if (!open.length) return 'Your capture inbox is empty.';
  const lines = open.slice(0, 5).map((c, i) => `${i + 1}. ${c.kind}: ${c.text}`);
  const more = open.length > 5 ? ` And ${open.length - 5} more.` : '';
  return `${open.length} captured ${open.length === 1 ? 'card' : 'cards'} waiting. ${lines.join(' ')}${more}`;
}

/** Test seam: reset the in-memory fallback between cases. */
export function resetCaptureInboxForTests(): void {
  memoryCards = [];
  persistedIds.clear();
  storageWriteFailed = false;
  try { if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY); } catch { /* headless */ }
}
