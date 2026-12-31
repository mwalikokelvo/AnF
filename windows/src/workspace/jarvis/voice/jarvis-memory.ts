/**
 * Kevo conversational and factual memory (Phase 3 Step 3.1).
 * Stores persistent user facts and bounded turns across restarts.
 * Backed by native Rust storage (`Bridge.kevoMemory*`) with localStorage fallback.
 */
import { Bridge } from '../../../core/bridge';
import { containsKevoPriceSpeech, KEVO_PRICE_HISTORY_ASSISTANT, KEVO_PRICE_HISTORY_USER } from './kevo-action-guard';

export type JarvisTurn = { role: 'user' | 'assistant'; text: string; at: number };

export type KevoFact = {
  id: string;
  fact: string;
  category: string;
  created_at: number;
  updated_at: number;
};

/**
 * Evidence-gated reusable lesson (Harness2 experience pattern):
 * only accepted when cue, lesson, and evidence are all non-empty.
 */
export type KevoExperience = {
  id?: string;
  domain?: string;
  cue: string;
  lesson: string;
  evidence: string;
  updated_at?: number;
};

const STORAGE_KEY = 'jarvis-convo-history';
const FACTS_STORAGE_KEY = 'jarvis-facts-history';
const MAX_TURNS = 20;
export const JARVIS_SESSION_IDLE_MS = 30 * 60 * 1000;
const validTime = (at: number) => Number.isSafeInteger(at) && at > 0;

let memory: JarvisTurn[] = loadTurns();
let localFacts: KevoFact[] = loadFacts();

/**
 * Prices recorded before they were kept out of history (Dec 17, 2026):
 * the deterministic lookup shapes, with or without the boundary line.
 * The price turn and the question before it become the same placeholders
 * a new lookup records, so stored history, the recap and the next model
 * prompt can none of them carry an old price.
 */
export function redactPriceTurns(turns: JarvisTurn[]): JarvisTurn[] {
  if (!turns.some((t) => t.role === 'assistant' && containsKevoPriceSpeech(t.text))) return turns;
  const out = turns.map((t) => ({ ...t }));
  out.forEach((t, i) => {
    if (t.role !== 'assistant' || !containsKevoPriceSpeech(t.text)) return;
    t.text = KEVO_PRICE_HISTORY_ASSISTANT;
    if (out[i - 1]?.role === 'user') out[i - 1].text = KEVO_PRICE_HISTORY_USER;
  });
  return out;
}

/**
 * Kevo giving the same long answer twice in a row came from Kevo hearing itself (fixed 14 Nov 2026).
 * Such a history would steer every new answer, so it is dropped. Short repeated answers
 * and the same answer in separate sessions are normal.
 */
export function healHistory(turns: JarvisTurn[]): JarvisTurn[] {
  const safe = redactPriceTurns(turns);
  let previousAnswer: string | undefined;
  let previousAt: number | undefined;
  for (const turn of safe) {
    // Check every known timestamp (including the next question), not just
    // assistant-to-assistant duration. Legacy zero/missing times retain the
    // old duplicate-healing behavior when no session boundary is known.
    if (validTime(turn.at)) {
      if (previousAt !== undefined &&
          (turn.at < previousAt || turn.at - previousAt >= JARVIS_SESSION_IDLE_MS)) {
        previousAnswer = undefined;
      }
      previousAt = turn.at;
    }
    if (turn.role !== 'assistant') continue;
    if (turn.text.length > 80 && turn.text === previousAnswer) return [];
    previousAnswer = turn.text;
  }
  return safe;
}

function loadTurns(): JarvisTurn[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as JarvisTurn[];
    if (!Array.isArray(parsed)) return [];
    const turns = parsed
      .filter((t) => t && (t.role === 'user' || t.role === 'assistant') && typeof t.text === 'string')
      .slice(-MAX_TURNS);
    return healHistory(turns);
  } catch {
    return [];
  }
}

function persistTurns(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(memory.slice(-MAX_TURNS)));
    }
  } catch {
    /* session-only */
  }
}

function loadFacts(): KevoFact[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(FACTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as KevoFact[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistFacts(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FACTS_STORAGE_KEY, JSON.stringify(localFacts));
    }
  } catch {
    /* session-only */
  }
}

function hasTauri(): boolean {
  return typeof window !== 'undefined' && Boolean((window as any).__TAURI__?.core?.invoke);
}

/** Synchronizes conversation history from native storage into memory. */
export async function syncJarvisHistoryFromNative(limit = MAX_TURNS): Promise<void> {
  try {
    if (hasTauri() && typeof Bridge.kevoMemoryLoadHistory === 'function') {
      const nativeTurns = await Bridge.kevoMemoryLoadHistory(limit);
      if (nativeTurns && Array.isArray(nativeTurns) && nativeTurns.length > 0) {
        memory = healHistory(nativeTurns.map((t) => ({ role: t.role, text: t.text, at: t.at })));
        persistTurns();
      }
    }
  } catch {
    /* use local fallback */
  }
}

export function appendJarvisTurn(role: 'user' | 'assistant', text: string): void {
  const clean = text.trim();
  if (!clean) return;
  const turn: JarvisTurn = { role, text: clean.slice(0, 4000), at: Date.now() };
  memory.push(turn);
  if (memory.length > MAX_TURNS) memory = memory.slice(-MAX_TURNS);
  persistTurns();

  try {
    if (hasTauri() && typeof Bridge.kevoMemorySaveTurn === 'function') {
      Bridge.kevoMemorySaveTurn(role, clean).catch(() => {});
    }
  } catch {
    /* non-blocking */
  }
}

export function getJarvisHistory(limit = MAX_TURNS): JarvisTurn[] {
  return memory.slice(-limit);
}

// The active AI conversation is only a view of saved history. Explicit recall
// and repeat still use the existing history; an idle gap never deletes it.
const SESSION_MAX_TURNS = 8;
const SESSION_MAX_CHARS = 12_000;

export function selectJarvisSession(turns: readonly JarvisTurn[], now = Date.now()): JarvisTurn[] {
  if (!validTime(now)) return [];
  const session: JarvisTurn[] = [];
  let nextAt = now;
  let chars = 0;
  for (let i = turns.length - 1; i > 0 && session.length < SESSION_MAX_TURNS; i -= 2) {
    const reply = turns[i];
    const question = turns[i - 1];
    if (reply?.role !== 'assistant' || question?.role !== 'user' ||
        typeof reply.text !== 'string' || typeof question.text !== 'string' ||
        !reply.text.trim() || !question.text.trim() ||
        !validTime(reply.at) || !validTime(question.at) ||
        reply.at > nextAt || question.at > reply.at ||
        nextAt - reply.at >= JARVIS_SESSION_IDLE_MS ||
        reply.at - question.at >= JARVIS_SESSION_IDLE_MS) break;
    // Conservative UTF-16 character budget, not a claimed token estimate.
    // Include room for each role label/separator; keep a whole pair or none.
    const pairChars = question.text.length + reply.text.length + 32;
    if (chars + pairChars > SESSION_MAX_CHARS) break;
    session.unshift({ ...question }, { ...reply });
    chars += pairChars;
    nextAt = question.at;
  }
  return session;
}

export function getJarvisSession(now = Date.now()): JarvisTurn[] {
  return selectJarvisSession(memory, now);
}

export function clearJarvisHistory(): void {
  memory = [];
  persistTurns();
  try {
    if (hasTauri() && typeof Bridge.kevoMemoryClearHistory === 'function') {
      Bridge.kevoMemoryClearHistory().catch(() => {});
    }
  } catch {
    /* non-blocking */
  }
}

/** Remembers a fact persistently. */
export async function rememberFact(fact: string, category?: string): Promise<KevoFact> {
  const clean = fact.trim();
  if (!clean) throw new Error('Fact cannot be empty');

  try {
    if (hasTauri() && typeof Bridge.kevoMemoryRememberFact === 'function') {
      const saved = await Bridge.kevoMemoryRememberFact(clean, category);
      if (saved && saved.id) {
        const existingIdx = localFacts.findIndex((f) => f.id === saved.id || (f.fact.toLowerCase() === clean.toLowerCase() && f.category === saved.category));
        if (existingIdx >= 0) localFacts[existingIdx] = saved;
        else localFacts.push(saved);
        persistFacts();
        return saved;
      }
    }
  } catch {
    /* fallback to localFacts */
  }

  const now = Date.now();
  const cat = category?.trim().toLowerCase() || 'general';
  const existing = localFacts.find((f) => f.fact.toLowerCase() === clean.toLowerCase() && f.category === cat);
  if (existing) {
    existing.updated_at = now;
    persistFacts();
    return existing;
  }

  const newFact: KevoFact = {
    id: `fact_${now}_${Math.floor(Math.random() * 100000)}`,
    fact: clean,
    category: cat,
    created_at: now,
    updated_at: now,
  };
  localFacts.push(newFact);
  persistFacts();
  return newFact;
}

/** Lists remembered facts, optionally filtering by query. */
export async function listFacts(query?: string): Promise<KevoFact[]> {
  try {
    if (hasTauri() && typeof Bridge.kevoMemoryListFacts === 'function') {
      const facts = await Bridge.kevoMemoryListFacts(query);
      if (Array.isArray(facts)) {
        localFacts = facts;
        persistFacts();
        return facts;
      }
    }
  } catch {
    /* fallback to localFacts */
  }

  const q = query?.trim().toLowerCase();
  if (!q) return [...localFacts];
  return localFacts.filter(
    (f) => f.fact.toLowerCase().includes(q) || f.category.toLowerCase().includes(q)
  );
}

/** Deletes a remembered fact by its ID. */
export async function deleteFact(id: string): Promise<boolean> {
  try {
    if (hasTauri() && typeof Bridge.kevoMemoryDeleteFact === 'function') {
      const res = await Bridge.kevoMemoryDeleteFact(id);
      if (!res) return false; // native store refused: cache stays, nothing deleted
      localFacts = localFacts.filter((f) => f.id !== id);
      persistFacts();
      return true;
    }
  } catch {
    /* fallback to localFacts */
  }

  const initialLen = localFacts.length;
  localFacts = localFacts.filter((f) => f.id !== id);
  const changed = localFacts.length !== initialLen;
  if (changed) persistFacts();
  return changed;
}

/** Clears all remembered facts. */
export async function clearFacts(): Promise<boolean> {
  try {
    if (hasTauri() && typeof Bridge.kevoMemoryClearFacts === 'function') {
      const res = await Bridge.kevoMemoryClearFacts();
      if (!res) return false;
      localFacts = [];
      persistFacts();
      return true;
    }
  } catch {
    /* fallback to localFacts */
  }

  const had = localFacts.length > 0;
  localFacts = [];
  persistFacts();
  return had;
}

/** Formats remembered facts into Markdown bullet points for system prompt injection. */
export function formatRememberedFactsForPrompt(facts: KevoFact[], limit = 15): string {
  if (!facts || facts.length === 0) return '';
  const lines = facts
    .slice(-limit)
    .map((f) => `- [${f.category}] ${f.fact}`)
    .join('\n');
  return `\n# Remembered Facts\n${lines}\n`;
}

/** Compact transcript for local-model prompting. */
export function formatJarvisHistoryForPrompt(limit = MAX_TURNS): string {
  const turns = getJarvisHistory(limit);
  if (!turns.length) return '';
  return turns
    .map((t) => `${t.role === 'user' ? 'User' : 'Kevo'}: ${t.text}`)
    .join('\n');
}

const EXPERIENCE_PREFIX = 'experience:';

export function hasValidExperience(exp: Partial<KevoExperience> | null | undefined): exp is KevoExperience {
  return Boolean(
    exp &&
    typeof exp.cue === 'string' && exp.cue.trim() &&
    typeof exp.lesson === 'string' && exp.lesson.trim() &&
    typeof exp.evidence === 'string' && exp.evidence.trim()
  );
}

/** Stores a verified experience lesson gated on non-empty cue, lesson, and evidence. */
export async function rememberExperience(exp: KevoExperience): Promise<KevoExperience> {
  if (!hasValidExperience(exp)) {
    throw new Error('Experience entry requires non-empty cue, lesson, and evidence.');
  }
  const domain = exp.domain?.trim().toLowerCase() || 'general';
  const payload = {
    cue: exp.cue.trim(),
    lesson: exp.lesson.trim(),
    evidence: exp.evidence.trim(),
  };
  const saved = await rememberFact(JSON.stringify(payload), `${EXPERIENCE_PREFIX}${domain}`);
  return { id: saved.id, domain, ...payload, updated_at: saved.updated_at };
}

/** Lists stored verified experiences, optionally filtered by domain. */
export async function listExperiences(domain?: string): Promise<KevoExperience[]> {
  const d = domain?.trim().toLowerCase();
  const facts = await listFacts(d ? `${EXPERIENCE_PREFIX}${d}` : EXPERIENCE_PREFIX);
  const out: KevoExperience[] = [];
  for (const f of facts) {
    if (!f.category.startsWith(EXPERIENCE_PREFIX)) continue;
    const entryDomain = f.category.slice(EXPERIENCE_PREFIX.length) || 'general';
    if (d && entryDomain !== d) continue;
    try {
      const parsed = JSON.parse(f.fact) as Partial<KevoExperience>;
      if (hasValidExperience(parsed)) {
        out.push({ id: f.id, domain: entryDomain, cue: parsed.cue, lesson: parsed.lesson, evidence: parsed.evidence, updated_at: f.updated_at });
      }
    } catch {
      /* ignore malformed legacy entries */
    }
  }
  return out;
}

/** Formats verified experience lessons into Markdown bullets for prompt injection. */
export function formatExperiencesForPrompt(experiences: KevoExperience[], limit = 10): string {
  const valid = (experiences || []).filter(hasValidExperience).slice(-limit);
  if (valid.length === 0) return '';
  const lines = valid
    .map((e) => `- [${e.domain || 'general'}] Cue: ${e.cue} -> ${e.lesson} (Evidence: ${e.evidence})`)
    .join('\n');
  return `\n# Verified Lessons\n${lines}\n`;
}
