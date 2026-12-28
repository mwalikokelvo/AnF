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
 * - AI summaries are not connected here, so no quota is claimed; the
 *   one-line summaries are local rules only.
 */

import { redactSecrets } from './security/secret-scanner';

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
  /** dueAt is a calendar date only: due through that whole day. */
  dueDateOnly?: boolean;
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

const SECRET = /(sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|Bearer\s+[A-Za-z0-9._-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----|\b(?:password|passwd|api[_-]?key|access[_-]?token|secret)\s*[:=]\s*\S+)/gi;
/** Existing scanner first (known shapes incl. Google keys), then assignment-style. */
export const redactPileSecrets = (text: string) =>
  redactSecrets(text, Infinity).replace(SECRET, '[redacted]');

const URGENT = /\b(urgent|blocked|blocking|approve|approval|decide|decision needed|overdue|expires? today|action required|waiting on you)\b/i;
const FYI = /\b(fyi|newsletter|digest|promo|promotion|no reply needed|for information|weekly roundup|sale ends)\b/i;
const QUESTION = /\?\s*$|^(can|could|would|will|do|does|is|are|what|when|where|who|why|how)\b/i;

const oneLine = (text: string, max = 110) => {
  const clean = redactPileSecrets(text.replace(/\s+/g, ' ').trim());
  const first = clean.split(/(?<=[.!?])\s/)[0] || clean;
  return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first;
};

/** Classify one item. Pure: the item object is read, never changed. */
export function sortItem(item: PileItem, now = new Date()): SortedItem {
  const text = `${item.title} ${item.body ?? ''}`;
  const reasons: string[] = [];
  let score = 0;

  const due = item.dueAt
    ? new Date(item.dueAt).getTime() + (item.dueDateOnly ? 86_400_000 : 0)
    : NaN;
  if (Number.isFinite(due)) {
    const hours = (due - now.getTime()) / 3_600_000;
    if (hours < 0) { score += 3; reasons.push('it is overdue'); }
    else if (hours <= 24) { score += 3; reasons.push('it is due within a day'); }
    else if (hours <= 24 * 7) { score += 1; reasons.push('it is due this week'); }
  }
  if (URGENT.test(text)) { score += 2; reasons.push('it asks for a decision or says it is blocked/urgent'); }
  if (item.asksReply && item.mentionsYou) { score += 3; reasons.push('it mentions you and asks for a reply'); }
  else if (item.asksReply) { score += 1; reasons.push('it asks for a reply'); }
  else if (item.mentionsYou) { score += 1; reasons.push('it mentions you'); }
  if (QUESTION.test(item.title.trim()) || /\?\s*$/.test((item.body ?? '').trim())) { score += 1; reasons.push('it is phrased as a question'); }
  if (item.unread) { score += 1; reasons.push('it is unread'); }
  if (FYI.test(text)) { score -= 3; reasons.push('it reads as FYI / digest, no reply needed'); }

  const pile: Pile = score >= 3 ? 'needs-you' : score >= 1 ? 'worth-a-look' : 'low';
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
  return { ...proposal, status: 'confirmed', sourcePreserved: true };
}

/** Example items, shown only behind the explicit example toggle.
 * Generated fresh so the due example does not decay into overdue. */
export function examplePileItems(now = new Date()): PileItem[] {
  return [
  { id: 'syn-1', kind: 'message', title: 'Example: can you approve the draft?', body: 'Waiting on you before it can go out.', source: 'Example data — not connected', unread: true, mentionsYou: true, asksReply: true },
  { id: 'syn-2', kind: 'task', title: 'Example: renew the library card', body: 'Due tomorrow morning.', source: 'Example data — not connected', dueAt: new Date(now.getTime() + 20 * 3_600_000).toISOString() },
  { id: 'syn-3', kind: 'notification', title: 'Example: weekly digest is ready', body: 'FYI, no reply needed.', source: 'Example data — not connected', unread: true },
  { id: 'syn-4', kind: 'message', title: 'Example: photos from the walk', body: 'Sharing when you have a moment?', source: 'Example data — not connected', unread: true },
  { id: 'syn-5', kind: 'task', title: 'Example: sort the reading list', body: 'Someday, no deadline.', source: 'Example data — not connected' },
  { id: 'syn-6', kind: 'notification', title: 'Example: backup finished', body: 'Completed without errors.', source: 'Example data — not connected' },
  ];
}
export const EXAMPLE_PILE_ITEMS: PileItem[] = [
  { id: 'syn-1', kind: 'message', title: 'Example: can you approve the draft?', body: 'Waiting on you before it can go out.', source: 'Example data — not connected', unread: true, mentionsYou: true, asksReply: true },
  { id: 'syn-2', kind: 'task', title: 'Example: renew the library card', body: 'Due tomorrow morning.', source: 'Example data — not connected', dueAt: new Date(Date.now() + 20 * 3_600_000).toISOString() },
  { id: 'syn-3', kind: 'notification', title: 'Example: weekly digest is ready', body: 'FYI, no reply needed.', source: 'Example data — not connected', unread: true },
  { id: 'syn-4', kind: 'message', title: 'Example: photos from the walk', body: 'Sharing when you have a moment?', source: 'Example data — not connected', unread: true },
  { id: 'syn-5', kind: 'task', title: 'Example: sort the reading list', body: 'Someday, no deadline.', source: 'Example data — not connected' },
  { id: 'syn-6', kind: 'notification', title: 'Example: backup finished', body: 'Completed without errors.', source: 'Example data — not connected' },
];

/** @deprecated Use EXAMPLE_PILE_ITEMS; kept so older imports keep working. */
export const SYNTHETIC_PILE_ITEMS = EXAMPLE_PILE_ITEMS;
