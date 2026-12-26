/**
 * Three-pile triage — original AnF code.
 *
 * Pattern: local notifications / tasks / messages are sorted into
 * "Needs you", "Worth a look", and "Low", each with a one-line summary
 * and a plain "why here". Rebuilt for AnF with hard edges:
 * - Local and deterministic: pure rules over items already on this
 *   device. No network, no email, no private feeds are read here.
 * - The source is never deleted, archived, or mutated. Sorting only
 *   produces a view; moving a card changes the view, not the source.
 * - A draft/action is only a proposal until the user confirms it.
 *   Nothing is sent, saved, or applied by proposing.
 * - AI summaries have a quota. When it runs out the state is an honest
 *   "paused" and the local summaries keep working — never a silent
 *   failure and never a fake AI result.
 */

import { scanTextForSecrets } from './security/secret-scanner';

export type Pile = 'needs-you' | 'worth-a-look' | 'low';
export type PileKind = 'notification' | 'task' | 'message';

export const PILE_LABELS: Record<Pile, string> = {
  'needs-you': 'Needs you',
  'worth-a-look': 'Worth a look',
  low: 'Low',
};

export interface PileItem {
  id: string;
  kind: PileKind;
  title: string;
  body?: string;
  /** Where the item lives, shown so the source stays findable. */
  source: string;
  dueAt?: string;
  unread?: boolean;
  mentionsYou?: boolean;
  asksReply?: boolean;
}

export interface SortedItem {
  item: PileItem;
  pile: Pile;
  /** One line, always. */
  summary: string;
  /** Why it landed in this pile, in plain words. */
  why: string;
}

// Best-effort recognized shapes; omit the whole value rather than retain
// fragments of a credential or multiline key. This is not a safety guarantee.
const SECRET = /(?:sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|AIza[A-Za-z0-9_-]{30,}|glpat-[A-Za-z0-9_-]{10,}|xox[baprs]-[A-Za-z0-9_-]{10,}|Bearer\s+[A-Za-z0-9._-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|[a-z][a-z0-9+.-]*:\/\/[^\s/@:]+:[^\s/@]+@|\b(?:password|passwd|api[_-]?key|access[_-]?token|secret)\s*[:=]\s*\S+)/i;
export const redactPileSecrets = (text: string) =>
  SECRET.test(text) || scanTextForSecrets(text, Infinity).length ? '[redacted]' : text;

const URGENT = /\b(urgent|blocked|blocking|approve|approval|decide|decision needed|overdue|expires? today|action required|waiting on you)\b/i;
const FYI = /\b(fyi|newsletter|digest|promo|promotion|no reply needed|for information|weekly roundup|sale ends)\b/i;
const QUESTION = /\?\s*$|^(can|could|would|will|do|does|is|are|what|when|where|who|why|how)\b/i;

const oneLine = (text: string, max = 110) => {
  const clean = redactPileSecrets(text).replace(/\s+/g, ' ').trim();
  const first = clean.split(/(?<=[.!?])\s/)[0] || clean;
  return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first;
};

/** Classify one item. Pure: the item object is read, never changed. */
export function sortItem(item: PileItem, now = new Date()): SortedItem {
  const text = `${item.title} ${item.body ?? ''}`;
  const reasons: string[] = [];
  let score = 0;
  let dueNow = false;

  const due = item.dueAt ? new Date(item.dueAt).getTime() : NaN;
  if (Number.isFinite(due)) {
    const hours = (due - now.getTime()) / 3_600_000;
    if (hours < 0) { dueNow = true; score += 3; reasons.push('it is overdue'); }
    else if (hours <= 24) { dueNow = true; score += 3; reasons.push('it is due within a day'); }
    else if (hours <= 24 * 7) { score += 1; reasons.push('it is due this week'); }
  }
  if (URGENT.test(text)) { score += 2; reasons.push('it asks for a decision or says it is blocked/urgent'); }
  if (item.asksReply && item.mentionsYou) { score += 3; reasons.push('it mentions you and asks for a reply'); }
  else if (item.asksReply) { score += 1; reasons.push('it asks for a reply'); }
  else if (item.mentionsYou) { score += 1; reasons.push('it mentions you'); }
  if (QUESTION.test(item.title.trim()) || /\?\s*$/.test((item.body ?? '').trim())) { score += 1; reasons.push('it is phrased as a question'); }
  if (item.unread) { score += 1; reasons.push('it is unread'); }
  if (FYI.test(text)) { score -= 3; reasons.push('it reads as FYI / digest, no reply needed'); }

  const pile: Pile = dueNow || score >= 3 ? 'needs-you' : score >= 1 ? 'worth-a-look' : 'low';
  const why = reasons.length
    ? `Here because ${reasons.join('; ')}.`
    : 'Here because nothing in it asks for you, a reply, or a near deadline.';
  return { item, pile, summary: oneLine(item.body ? `${item.title} — ${item.body}` : item.title), why };
}

export function sortPiles(items: readonly PileItem[], now = new Date()): Record<Pile, SortedItem[]> {
  const piles: Record<Pile, SortedItem[]> = { 'needs-you': [], 'worth-a-look': [], low: [] };
  for (const item of items) { const s = sortItem(item, now); piles[s.pile].push(s); }
  return piles;
}

/** Move a card in the view only. The source item is untouched. */
export function movePile(sorted: SortedItem, to: Pile): SortedItem {
  return { ...sorted, pile: to, why: `Here because you moved it to “${PILE_LABELS[to]}”. Source unchanged.` };
}

export interface ActionProposal {
  itemId: string;
  draft: string;
  status: 'proposed' | 'confirmed';
  sourcePreserved: true;
}

/** Propose a draft/action. Proposing sends and saves nothing. */
export function proposeAction(sorted: SortedItem): ActionProposal {
  const { item } = sorted;
  const draft = item.kind === 'message'
    ? `Reply draft for “${oneLine(item.title, 60)}”: Thanks — [your answer]. I’ll follow up by [time].`
    : item.kind === 'task'
      ? `Next step for “${oneLine(item.title, 60)}”: [smallest next step], by [date].`
      : `Note on “${oneLine(item.title, 60)}”: [what you decided]. Source stays where it is.`;
  return { itemId: item.id, draft: redactPileSecrets(draft), status: 'proposed', sourcePreserved: true };
}

/** Confirm is the only gate that turns a proposal into an action. */
export function confirmAction(proposal: ActionProposal, confirmed: boolean): ActionProposal {
  if (!confirmed) throw new Error('Not confirmed — the draft stays a proposal and nothing happens.');
  if (proposal.status === 'confirmed') throw new Error('Already confirmed — refusing to apply it twice.');
  return { ...proposal, draft: redactPileSecrets(proposal.draft), status: 'confirmed', sourcePreserved: true };
}

export type AiQuotaState = 'ready' | 'paused';

/**
 * AI-summary quota. Exhaustion is a visible paused state; the local
 * one-line summaries above never depend on it.
 */
export class AiSummaryQuota {
  used = 0;
  constructor(readonly limit = 5) {
    if (!Number.isInteger(limit) || limit < 0) throw new Error('Quota limit must be a whole number, 0 or more.');
  }
  get state(): AiQuotaState { return this.used >= this.limit ? 'paused' : 'ready'; }
  banner(): string {
    return this.state === 'paused'
      ? `Demo counter paused (${this.used}/${this.limit}) — no AI provider is connected. Local piles and summaries keep working.`
      : `Demo counter: ${this.limit - this.used} of ${this.limit} simulated slots left. No AI provider is connected.`;
  }
  /** Spend one AI summary, or report the pause honestly. Never fakes one. */
  spend(): { ok: boolean; state: AiQuotaState; message: string } {
    if (this.state === 'paused')
      return { ok: false, state: 'paused', message: this.banner() };
    this.used += 1;
    return { ok: true, state: this.state, message: this.banner() };
  }
  reset(): void { this.used = 0; }
}

/** Clearly synthetic local demo items — no email, no private data. */
export const SYNTHETIC_PILE_ITEMS: PileItem[] = [
  { id: 'syn-1', kind: 'message', title: 'Synthetic: can you approve the draft?', body: 'Waiting on you before it can go out.', source: 'Synthetic local demo', unread: true, mentionsYou: true, asksReply: true },
  { id: 'syn-2', kind: 'task', title: 'Synthetic: renew the library card', body: 'Due tomorrow morning.', source: 'Synthetic local demo', dueAt: new Date(Date.now() + 20 * 3_600_000).toISOString() },
  { id: 'syn-3', kind: 'notification', title: 'Synthetic: weekly digest is ready', body: 'FYI, no reply needed.', source: 'Synthetic local demo', unread: true },
  { id: 'syn-4', kind: 'message', title: 'Synthetic: photos from the walk', body: 'Sharing when you have a moment?', source: 'Synthetic local demo', unread: true },
  { id: 'syn-5', kind: 'task', title: 'Synthetic: sort the reading list', body: 'Someday, no deadline.', source: 'Synthetic local demo' },
  { id: 'syn-6', kind: 'notification', title: 'Synthetic: backup finished', body: 'Completed without errors.', source: 'Synthetic local demo' },
];
