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
 * cancelled, or paid without approval bound to that exact action.
 * Job autonomy is report-only in this demonstration. School-
 * email drafts are copy-paste only. No connection is claimed live
 * here: adapters are interfaces, and the bundled adapter is synthetic.
 */

export const WATCH_DESK_LIMITS =
  'Connect anything you grant, wave by wave; your data stays in this install and is not exported anywhere else. ' +
  'Watchers only read through adapters you connected. Nothing is sent, posted, cancelled, or paid without your ' +
  'approval of that exact action. Jobs are report-only here. School-email drafts are copy-paste only. ' +
  'The records below are synthetic until you connect a real account.';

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
}

const c = (
  id: string, label: string, category: ConnectorCategory, wave: 1 | 2 | 3 | 4,
  read: string[], change: string[], wall?: string,
): ConnectorSpec => ({ id, label, category, wave, read, change, wall });

/** Read/change verbs shown before connecting; read-first, write on need. */
export const CONNECTOR_REGISTRY: ConnectorSpec[] = [
  // Wave 1 — channels, mail, calendar, contacts
  c('whatsapp', 'WhatsApp', 'channel', 1, ['chats', 'voice notes', 'photos'], ['send message', 'send draft for approval'], 'WhatsApp Business Platform number + Meta verification; interim: user-granted access in install'),
  c('sms', 'SMS / business number', 'channel', 1, ['texts', 'missed calls'], ['send text from your number'], 'Telephony account + per-message cost (spending tap)'),
  c('imessage', 'iMessage', 'channel', 1, ['group chats'], ['reply in thread'], 'No Apple third-party API; route via SMS/WhatsApp/app or a user-granted Mac relay'),
  c('slack', 'Slack', 'channel', 1, ['channels', 'DMs', 'people'], ['send message', 'post update', 'start DM'], 'Workspace OAuth sign-in'),
  c('browser', 'Browser app', 'channel', 1, ['same account, every channel'], ['approve', 'edit drafts']),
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
  c('fathom', 'Fathom', 'meeting-notes', 3, ['meeting notes', 'transcripts'], []),
  c('fellow', 'Fellow', 'meeting-notes', 3, ['meeting notes'], ['add action item']),
  c('granola', 'Granola', 'meeting-notes', 3, ['meeting notes', 'transcripts'], []),
  c('omi', 'Omi', 'meeting-notes', 3, ['captured conversations'], []),
  c('pocket', 'Pocket', 'meeting-notes', 3, ['saved items'], []),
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
  /** ISO instant an event ends (conflict detection). */
  endsAt?: string;
  amountCents?: number;
  status: 'open' | 'waiting-on-me' | 'waiting-on-them' | 'paid' | 'done' | 'cancelled';
  channel?: string;
  /** Drafts to this party are copy-paste only, never adapter-sent. */
  schoolEmail?: boolean;
  note?: string;
}

/** Every real connection implements this; the core never talks past it. */
export interface WatchAdapter {
  connectorId: string;
  fetchRecords(): Promise<WatchRecord[]>;
  /** Present only where the connector has change verbs. */
  perform?(action: ApprovedAction): Promise<{ receipt: string }>;
}

/** Synthetic adapter: proof of shape, no account, no network. */
export function syntheticAdapter(connectorId: string, records: WatchRecord[]): WatchAdapter {
  const sent: string[] = [];
  return {
    connectorId,
    fetchRecords: async () => records.filter((r) => r.connectorId === connectorId),
    perform: async (action) => {
      if (!connectorById(connectorId)?.change.length)
        throw new Error(`${connectorId} is read-only; synthetic adapter cannot perform.`);
      sent.push(action.id);
      return { receipt: `synthetic:${connectorId}:${action.id}` };
    },
  };
}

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
  for (const r of records) {
    if (r.status === 'done' || r.status === 'paid' || r.status === 'cancelled') continue;
    const age = daysBetween(Date.parse(r.updatedAt), now);
    const dueIn = r.dueAt ? daysBetween(now, Date.parse(r.dueAt)) : undefined;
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
        if (r.status === 'waiting-on-me')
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
        push(a, 'calendar-conflict', 0, `Overlaps "${b.title}" — which one moves?`, 35);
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
    `${i + 1}. [${f.kind}] ${f.title} (${f.party})${money(f.amountCents)} — ${f.why}` +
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
    .filter((r) => r.kind === 'event' && r.status !== 'cancelled' && r.dueAt?.startsWith(day))
    .sort((a, b) => (a.dueAt! < b.dueAt! ? -1 : 1));
  const lines: string[] = [];
  for (const e of events) {
    lines.push(`${e.dueAt!.slice(11, 16)} ${e.title} (${e.party})`);
    for (const r of records) {
      if (r.party === e.party && r.id !== e.id && (r.kind === 'promise' || r.kind === 'thread')
        && r.status !== 'done') {
        lines.push(`  - ${r.kind}: ${r.title}`);
      }
    }
  }
  return lines.length ? lines : ['No meetings on the connected calendars for that day.'];
}

// ------------------------------------------------------------- voice drafts

export interface VoiceProfile {
  formality: 'warm' | 'plain' | 'formal';
  signOff: string;
  avoidWords: string[];
  maxSentences: number;
}

export const DEFAULT_VOICE: VoiceProfile = {
  formality: 'warm', signOff: 'Thank you', avoidWords: [], maxSentences: 4,
};

export type CadenceStage = 'first' | 'nudge' | 'close-loop';

export function cadenceFor(ageDays: number): CadenceStage {
  return ageDays >= 8 ? 'close-loop' : ageDays >= 4 ? 'nudge' : 'first';
}

/** Draft a follow-up in the user's voice. Draft only — approval sends. */
export function draftFollowUp(f: Finding, voice: VoiceProfile = DEFAULT_VOICE): string {
  const first = f.party.split(' ')[0] || 'there';
  const greet = voice.formality === 'formal' ? `Dear ${f.party},` : `Hi ${first},`;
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
    'first': `Following up on ${f.title.toLowerCase()}. ${ctx} Happy to help with the next step whenever you are ready.`,
    'nudge': `Checking in again on ${f.title.toLowerCase()}. ${ctx} A short reply is plenty — even just where things stand.`,
    'close-loop': `Last check-in from me on ${f.title.toLowerCase()}. ${ctx} Should I close this out, or is it still live on your side?`,
  };
  let text = `${greet}\n\n${body[stage]}\n\n${voice.signOff}`;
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
  approval: { via: 'thumbs-up' | 'text' | 'voice-note' | 'batch' };
}

// An approval exists only as the exact immutable object minted here, in this
// process. A copied or deserialized object is not evidence of user approval.
const pendingApprovals = new WeakSet<ApprovedAction>();
type ApprovalVia = ApprovedAction['approval']['via'] | 'job-autonomy';

function mintApproval(a: DraftAction, via: ApprovedAction['approval']['via']): ApprovedAction {
  const action = Object.freeze({
    id: a.id, recordId: a.recordId, connectorId: a.connectorId,
    verb: a.verb, to: a.to, text: a.text, schoolEmail: a.schoolEmail,
    approval: Object.freeze({ via }),
  });
  pendingApprovals.add(action);
  return action;
}

// Only current demonstration routes have an execution contract. Registry
// change labels describe capabilities, not wildcard permission to execute.
const followUpVerbs: Readonly<Record<string, string>> = Object.freeze({
  gmail: 'send message', outlook: 'send message', 'icloud-mail': 'send message',
  whatsapp: 'send message', slack: 'send message',
  quickbooks: 'send on approval', 'google-business': 'post on approval',
});
export function followUpVerb(connectorId: string): string | undefined {
  return Object.hasOwn(followUpVerbs, connectorId) ? followUpVerbs[connectorId] : undefined;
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
  a: DraftAction, input: string, via: ApprovalVia = 'text',
): { ok: boolean; action?: ApprovedAction; reason: string } {
  const signal = parseApproval(input);
  if (signal !== 'approve' || (via !== 'text' && via !== 'thumbs-up' && via !== 'voice-note'))
    return { ok: false, reason: 'Not explicitly approved for this action. Nothing sent.' };
  return { ok: true, action: mintApproval(a, via), reason: 'Approved for this exact action.' };
}

/** Only explicit batch assent applies to the fixed displayed action list. */
export function approveBatch(actions: DraftAction[], input: string): ApprovedAction[] {
  const signal = input.trim().toLowerCase().replace(/[.!]$/, '');
  if (actions.length < 2 || new Set(actions.map(a => a.id)).size !== actions.length ||
      (signal === 'send both' ? actions.length !== 2 : !['send all', 'approve all', 'yes to all'].includes(signal))) return [];
  return actions.map(a => mintApproval(a, 'batch'));
}

/** Consume once before any adapter call (including a failing call). */
export async function executeApproved(
  adapter: WatchAdapter, action: ApprovedAction,
): Promise<{ ok: boolean; receipt?: string; copyPaste?: string; reason: string }> {
  if (!pendingApprovals.delete(action))
    return { ok: false, reason: 'No current approval for this exact action. Nothing sent.' };
  const spec = connectorById(action.connectorId);
  if (!spec || adapter.connectorId !== action.connectorId ||
      followUpVerb(action.connectorId) !== action.verb)
    return { ok: false, reason: 'No supported adapter route for this exact action. Nothing sent.' };
  if (action.schoolEmail)
    return { ok: true, copyPaste: action.text, reason: 'School email: copy-paste only — paste it yourself; nothing was sent by AnF.' };
  if (!adapter.perform)
    return { ok: false, reason: 'No connected adapter can perform this action. Nothing sent.' };
  const { receipt } = await adapter.perform(action);
  return { ok: true, receipt, reason: `Sent via ${action.connectorId} after your approval.` };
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
            .map((f) => ({ id: f.recordId, label: `${f.title} (${f.party})` }))
        : records.filter((r) => r.kind === 'lead' && r.status === 'open'
            && now - Date.parse(r.updatedAt) >= 0 && now - Date.parse(r.updatedAt) < DAY)
            .map((r) => ({ id: r.id, label: `${r.title} (${r.party})` }));
      const handled = new Set((lastRuns[job.id] ?? '').split(',').filter(Boolean));
      const fresh = matching.filter((m) => !handled.has(m.id));
      if (fresh.length) out.push({
        job, handledIds: matching.map((m) => m.id),
        report: `${job.name}: ${fresh.map((m) => m.label).join('; ')}. Autonomy ${job.autonomy} — reports only; sends still need explicit approval.`,
      });
    } else if (jobDue(job, nowIso, lastRuns[job.id])) {
      out.push({ job, report: `${job.name}: ${findings.length} finding(s) waiting; top: ${findings[0]?.title ?? 'none'}. Autonomy ${job.autonomy} — reports only; sends still need explicit approval.` });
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
  const total = lines.reduce((s, l) => s + l.qty * l.unitCents, 0);
  const rows = lines.map((l) =>
    `- ${l.label} × ${l.qty} @ $${(l.unitCents / 100).toFixed(2)} = $${((l.qty * l.unitCents) / 100).toFixed(2)}`);
  return [`Quote for ${party}`, ...rows, `Total: $${(total / 100).toFixed(2)}`, `Terms: ${terms}`,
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
    `Voice: ${rules.voice.formality}, sign-off "${rules.voice.signOff}", max ${rules.voice.maxSentences} sentences` +
      (rules.voice.avoidWords.length ? `, avoid: ${rules.voice.avoidWords.join(', ')}` : ''),
    `Suppressed (stop bringing up): ${rules.suppressions.length ? rules.suppressions.join(', ') : 'none'}`,
    `Source precedence: ${rules.sourcePrecedence.length ? rules.sourcePrecedence.join(' · ') : 'none set'}`,
  ];
}

/** Local share-page artifact: one markdown page, shared by the user. */
export function sharePageMarkdown(title: string, sections: { heading: string; lines: string[] }[]): string {
  const out = [`# ${title}`, ''];
  for (const s of sections) out.push(`## ${s.heading}`, ...s.lines.map((l) => `- ${l}`), '');
  out.push('Made locally in AnF from your connected records; share it only where you choose.');
  return out.join('\n');
}

// ------------------------------------------------------------------ receipt

export function watchDeskReceipt(
  findings: Finding[], digest: Digest, jobs: WatchJob[], date: string,
): string {
  const lines = [
    `## Watch desk — ${date}`, '', WATCH_DESK_LIMITS, '',
    `Connectors in registry: ${CONNECTOR_REGISTRY.length} ` +
      `(wave 1: ${connectorsByWave(1).length}, wave 2: ${connectorsByWave(2).length}, ` +
      `wave 3: ${connectorsByWave(3).length}, wave 4: ${connectorsByWave(4).length})`,
    '', '### Morning digest (capped, ranked)',
    ...(digest.lines.length ? digest.lines : ['Nothing needs you from the connected records.']),
  ];
  if (digest.omitted) lines.push(`…and ${digest.omitted} more, below the cap.`);
  if (digest.partialNote) lines.push(digest.partialNote);
  lines.push('', '### Watcher jobs');
  lines.push(...(jobs.length
    ? jobs.map((j) => `- ${j.name} — ${j.eventRule ? `when ${j.eventRule}` : `${j.weekdays.length ? j.weekdays.join('/') : 'daily'} ${j.time}`} · autonomy: ${j.autonomy} · ${j.enabled ? 'on' : 'off'}`)
    : ['No jobs set. Example: "Monday 08:00 unanswered list".']));
  lines.push('', `Findings: ${findings.length}. Nothing was sent; drafts wait for your approval.`);
  return lines.join('\n');
}

/** Synthetic records so the panel proves every watcher without an account. */
export function syntheticRecords(nowIso: string): WatchRecord[] {
  const at = (days: number) => new Date(Date.parse(nowIso) + days * DAY).toISOString();
  return [
    { id: 'syn-thread-1', connectorId: 'gmail', kind: 'thread', title: 'Hall booking question', party: 'Ada Example', updatedAt: at(-4), status: 'waiting-on-me' },
    { id: 'syn-thread-2', connectorId: 'whatsapp', kind: 'thread', title: 'Quote sent, no reply', party: 'Ben Example', updatedAt: at(-9), status: 'waiting-on-them', channel: 'whatsapp' },
    { id: 'syn-lead-1', connectorId: 'gmail', kind: 'lead', title: 'New inquiry: spring event', party: 'Cora Example', updatedAt: at(-3), status: 'open' },
    { id: 'syn-invoice-1', connectorId: 'quickbooks', kind: 'invoice', title: 'Invoice 1042', party: 'Dan Example', updatedAt: at(-20), dueAt: at(-6), amountCents: 125000, status: 'open' },
    { id: 'syn-deposit-1', connectorId: 'quickbooks', kind: 'deposit', title: 'Event deposit', party: 'Eve Example', updatedAt: at(-10), dueAt: at(-2), amountCents: 50000, status: 'open' },
    { id: 'syn-sub-1', connectorId: 'bank-cards', kind: 'subscription', title: 'Design tool subscription', party: 'Vendor Example', updatedAt: at(-25), dueAt: at(3), amountCents: 1900, status: 'open' },
    { id: 'syn-promise-1', connectorId: 'gmail', kind: 'promise', title: 'Send the price list', party: 'Fay Example', updatedAt: at(-5), status: 'open' },
    { id: 'syn-commit-1', connectorId: 'slack', kind: 'commitment', title: 'Review the rota draft', party: 'Team Example', updatedAt: at(-12), status: 'open' },
    { id: 'syn-school-1', connectorId: 'gmail', kind: 'thread', title: 'Course question', party: 'Prof Example', updatedAt: at(-3), status: 'waiting-on-me', schoolEmail: true },
    { id: 'syn-event-1', connectorId: 'google-calendar', kind: 'event', title: 'Site visit', party: 'Ada Example', updatedAt: at(-1), dueAt: at(0).slice(0, 11) + '10:00:00Z', endsAt: at(0).slice(0, 11) + '11:00:00Z', status: 'open' },
    { id: 'syn-event-2', connectorId: 'google-calendar', kind: 'event', title: 'Call with supplier', party: 'Gus Example', updatedAt: at(-1), dueAt: at(0).slice(0, 11) + '10:30:00Z', endsAt: at(0).slice(0, 11) + '11:30:00Z', status: 'open' },
    { id: 'syn-review-1', connectorId: 'google-business', kind: 'review', title: 'Five-star review', party: 'Hal Example', updatedAt: at(-2), status: 'waiting-on-me' },
  ];
}
