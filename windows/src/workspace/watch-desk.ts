/**
 * Watch desk (original): full-access connector framework + watchers.
 *
 * The user grants each connection once, inside their own install; data
 * stays in the install and is not exported anywhere else. This module
 * is the shared core: a connector registry (read/change verbs per app,
 * in waves), an adapter interface every real connection implements,
 * forgotten-thread / promise / money / renewal / conflict detection,
 * a capped ranked morning digest, drafts in the user's voice, exact-
 * action approval (thumbs-up, short text, or voice-note transcript),
 * recurring watcher jobs with a per-job autonomy dial, lead pipeline,
 * scheduling helpers, historical mining, community lead matching,
 * editable standing rules, and local share-page artifacts.
 *
 * Control, kept on purpose: nothing client-facing is sent, posted,
 * cancelled, or paid without approval bound to that exact action —
 * unless the user set that job's autonomy dial themselves. School-
 * email drafts are copy-paste only. No connection is claimed live
 * here: adapters are interfaces, the registry below is a catalogue in
 * which every entry is not connected, and the only records the panel
 * shows by default are computed from the user's own local notes.
 * Example records exist solely behind an explicit example toggle.
 */

import { redactSecrets } from './security/secret-scanner';

const SECRET_ASSIGN = /\b(?:password|passwd|api[_-]?key|access[_-]?token|secret)\s*[:=]\s*\S+/gi;
/** Single-line, credential-redacted text for digests/receipts/drafts:
 * a record title must never inject markdown or leak a secret. */
export const safeLine = (v: unknown): string =>
  redactSecrets(String(v ?? '').replace(/\s+/g, ' ').trim(), Infinity).replace(SECRET_ASSIGN, '[redacted]');

export const WATCH_DESK_LIMITS =
  'Your digest is computed from your own local notes and daily-log history in this install (attached source names are counted, their text is not scanned) — ' +
  'nothing is exported anywhere else. The connector registry is a catalogue only: every entry is not connected, ' +
  'no account is live here, and each entry names the wall (sign-in, verification or cost) between it and real use. ' +
  'Nothing is sent, posted, cancelled, or paid from this panel; drafts are copy-paste until a real connection exists. ' +
  'Example records appear only behind the explicit example toggle, labelled as example data.';

// ---------------------------------------------------------------- registry

export type ConnectorCategory =
  | 'channel' | 'mail' | 'calendar' | 'contacts' | 'crm' | 'finance'
  | 'accounting' | 'scheduling' | 'docs' | 'files' | 'tasks' | 'social'
  | 'meeting-notes' | 'forms' | 'community' | 'wallet' | 'health' | 'web';

export interface ConnectorSpec {
  id: string;
  label: string;
  category: ConnectorCategory;
  wave: 1 | 2 | 3 | 4;
  read: string[];
  change: string[];
  /** Account/API/spending wall between interface and live use, if any. */
  wall?: string;
  /** This panel connects nothing; the registry never claims otherwise. */
  status: 'not-connected';
}

const c = (
  id: string, label: string, category: ConnectorCategory, wave: 1 | 2 | 3 | 4,
  read: string[], change: string[], wall?: string,
): ConnectorSpec => ({ id, label, category, wave, read, change, wall, status: 'not-connected' });

/** Read/change verbs shown before connecting; read-first, write on need. */
export const CONNECTOR_REGISTRY: ConnectorSpec[] = [
  // Wave 1 — channels, mail, calendar, contacts
  c('whatsapp', 'WhatsApp', 'channel', 1, ['chats', 'voice notes', 'photos'], ['send message', 'send draft for approval'], 'WhatsApp Business Platform number + Meta verification; interim: user-granted access in install'),
  c('sms', 'SMS / business number', 'channel', 1, ['texts', 'missed calls'], ['send text from your number'], 'Telephony account + per-message cost (spending tap)'),
  c('imessage', 'iMessage', 'channel', 1, ['group chats'], ['reply in thread'], 'No Apple third-party API; route via SMS/WhatsApp/app or a user-granted Mac relay'),
  c('slack', 'Slack', 'channel', 1, ['channels', 'DMs', 'people'], ['send message', 'post update', 'start DM'], 'Workspace OAuth sign-in'),
  c('browser', 'Browser app', 'channel', 1, ['same account, every channel'], ['approve', 'edit drafts'], 'Needs a signed-in browser session you grant'),
  c('gmail', 'Gmail', 'mail', 1, ['inbox', 'sent (voice learning)', 'attachments'], ['save draft', 'send on approval'], 'Google OAuth sign-in; restricted-scope verification for public distribution'),
  c('outlook', 'Outlook mail', 'mail', 1, ['inbox', 'attachments'], ['save draft', 'send on approval'], 'Microsoft OAuth sign-in'),
  c('icloud-mail', 'iCloud mail', 'mail', 1, ['inbox'], ['save draft', 'send on approval'], 'Apple sign-in / app password'),
  c('google-calendar', 'Google Calendar', 'calendar', 1, ['events', 'open times', 'conflicts'], ['book', 'move', 'cancel', 'hold', 'invite'], 'Google OAuth sign-in'),
  c('outlook-calendar', 'Outlook Calendar', 'calendar', 1, ['events', 'open times'], ['book', 'move', 'cancel'], 'Microsoft OAuth sign-in'),
  c('google-contacts', 'Google Contacts', 'contacts', 1, ['people', 'companies'], ['add', 'update'], 'Google OAuth sign-in'),
  // Wave 2 — CRM, finance, accounting, scheduling
  c('honeybook', 'HoneyBook', 'crm', 2, ['projects', 'clients', 'messages', 'contracts', 'payments'], ['create contract', 'send invoice'], 'Account OAuth sign-in'),
  c('bonsai', 'Bonsai', 'crm', 2, ['clients', 'projects', 'contracts', 'invoices'], ['draft invoice', 'send on approval'], 'Account sign-in (connector beta upstream)'),
  c('zoho-crm', 'Zoho CRM', 'crm', 2, ['leads', 'contacts', 'deals'], ['add lead', 'update deal', 'add note'], 'Account OAuth sign-in'),
  c('fireberry', 'Fireberry', 'crm', 2, ['contacts', 'companies', 'deals'], ['update record'], 'Account sign-in'),
  c('jobber', 'Jobber', 'crm', 2, ['jobs', 'clients', 'invoices'], ['update job'], 'Account sign-in'),
  c('quickbooks', 'QuickBooks', 'accounting', 2, ['accounts', 'invoices', 'bills', 'payments', 'transactions', 'contacts'], ['create invoice', 'send on approval', 'mark paid on approval', 'create/update bill'], 'Intuit OAuth sign-in'),
  c('freshbooks', 'FreshBooks', 'accounting', 2, ['invoices', 'payments'], ['draft/send/mark paid on approval'], 'Account OAuth sign-in'),
  c('kick', 'Kick', 'accounting', 2, ['books', 'transactions'], ['categorize', 'book invoice/bill', 'journal entry'], 'Account sign-in'),
  c('bank-cards', 'Bank accounts & cards', 'finance', 2, ['balances', 'transactions (read-only)'], [], 'Plaid-style link account + cost; read-only, cannot move money'),
  c('gusto', 'Gusto', 'finance', 2, ['employees', 'pay rates', 'payroll runs', 'time off'], [], 'Account OAuth sign-in'),
  c('link-wallet', 'Link wallet (purchases)', 'wallet', 2, ['saved payment methods'], ['pay approved total only'], 'Wallet setup; approve every total, spending tap per purchase'),
  c('calendly', 'Calendly', 'scheduling', 2, ['bookings'], ['one-off link', 'cancel only after asking'], 'Account OAuth sign-in'),
  c('acuity', 'Acuity', 'scheduling', 2, ['appointments'], ['book', 'move', 'cancel'], 'Account sign-in'),
  // Wave 3 — docs, files, tasks, social, meeting notes, forms
  c('google-drive', 'Google Drive', 'files', 3, ['find files', 'answer from files'], ['save file'], 'Google OAuth sign-in'),
  c('google-docs', 'Google Docs', 'docs', 3, ['documents', 'templates'], ['draft/edit quote, proposal, notes'], 'Google OAuth sign-in'),
  c('google-sheets', 'Google Sheets', 'docs', 3, ['job logs', 'price lists', 'staff sheets'], ['update rows (e.g. receipt photo to row)'], 'Google OAuth sign-in'),
  c('google-slides', 'Google Slides', 'docs', 3, ['presentations'], ['build/edit deck'], 'Google OAuth sign-in'),
  c('notion', 'Notion', 'docs', 3, ['search', 'pages', 'databases', 'comments'], ['create/edit page', 'comment'], 'Workspace OAuth sign-in'),
  c('dropbox', 'Dropbox', 'files', 3, ['find files'], ['share', 'save to folder'], 'Account OAuth sign-in'),
  c('asana', 'Asana', 'tasks', 3, ['projects', 'tasks', 'subtasks', 'comments'], ['create/update/complete/delete task', 'comment'], 'Account OAuth sign-in'),
  c('clickup', 'ClickUp', 'tasks', 3, ['tasks', 'lists'], ['create/update task'], 'Account OAuth sign-in'),
  c('trello', 'Trello', 'tasks', 3, ['boards', 'lists', 'cards', 'due dates', 'comments'], ['create/move/update/archive card', 'comment'], 'Account OAuth sign-in'),
  c('jira', 'Jira', 'tasks', 3, ['issues', 'projects'], ['create/update issue', 'comment'], 'Account OAuth sign-in'),
  c('google-tasks', 'Google Tasks', 'tasks', 3, ['task lists'], ['add', 'complete'], 'Google OAuth sign-in'),
  c('connecteam', 'Connecteam', 'tasks', 3, ['shifts', 'staff'], ['post schedule'], 'Account sign-in'),
  c('google-business', 'Google Business Profile', 'social', 3, ['reviews'], ['draft reply', 'post on approval'], 'Google OAuth sign-in'),
  c('instagram', 'Instagram', 'social', 3, ['profile', 'posts'], ['draft feed/story', 'post on approval'], 'Meta account sign-in'),
  c('linkedin', 'LinkedIn', 'social', 3, ['profile', 'posts'], ['draft post', 'post on approval'], 'Account OAuth sign-in'),
  c('typefully', 'Typefully', 'social', 3, ['drafts', 'queue'], ['draft', 'schedule on approval'], 'Account sign-in'),
  c('planoly', 'Planoly', 'social', 3, ['planned posts'], ['draft', 'schedule on approval'], 'Account sign-in'),
  c('metricool', 'Metricool', 'social', 3, ['analytics', 'planned posts'], ['draft', 'schedule on approval'], 'Account sign-in'),
  c('flodesk', 'Flodesk', 'social', 3, ['newsletters', 'subscribers'], ['draft newsletter'], 'Account sign-in'),
  c('substack', 'Substack', 'social', 3, ['posts', 'subscribers'], ['draft post'], 'Account sign-in'),
  c('fathom', 'Fathom', 'meeting-notes', 3, ['meeting notes', 'transcripts'], [], 'Account sign-in'),
  c('fellow', 'Fellow', 'meeting-notes', 3, ['meeting notes'], ['add action item'], 'Account sign-in'),
  c('granola', 'Granola', 'meeting-notes', 3, ['meeting notes', 'transcripts'], [], 'Account sign-in'),
  c('omi', 'Omi', 'meeting-notes', 3, ['captured conversations'], [], 'Account sign-in'),
  c('pocket', 'Pocket', 'meeting-notes', 3, ['saved items'], [], 'Account sign-in'),
  c('google-forms', 'Google Forms', 'forms', 3, ['responses'], ['build form'], 'Google OAuth sign-in'),
  c('tally', 'Tally', 'forms', 3, ['submissions'], [], 'API key the user pastes'),
  c('airtable', 'Airtable', 'docs', 3, ['records'], ['update record'], 'Account sign-in / token'),
  c('wix', 'Wix', 'web', 3, ['contacts', 'forms', 'store orders', 'bookings'], ['manage site/media'], 'Account sign-in'),
  c('mixmax', 'Mixmax', 'mail', 3, ['sequences', 'tracking'], ['draft sequence'], 'Account sign-in'),
  // Wave 4 — community lead watch, long tail
  c('community-groups', 'Community groups (lead watch)', 'community', 4, ['public group posts'], ['draft reply in your voice; you send'], 'Platform terms + moderator rules; user-connected accounts, public posts only'),
  c('gia', 'Gia (venues)', 'web', 4, ['venues', 'rental inventory'], ['restyle render'], 'Account sign-in'),
  c('stencil', 'Stencil', 'web', 4, ['apps built'], ['draft change', 'build/publish on instruction'], 'Account sign-in'),
  c('oura', 'Oura', 'health', 4, ['sleep', 'readiness', 'activity', 'heart rate'], [], 'Account OAuth sign-in'),
];

export function connectorsByWave(wave: number): ConnectorSpec[] {
  return CONNECTOR_REGISTRY.filter((s) => s.wave === wave);
}
export function connectorById(id: string): ConnectorSpec | undefined {
  return CONNECTOR_REGISTRY.find((s) => s.id === id);
}

/** Registry as honest lines: catalogue, not-connected, wall named. */
export function connectorRegistryLines(): string[] {
  return [1, 2, 3, 4].map((wave) => {
    const entries = connectorsByWave(wave).map((s) =>
      `${s.label} — not connected${s.wall ? ` (wall: ${s.wall})` : ' (no wall recorded; still not connected)'}`);
    return `Wave ${wave}: ${entries.join('; ')}`;
  });
}

// ------------------------------------------------------------------ records

export type RecordKind =
  | 'thread' | 'lead' | 'invoice' | 'bill' | 'subscription' | 'charge'
  | 'commitment' | 'promise' | 'event' | 'review' | 'deposit' | 'task';

export interface WatchRecord {
  id: string;
  connectorId: string;
  kind: RecordKind;
  title: string;
  party: string;
  /** ISO instant of last activity / last message. */
  updatedAt: string;
  /** ISO instant something is due (payment, reply, renewal, event start). */
  dueAt?: string;
  /** dueAt is a calendar date only: it is due through that whole day,
   * never overdue during it. */
  dueDateOnly?: boolean;
  /** ISO instant an event ends (conflict detection). */
  endsAt?: string;
  amountCents?: number;
  status: 'open' | 'waiting-on-me' | 'waiting-on-them' | 'paid' | 'done' | 'cancelled';
  channel?: string;
  /** Drafts to this party are copy-paste only, never adapter-sent. */
  schoolEmail?: boolean;
  note?: string;
  /** False when the source has no trustworthy date: age-based
   * findings must not clear (or accuse) this record by guess. */
  ageKnown?: boolean;
}

/** Every real connection implements this; the core never talks past it. */
export interface WatchAdapter {
  connectorId: string;
  fetchRecords(): Promise<WatchRecord[]>;
  /** Present only where the connector has change verbs. */
  perform?(action: ApprovedAction): Promise<{ receipt: string }>;
}

/** Example adapter: proof of shape, no account, no network, sends nothing. */
export function exampleAdapter(connectorId: string, records: WatchRecord[]): WatchAdapter {
  const sent: string[] = [];
  return {
    connectorId,
    fetchRecords: async () => records.filter((r) => r.connectorId === connectorId),
    perform: async (action) => {
      if (!connectorById(connectorId)?.change.length)
        throw new Error(`${connectorId} is read-only; the example adapter cannot perform.`);
      sent.push(action.id);
      return { receipt: `example:${connectorId}:${action.id}` };
    },
  };
}

/** @deprecated Use exampleAdapter; kept so older imports keep working. */
export const syntheticAdapter = exampleAdapter;

// ----------------------------------------------------------------- watchers

export type FindingKind =
  | 'unanswered' | 'quiet-thread' | 'overdue-payment' | 'overdue-follow-up'
  | 'stale-commitment' | 'open-promise' | 'renewal-soon' | 'calendar-conflict'
  | 'cold-lead' | 'unanswered-review' | 'late-deposit' | 'due-soon';

export interface Finding {
  recordId: string;
  kind: FindingKind;
  title: string;
  party: string;
  connectorId: string;
  ageDays: number;
  amountCents?: number;
  schoolEmail: boolean;
  score: number; // higher = sooner
  why: string;
}

export interface WatchThresholds {
  unansweredDays: number;
  quietDays: number;
  staleDays: number;
  renewalLeadDays: number;
}

export const DEFAULT_THRESHOLDS: WatchThresholds = {
  unansweredDays: 2, quietDays: 3, staleDays: 7, renewalLeadDays: 7,
};

const DAY = 86_400_000;
const daysBetween = (a: number, b: number) => Math.floor((b - a) / DAY);

/** Forgotten-thread detection over whatever adapters supplied. */
export function detectForgotten(
  records: WatchRecord[], nowIso: string,
  thresholds: WatchThresholds = DEFAULT_THRESHOLDS,
  suppressedIds: string[] = [],
): Finding[] {
  const now = Date.parse(nowIso);
  const suppressed = new Set(suppressedIds);
  const out: Finding[] = [];
  const push = (r: WatchRecord, kind: FindingKind, ageDays: number, why: string, boost = 0) => {
    if (suppressed.has(r.id)) return;
    const money = r.amountCents ? Math.min(40, r.amountCents / 2500) : 0;
    out.push({
      recordId: r.id, kind, title: r.title, party: r.party, connectorId: r.connectorId,
      ageDays, amountCents: r.amountCents, schoolEmail: !!r.schoolEmail,
      score: Math.round(ageDays * 2 + money + boost), why,
    });
  };
  const localDay = (ms: number) => {
    const d = new Date(ms);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  for (const r of records) {
    if (r.status === 'done' || r.status === 'paid' || r.status === 'cancelled') continue;
    // Date-only records age by local calendar days; undated records
    // (ageKnown false) and future/invalid stamps never age-accuse.
    const age = r.ageKnown === false || !Number.isFinite(Date.parse(r.updatedAt))
      ? -1
      : r.dueDateOnly || r.ageKnown
        ? Math.round((localDay(now) - Date.parse(`${r.updatedAt.slice(0, 10)}T00:00:00Z`)) / DAY)
        : daysBetween(Date.parse(r.updatedAt), now);
    const dueIn = !r.dueAt || !Number.isFinite(Date.parse(r.dueAt)) ? undefined
      : r.dueDateOnly
        ? Math.round((Date.parse(`${r.dueAt.slice(0, 10)}T00:00:00Z`) - localDay(now)) / DAY)
        : daysBetween(now, Date.parse(r.dueAt));
    switch (r.kind) {
      case 'thread':
        if (r.status === 'waiting-on-me' && age >= thresholds.unansweredDays)
          push(r, 'unanswered', age, `Waiting on your reply for ${age} day(s).`, 20);
        else if (r.status === 'waiting-on-them' && age >= thresholds.quietDays)
          push(r, 'quiet-thread', age, `Gone quiet for ${age} day(s) since your last message.`, 10);
        break;
      case 'lead':
        if (age >= thresholds.unansweredDays)
          push(r, 'cold-lead', age, `Lead untouched for ${age} day(s); leads go cold fast.`, 30);
        break;
      case 'invoice': case 'bill':
        if (dueIn !== undefined && dueIn < 0)
          push(r, 'overdue-payment', -dueIn, `${-dueIn} day(s) past due.`, 25);
        else if (dueIn !== undefined && dueIn <= 2)
          push(r, 'due-soon', Math.max(0, age), `Due in ${dueIn} day(s).`, 5);
        break;
      case 'deposit':
        if (dueIn !== undefined && dueIn < 0)
          push(r, 'late-deposit', -dueIn, `Deposit ${-dueIn} day(s) late.`, 25);
        break;
      case 'subscription': case 'charge':
        if (dueIn !== undefined && dueIn >= 0 && dueIn <= thresholds.renewalLeadDays)
          push(r, 'renewal-soon', thresholds.renewalLeadDays - dueIn,
            `Renews/charges in ${dueIn} day(s) — decide before it bills.`, 15);
        break;
      case 'commitment':
        if (age >= thresholds.staleDays)
          push(r, 'stale-commitment', age, `Commitment untouched for ${age} day(s).`, 10);
        break;
      case 'promise':
        if (age >= thresholds.unansweredDays)
          push(r, 'open-promise', age, `You promised this ${age} day(s) ago; still open.`, 20);
        break;
      case 'review':
        if (r.status === 'waiting-on-me' && age >= 0)
          push(r, 'unanswered-review', age, 'Review waiting on your reply draft.', 5);
        break;
      case 'task':
        if (dueIn !== undefined && dueIn < 0)
          push(r, 'overdue-follow-up', -dueIn, `Follow-up ${-dueIn} day(s) overdue.`, 15);
        break;
      case 'event': break; // conflicts below
    }
  }
  const events = records.filter((r) => r.kind === 'event' && r.status !== 'cancelled' && r.dueAt && r.endsAt && r.status === 'open' && Date.parse(r.endsAt) > now);
  for (let i = 0; i < events.length; i++) {
    for (let j = i + 1; j < events.length; j++) {
      const a = events[i], b = events[j];
      if (Date.parse(a.dueAt!) < Date.parse(b.endsAt!) && Date.parse(b.dueAt!) < Date.parse(a.endsAt!)) {
        if (!out.some((f) => f.recordId === a.id && f.kind === 'calendar-conflict')) {
          push(a, 'calendar-conflict', 0, `Overlaps "${safeLine(b.title)}" — which one moves?`, 35);
        }
        if (!out.some((f) => f.recordId === b.id && f.kind === 'calendar-conflict')) {
          push(b, 'calendar-conflict', 0, `Overlaps "${safeLine(a.title)}" — which one moves?`, 35);
        }
      }
    }
  }
  return out.sort((x, y) => y.score - x.score || y.ageDays - x.ageDays);
}

// ------------------------------------------------------------------- digest

export interface Digest {
  lines: string[];
  shown: number;
  omitted: number;
  partialNote?: string;
}

/** Morning digest: capped, ranked, omitted counted, partial data named. */
export function morningDigest(
  findings: Finding[], cap = 7, connectedCount?: number,
): Digest {
  const shown = findings.slice(0, Math.max(0, cap));
  const money = (cents?: number) => (cents ? ` — $${(cents / 100).toFixed(2)}` : '');
  const lines = shown.map((f, i) =>
    `${i + 1}. [${f.kind}] ${safeLine(f.title)} (${safeLine(f.party)})${money(f.amountCents)} — ${safeLine(f.why)}` +
    (f.schoolEmail ? ' [copy-paste only]' : ''));
  const partialNote = connectedCount !== undefined && connectedCount < CONNECTOR_REGISTRY.length
    ? `Partial picture: ${connectedCount} of ${CONNECTOR_REGISTRY.length} connectors connected; totals cover connected sources only.`
    : undefined;
  return { lines, shown: shown.length, omitted: findings.length - shown.length, partialNote };
}

/** Meeting-prep digest: today's events, open promises/questions under each. */
export function meetingPrep(records: WatchRecord[], dayIso: string): string[] {
  const day = dayIso.slice(0, 10);
  const events = records
    .filter((r) => r.kind === 'event' && r.status === 'open' && r.dueAt?.startsWith(day))
    .sort((a, b) => (a.dueAt! < b.dueAt! ? -1 : 1));
  const lines: string[] = [];
  for (const e of events) {
    lines.push(`${e.dueAt!.slice(11, 16)} ${safeLine(e.title)} (${safeLine(e.party)})`);
    for (const r of records) {
      if (r.party === e.party && r.id !== e.id && (r.kind === 'promise' || r.kind === 'thread')
        && r.status !== 'done' && r.status !== 'cancelled' && r.status !== 'paid') {
        lines.push(`  - ${r.kind}: ${safeLine(r.title)}`);
      }
    }
  }
  return lines.length ? lines : ['No meetings in the records scanned for that day.'];
}

// ------------------------------------------------------------- voice drafts

export interface VoiceProfile {
  formality: 'warm' | 'plain' | 'formal';
  signOff: string;
  avoidWords: string[];
  maxSentences: number;
}

export const DEFAULT_VOICE: VoiceProfile = {
  // No prefilled sign-off: drafts carry one only if the user typed it.
  formality: 'warm', signOff: '', avoidWords: [], maxSentences: 4,
};

export type CadenceStage = 'first' | 'nudge' | 'close-loop';

export function cadenceFor(ageDays: number): CadenceStage {
  return ageDays >= 8 ? 'close-loop' : ageDays >= 4 ? 'nudge' : 'first';
}

/** Draft a follow-up in the user's voice. Draft only — approval sends. */
export function draftFollowUp(f: Finding, voice: VoiceProfile = DEFAULT_VOICE): string {
  const party = safeLine(f.party);
  const first = party.split(' ')[0] || 'there';
  const greet = voice.formality === 'formal' ? `Dear ${party},` : `Hi ${first},`;
  const stage = cadenceFor(f.ageDays);
  // Recipient-facing wording per kind — never the dashboard explanation.
  const context: Partial<Record<FindingKind, string>> = {
    'unanswered': 'Sorry for the slow reply on my side.',
    'open-promise': 'I said I would follow up on this, so here it is.',
    'overdue-payment': 'This balance is now past its due date.',
    'late-deposit': 'The deposit date has passed.',
    'quiet-thread': 'I have not heard back, so I wanted to check in.',
    'cold-lead': 'Thanks for reaching out.',
  };
  const ctx = context[f.kind] ?? '';
  const body: Record<CadenceStage, string> = {
    'first': `Following up on ${safeLine(f.title).toLowerCase()}. ${ctx} Happy to help with the next step whenever you are ready.`,
    'nudge': `Checking in again on ${safeLine(f.title).toLowerCase()}. ${ctx} A short reply is plenty — even just where things stand.`,
    'close-loop': `Last check-in from me on ${safeLine(f.title).toLowerCase()}. ${ctx} Should I close this out, or is it still live on your side?`,
  };
  let text = `${greet}\n\n${body[stage]}${voice.signOff ? `\n\n${safeLine(voice.signOff)}` : ''}`;
  for (const w of voice.avoidWords) {
    if (w) text = text.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '').replace(/ {2,}/g, ' ');
  }
  const sentences = text.split(/(?<=[.!?])\s+/);
  if (sentences.length > voice.maxSentences + 2) text = sentences.slice(0, voice.maxSentences + 2).join(' ');
  return text;
}

// ----------------------------------------------------------------- approval

export interface DraftAction {
  id: string;
  recordId: string;
  connectorId: string;
  verb: string; // e.g. 'send message', 'send invoice', 'post', 'cancel', 'pay'
  to: string;
  text: string;
  schoolEmail: boolean;
}

export interface ApprovedAction extends DraftAction {
  approval: { via: 'thumbs-up' | 'text' | 'voice-note' | 'batch' | 'job-autonomy'; token: string };
}

/** Content-bound token: approval of one text never approves another. */
export function actionToken(a: DraftAction): string {
  const s = `${a.id}|${a.recordId}|${a.connectorId}|${a.verb}|${a.to}|${a.text}|${a.schoolEmail ? 'school' : 'direct'}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { hash ^= s.charCodeAt(i); hash = Math.imul(hash, 0x01000193); }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export type ApprovalSignal = 'approve' | 'reject' | 'edit' | 'unclear';

/** Thumbs-up, short text, or a voice-note transcript — one parser. */
export function parseApproval(input: string): ApprovalSignal {
  const t = input.trim().toLowerCase();
  if (t === '👍' || t === '👍🏽' || /^(yes|yeah|yep|send|send it|approve|approved|go ahead|ok send|do it)[.!]?$/.test(t)) return 'approve';
  if (/^(no|nope|don'?t send|cancel|stop)[.!]?$/.test(t)) return 'reject';
  if (/^(edit|change|rewrite|shorter|longer)\b/.test(t)) return 'edit';
  return 'unclear';
}

export function approveAction(
  a: DraftAction, input: string, via: ApprovedAction['approval']['via'] = 'text',
): { ok: boolean; action?: ApprovedAction; reason: string } {
  const signal = via === 'batch' || via === 'job-autonomy' ? 'approve' : parseApproval(input);
  if (signal !== 'approve') return { ok: false, reason: `Not approved (${signal}). Nothing sent.` };
  return { ok: true, action: { ...a, approval: { via, token: actionToken(a) } }, reason: 'Approved for this exact action.' };
}

/** Batch approval: one "send both" approves each named action, no others. */
export function approveBatch(actions: DraftAction[], input: string): ApprovedAction[] {
  // A plain "yes" approves one action, never a batch: batch needs
  // words that name the whole set.
  if (!/^(send both|send all|approve all|yes to all|approve both)[.!]?$/i.test(input.trim())) return [];
  return actions
    .map((a) => approveAction(a, 'yes', 'batch').action)
    .filter((a): a is ApprovedAction => !!a);
}

/**
 * Send only through the adapter, only with a matching approval token.
 * School-email actions are copy-paste only and never reach an adapter.
 */
export async function executeApproved(
  adapter: WatchAdapter, action: ApprovedAction,
): Promise<{ ok: boolean; receipt?: string; copyPaste?: string; reason: string }> {
  if (!action.text?.trim() || !action.to?.trim())
    return { ok: false, reason: 'Approved action has no recipient or text. Nothing sent.' };
  if (action.approval.token !== actionToken(action))
    return { ok: false, reason: 'Approval does not match this exact text/action. Nothing sent.' };
  if (action.schoolEmail)
    return { ok: true, copyPaste: action.text, reason: 'School email: copy-paste only — paste it yourself; nothing was sent by AnF.' };
  const spec = connectorById(action.connectorId);
  if (!spec) return { ok: false, reason: `Unknown connector ${action.connectorId}. Nothing sent.` };
  if (!spec.change.length)
    return { ok: false, reason: `${spec.label} is read-only in the registry; "${action.verb}" is not a change it can make. Nothing sent.` };
  const verbHead = action.verb.trim().split(' ')[0].toLowerCase();
  if (!verbHead || !spec.change.some((v) => v.toLowerCase().startsWith(verbHead)))
    return { ok: false, reason: `"${action.verb}" is not a registered change verb for ${spec.label} (${spec.change.join(', ')}). Nothing sent.` };
  if (adapter.connectorId !== action.connectorId || !adapter.perform)
    return { ok: false, reason: `No connected adapter can "${action.verb}" on ${action.connectorId}. Nothing sent.` };
  try {
    const { receipt } = await adapter.perform(action);
    if (!receipt?.trim()) return { ok: false, reason: 'Adapter returned no receipt, so no send is claimed. Nothing is marked sent.' };
    return { ok: true, receipt, reason: `Sent via ${action.connectorId} after your approval.` };
  } catch (e) {
    return { ok: false, reason: `Adapter failed (${e instanceof Error ? e.message : String(e)}). Nothing is marked sent.` };
  }
}

// --------------------------------------------------------------------- jobs

export type Autonomy = 'approve-each' | 'whole-job' | 'unattended-report';

export interface WatchJob {
  id: string;
  name: string;
  /** 0=Sunday..6=Saturday; empty = daily. */
  weekdays: number[];
  time: string; // HH:MM local
  /** Event rule instead of/alongside schedule, e.g. 'deposit-late'. */
  eventRule?: string;
  autonomy: Autonomy;
  enabled: boolean;
}

/** Plain-language job spec: "Monday 08:00 unanswered list, approve each". */
export function parseJobSpec(spec: string): WatchJob | null {
  const days: Record<string, number> = {
    sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  };
  const lower = spec.toLowerCase();
  const weekdays = Object.entries(days).filter(([d]) => lower.includes(d)).map(([, n]) => n);
  const time = lower.match(/(\d{1,2}):(\d{2})/);
  const eventRule = /deposit.*late|late.*deposit/.test(lower) ? 'deposit-late'
    : /new lead/.test(lower) ? 'new-lead' : undefined;
  if (time && (Number(time[1]) > 23 || Number(time[2]) > 59)) return null;
  if (!weekdays.length && !/daily|every day/.test(lower) && !eventRule) return null;
  const autonomy: Autonomy = /unattended|just report/.test(lower) ? 'unattended-report'
    : /whole job|approve the job/.test(lower) ? 'whole-job' : 'approve-each';
  const name = spec.replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|daily|every day)\b/gi, '')
    .replace(/\d{1,2}:\d{2}/, '').replace(/[, ]+/g, ' ').trim() || 'Watcher job';
  return {
    id: `job-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${weekdays.join('') || 'daily'}-${time ? `${time[1].padStart(2, '0')}${time[2]}` : '0800'}${eventRule ? `-${eventRule}` : ''}`,
    name, weekdays, time: time ? `${time[1].padStart(2, '0')}:${time[2]}` : '08:00',
    eventRule, autonomy, enabled: true,
  };
}

export function jobDue(job: WatchJob, nowIso: string, lastRunIso?: string): boolean {
  if (!job.enabled || job.eventRule) return false;
  const now = new Date(nowIso);
  if (job.weekdays.length && !job.weekdays.includes(now.getDay())) return false;
  const [hh, mm] = job.time.split(':').map(Number);
  const dueAt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm).getTime();
  if (now.getTime() < dueAt) return false;
  return !lastRunIso || Date.parse(lastRunIso) < dueAt;
}

export function eventJobFires(
  job: WatchJob, findings: Finding[], records: WatchRecord[] = [], nowIso?: string,
): boolean {
  if (!job.enabled || !job.eventRule) return false;
  if (job.eventRule === 'deposit-late') return findings.some((f) => f.kind === 'late-deposit');
  if (job.eventRule === 'new-lead') {
    // Arrival, not coldness: an open lead that landed in the last day.
    const now = nowIso ? Date.parse(nowIso) : Date.now();
    return records.some((r) => r.kind === 'lead' && r.status === 'open'
      && now - Date.parse(r.updatedAt) >= 0 && now - Date.parse(r.updatedAt) < DAY);
  }
  return false;
}

/** Evaluate jobs now: due schedule jobs + fired event jobs, with report lines.
 * Event jobs report each matching record once: lastRuns[job.id] carries the
 * handled record ids for event jobs, the last run instant for schedule jobs. */
export function evaluateJobs(
  jobs: WatchJob[], findings: Finding[], records: WatchRecord[], nowIso: string,
  lastRuns: Record<string, string> = {},
): { job: WatchJob; report: string; handledIds?: string[] }[] {
  const out: { job: WatchJob; report: string; handledIds?: string[] }[] = [];
  for (const job of jobs) {
    if (job.eventRule) {
      if (!job.enabled) continue;
      const now = Date.parse(nowIso);
      const matching = job.eventRule === 'deposit-late'
        ? findings.filter((f) => f.kind === 'late-deposit')
            .map((f) => ({ id: f.recordId, label: `${safeLine(f.title)} (${safeLine(f.party)})` }))
        : records.filter((r) => r.kind === 'lead' && r.status === 'open'
            && now - Date.parse(r.updatedAt) >= 0 && now - Date.parse(r.updatedAt) < DAY)
            .map((r) => ({ id: r.id, label: `${safeLine(r.title)} (${safeLine(r.party)})` }));
      const handledRaw = lastRuns[job.id] ?? '';
      let handled: Set<string>;
      try {
        const parsed = handledRaw.startsWith('[') ? JSON.parse(handledRaw) : null;
        handled = new Set(Array.isArray(parsed) ? parsed.map(String) : handledRaw.split(',').filter(Boolean));
      } catch { handled = new Set(handledRaw.split(',').filter(Boolean)); }
      const fresh = matching.filter((m) => !handled.has(m.id));
      if (fresh.length) out.push({
        job, handledIds: matching.map((m) => m.id),
        report: `${safeLine(job.name)}: ${fresh.map((m) => m.label).join('; ')}. Report only — nothing was sent, and no connection exists to send with.`,
      });
    } else if (jobDue(job, nowIso, lastRuns[job.id])) {
      out.push({ job, report: `${safeLine(job.name)}: ${findings.length} finding(s) waiting; top: ${findings[0] ? safeLine(findings[0].title) : 'none'}. Report only — nothing was sent.` });
    }
  }
  return out;
}

// ------------------------------------------------------- pipeline and money

export type LeadStage = 'inquiry' | 'quoted' | 'proposal' | 'contract' | 'won' | 'lost';
const STAGE_ORDER: LeadStage[] = ['inquiry', 'quoted', 'proposal', 'contract', 'won'];

export function advanceLead(stage: LeadStage, to: LeadStage): { ok: boolean; stage: LeadStage; reason: string } {
  if (to === 'lost') return { ok: true, stage: 'lost', reason: 'Marked lost; close-loop note drafted, not sent.' };
  if (stage === 'lost' || stage === 'won') return { ok: false, stage, reason: `Lead is ${stage}; reopen it first.` };
  if (STAGE_ORDER.indexOf(to) !== STAGE_ORDER.indexOf(stage) + 1)
    return { ok: false, stage, reason: `Pipeline moves one step: ${stage} → ${STAGE_ORDER[STAGE_ORDER.indexOf(stage) + 1]}.` };
  return { ok: true, stage: to, reason: `Moved to ${to}.` };
}

export interface QuoteLine { label: string; qty: number; unitCents: number }

export function quoteDraft(party: string, lines: QuoteLine[], terms: string): string {
  if (!lines.length || lines.some((l) => !Number.isFinite(l.qty) || !Number.isFinite(l.unitCents) || l.qty <= 0 || l.unitCents < 0)) throw new Error('Quote lines need a positive quantity and a non-negative price; no total was invented.');
  const total = lines.reduce((s, l) => s + l.qty * l.unitCents, 0);
  const rows = lines.map((l) =>
    `- ${safeLine(l.label)} × ${l.qty} @ $${(l.unitCents / 100).toFixed(2)} = $${((l.qty * l.unitCents) / 100).toFixed(2)}`);
  return [`Quote for ${safeLine(party)}`, ...rows, `Total: $${(total / 100).toFixed(2)}`, `Terms: ${safeLine(terms)}`,
    'Draft only — send after your approval.'].join('\n');
}

/** Owed money ranked by size + lateness, partial picture named. */
export function owedRanking(records: WatchRecord[], nowIso: string): Finding[] {
  return detectForgotten(records, nowIso)
    .filter((f) => f.kind === 'overdue-payment' || f.kind === 'late-deposit')
    .sort((a, b) => (b.amountCents ?? 0) - (a.amountCents ?? 0) || b.ageDays - a.ageDays);
}

/** Scope-creep check: new asks beside the agreed deliverables. */
export function scopeCheck(agreed: string[], newAsks: string[]): { ask: string; coveredBy?: string }[] {
  return newAsks.map((ask) => {
    const words = ask.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    const coveredBy = agreed.find((a) => words.some((w) => a.toLowerCase().includes(w)));
    return coveredBy ? { ask, coveredBy } : { ask };
  });
}

// ---------------------------------------------------- scheduling and mining

/** Open slots on a day from connected-calendar events (UTC clock here). */
export function findOpenSlots(
  records: WatchRecord[], dayIso: string, durationMin: number,
  dayStart = '09:00', dayEnd = '17:00',
): string[] {
  if (!Number.isFinite(durationMin) || durationMin <= 0) return [];
  const day = dayIso.slice(0, 10);
  const winStart = Date.parse(`${day}T${dayStart}:00Z`);
  const winEnd = Date.parse(`${day}T${dayEnd}:00Z`);
  const busy = records
    .filter((r) => r.kind === 'event' && r.status !== 'cancelled' && r.dueAt && r.endsAt
      && Date.parse(r.dueAt) < winEnd && Date.parse(r.endsAt) > winStart)
    .map((r) => [Date.parse(r.dueAt!), Date.parse(r.endsAt!)] as const)
    .sort((a, b) => a[0] - b[0]);
  const at = (hhmm: string) => Date.parse(`${day}T${hhmm}:00Z`);
  const slots: string[] = [];
  let cursor = at(dayStart);
  const end = at(dayEnd);
  if (!Number.isFinite(cursor) || !Number.isFinite(end) || end <= cursor) return [];
  for (const [s, e] of [...busy, [end, end] as const]) {
    while (cursor + durationMin * 60_000 <= Math.min(s, end)) {
      slots.push(new Date(cursor).toISOString().slice(11, 16));
      cursor += durationMin * 60_000;
    }
    cursor = Math.max(cursor, e);
  }
  return slots;
}

/** Historical mining: past inquirers matching a reopened date/topic. */
export function mineHistory(records: WatchRecord[], topic: string): WatchRecord[] {
  const t = topic.toLowerCase();
  return records.filter((r) =>
    (r.kind === 'lead' || r.kind === 'thread')
    && (r.title.toLowerCase().includes(t) || (r.note ?? '').toLowerCase().includes(t)));
}

/** Community lead watch: intent-match public posts, draft only. */
export function communityLeadMatch(
  posts: { id: string; text: string; group: string }[], services: string[],
): { postId: string; group: string; matched: string }[] {
  const intent = /\b(looking for|need|recommend|anyone know|seeking)\b/i;
  const out: { postId: string; group: string; matched: string }[] = [];
  for (const p of posts) {
    if (!intent.test(p.text)) continue;
    const matched = services.find((s) => p.text.toLowerCase().includes(s.toLowerCase()));
    if (matched) out.push({ postId: p.id, group: p.group, matched });
  }
  return out;
}

// ------------------------------------------------------- standing rules etc

export interface StandingRules {
  voice: VoiceProfile;
  /** "Stop bringing this up" — record ids the watchers skip. */
  suppressions: string[];
  /** e.g. "current rate sheet over old correspondence". */
  sourcePrecedence: string[];
}

export const DEFAULT_RULES: StandingRules = {
  voice: DEFAULT_VOICE, suppressions: [], sourcePrecedence: [],
};

/** Editable memory surface: what AnF learned, in plain lines. */
export function standingRulesLines(rules: StandingRules): string[] {
  return [
    `Voice: ${rules.voice.formality}, sign-off ${rules.voice.signOff ? `"${safeLine(rules.voice.signOff)}"` : 'not set (none is added for you)'}, max ${rules.voice.maxSentences} sentences` +
      (rules.voice.avoidWords.length ? `, avoid: ${rules.voice.avoidWords.join(', ')}` : ''),
    `Suppressed (stop bringing up): ${rules.suppressions.length ? rules.suppressions.join(', ') : 'none'}`,
    `Source precedence: ${rules.sourcePrecedence.length ? rules.sourcePrecedence.join(' · ') : 'none set'}`,
  ];
}

/** Local share-page artifact: one markdown page, shared by the user. */
export function sharePageMarkdown(title: string, sections: { heading: string; lines: string[] }[]): string {
  const out = [`# ${safeLine(title)}`, ''];
  for (const s of sections) out.push(`## ${safeLine(s.heading)}`, ...s.lines.map((l) => `- ${safeLine(l)}`), '');
  out.push('Made locally in AnF from records you chose; share it only where you choose.');
  return out.join('\n');
}

// ------------------------------------------------------------------ receipt

export function watchDeskReceipt(
  findings: Finding[], digest: Digest, jobs: WatchJob[], date: string,
  opts: { sourceLabel?: string; example?: boolean } = {},
): string {
  const lines = [
    `## Watch desk — ${safeLine(date)}`, '',
    ...(opts.example
      ? ['Example data — not connected. The records below are made up to show the shape; they are not yours.', '']
      : []),
    WATCH_DESK_LIMITS, '',
    `Source scanned: ${safeLine(opts.sourceLabel ?? 'your local notes in this install')}.`,
    `Connector registry: ${CONNECTOR_REGISTRY.length} catalogue entries ` +
      `(wave 1: ${connectorsByWave(1).length}, wave 2: ${connectorsByWave(2).length}, ` +
      `wave 3: ${connectorsByWave(3).length}, wave 4: ${connectorsByWave(4).length}) — none connected in this panel.`,
    '', '### Morning digest (capped, ranked)',
    ...(digest.lines.length ? digest.lines : ['Nothing needs you from the records scanned.']),
  ];
  if (digest.omitted) lines.push(`…and ${digest.omitted} more, below the cap.`);
  if (digest.partialNote) lines.push(digest.partialNote);
  lines.push('', '### Watcher jobs');
  lines.push(...(jobs.length
    ? [...jobs.map((j) => `- ${safeLine(j.name)} — ${j.eventRule ? `when ${j.eventRule}` : `${j.weekdays.length ? j.weekdays.join('/') : 'daily'} ${j.time}`} · autonomy: ${j.autonomy}`),
      'Jobs live in this panel session only and are checked only when you run the watchers here. Nothing runs on a schedule and nothing is sent.']
    : ['No jobs set in this session. Example: "Monday 08:00 unanswered list".']));
  lines.push('', `Findings: ${findings.length}. Nothing was sent; drafts wait for your approval.`);
  return lines.join('\n');
}

/** Example records, shown only behind the explicit example toggle. */
export function exampleRecords(nowIso: string): WatchRecord[] {
  const at = (days: number) => new Date(Date.parse(nowIso) + days * DAY).toISOString();
  return [
    { id: 'syn-thread-1', connectorId: 'gmail', kind: 'thread', title: 'Example: Hall booking question', party: 'Ada Example', updatedAt: at(-4), status: 'waiting-on-me' },
    { id: 'syn-thread-2', connectorId: 'whatsapp', kind: 'thread', title: 'Example: Quote sent, no reply', party: 'Ben Example', updatedAt: at(-9), status: 'waiting-on-them', channel: 'whatsapp' },
    { id: 'syn-lead-1', connectorId: 'gmail', kind: 'lead', title: 'Example: New inquiry: spring event', party: 'Cora Example', updatedAt: at(-3), status: 'open' },
    { id: 'syn-invoice-1', connectorId: 'quickbooks', kind: 'invoice', title: 'Example: Invoice 1042', party: 'Dan Example', updatedAt: at(-20), dueAt: at(-6), amountCents: 125000, status: 'open' },
    { id: 'syn-deposit-1', connectorId: 'quickbooks', kind: 'deposit', title: 'Example: Event deposit', party: 'Eve Example', updatedAt: at(-10), dueAt: at(-2), amountCents: 50000, status: 'open' },
    { id: 'syn-sub-1', connectorId: 'bank-cards', kind: 'subscription', title: 'Example: Design tool subscription', party: 'Vendor Example', updatedAt: at(-25), dueAt: at(3), amountCents: 1900, status: 'open' },
    { id: 'syn-promise-1', connectorId: 'gmail', kind: 'promise', title: 'Example: Send the price list', party: 'Fay Example', updatedAt: at(-5), status: 'open' },
    { id: 'syn-commit-1', connectorId: 'slack', kind: 'commitment', title: 'Example: Review the rota draft', party: 'Team Example', updatedAt: at(-12), status: 'open' },
    { id: 'syn-school-1', connectorId: 'gmail', kind: 'thread', title: 'Example: Course question', party: 'Prof Example', updatedAt: at(-3), status: 'waiting-on-me', schoolEmail: true },
    // Conflicting example events stay in the future whenever the
    // toggle is opened, so the example shape does not silently decay.
    ...(() => {
      const dayStart = Date.parse(`${at(0).slice(0, 10)}T10:00:00Z`);
      const start = Math.max(dayStart, Date.parse(nowIso) + 3_600_000);
      const iso = (ms: number) => new Date(ms).toISOString();
      return [
        { id: 'syn-event-1', connectorId: 'google-calendar', kind: 'event' as const, title: 'Example: Site visit', party: 'Ada Example', updatedAt: at(-1), dueAt: iso(start), endsAt: iso(start + 3_600_000), status: 'open' as const },
        { id: 'syn-event-2', connectorId: 'google-calendar', kind: 'event' as const, title: 'Example: Call with supplier', party: 'Gus Example', updatedAt: at(-1), dueAt: iso(start + 1_800_000), endsAt: iso(start + 5_400_000), status: 'open' as const },
      ];
    })(),
    { id: 'syn-review-1', connectorId: 'google-business', kind: 'review', title: 'Example: Five-star review', party: 'Hal Example', updatedAt: at(-2), status: 'waiting-on-me' },
  ];
}

/** @deprecated Use exampleRecords; kept so older imports keep working. */
export const syntheticRecords = exampleRecords;
