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
let storageWriteFailed = false;
let sequence = 0;

const ERRAND = /\b(buy|pick up|collect|drop off|post|mail|return|fetch|get)\b.*\b(from|at|to|for)\b|\b(shop|store|market|pharmacy|post office)\b/i;
const TASK = /^(call|email|write|finish|send|book|pay|fix|check|review|prepare|read|study|practise|practice)\b|\b(need to|have to|must|should)\b/i;

/** The one capture-command shape, shared by the dispatcher and the chain
 *  splitter so they can never disagree about what is a capture. The generic
 *  forms carry a payload; "capture claim/quote" is the socratic path. */
export const CAPTURE_COMMAND = /^(?:(?:idea|task|errand)\s*[:,-]\s*\S|(?:capture(?!\s+(?:claim|quote)\b)|save this idea|note this idea)\s*[:,-]?\s+\S)/i;
const GENERIC_PREFIX = /^(?:capture(?!\s+(?:claim|quote)\b)|save this idea|note this idea)\s*[:,-]?\s+/i;
/** Triage completion; its fragment is payload too, never a chained action. */
export const CAPTURE_TRIAGE = /^(?:(?:mark|complete|finish|clear)\s+(?:the\s+)?capture\s+(.+?)(?:\s+done)?|done with\s+(?:the\s+)?capture\s+(.+))$/i;

/** Explicit prefix wins ("idea: ...", "errand: ...", also inside
 *  "capture errand: ..."); the generic command word is never stored.
 *  Otherwise a light, honest guess the user can correct at triage.
 *  Default is idea: capturing must never demand the right label. */
export function classifyCapture(raw: string): {kind: CaptureKind; text: string} {
  const text = raw.trim().replace(/\s+/g, ' ').replace(GENERIC_PREFIX, '');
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
    if (!saved) return memoryCards;
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.every(isCard) ? parsed : memoryCards;
  } catch { return memoryCards; }
}

function writeCards(cards: CaptureCard[]): void {
  memoryCards = cards;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
      storageWriteFailed = false;
    }
  } catch { storageWriteFailed = true; }
}

export function captureCard(raw: string, now = Date.now()): CaptureCard | null {
  const {kind, text} = classifyCapture(raw);
  if (!text) return null;
  const card: CaptureCard = {id: `cap-${now}-${sequence++}`, kind, text: text.slice(0, 500), createdAt: now, done: false};
  writeCards([...readCards(), card]);
  return card;
}

export function listCaptureCards(includeDone = false): CaptureCard[] {
  const cards = readCards();
  return includeDone ? [...cards] : cards.filter(c => !c.done);
}

export function removeCaptureCard(id: string): boolean {
  const cards = readCards();
  const next = cards.filter(c => c.id !== id);
  if (next.length === cards.length) return false;
  writeCards(next);
  return true;
}

/** Triage: mark the first open card matching a spoken fragment done. */
export function completeCaptureCard(fragment: string): CaptureCard | null {
  const needle = fragment.trim().toLowerCase();
  if (!needle) return null;
  const cards = readCards();
  const card = cards.find(c => !c.done && c.text.toLowerCase().includes(needle));
  if (!card) return null;
  writeCards(cards.map(c => c.id === card.id ? {...c, done: true} : c));
  return {...card, done: true};
}

/** Undo of a triage completion: the card waits again. */
export function reopenCaptureCard(id: string): boolean {
  const cards = readCards();
  if (!cards.some(c => c.id === id && c.done)) return false;
  writeCards(cards.map(c => c.id === id ? {...c, done: false} : c));
  return true;
}

export function describeCaptureInbox(): string {
  const open = listCaptureCards();
  if (!open.length) return 'Your capture inbox is empty.';
  // Spoken readout stays short while driving: first five, then the count.
  const lines = open.slice(0, 5).map((c, i) => `${i + 1}. ${c.kind}: ${c.text}`);
  const more = open.length > 5 ? ` And ${open.length - 5} more.` : '';
  return `${open.length} captured ${open.length === 1 ? 'card' : 'cards'} waiting. ${lines.join(' ')}${more}`;
}

/** Test seam: reset the in-memory fallback between cases. */
export function resetCaptureInboxForTests(): void {
  memoryCards = [];
  storageWriteFailed = false;
  try { if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY); } catch { /* headless */ }
}
