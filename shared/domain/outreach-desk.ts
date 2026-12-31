// Outreach Desk: local, human-approved outreach pipeline. Original
// slice from the Dec 31, 2026 study round (find -> signal ->
// decision-maker -> personal draft -> human approve before send).
// Functioning on-device: lead pipeline with enforced stage order,
// cost shown and confirmed BEFORE any paid search is recorded,
// opt-out list honoured at draft, approval and send-mark time,
// personal-draft builder + lint (opt-out line, sender identity, no
// deceptive subject), cold-email law checklist, running-cost
// calculator, receipt export. Manual, labelled: this desk sends
// nothing, searches nothing and pays for nothing. Searching, paying
// and sending are user taps outside AnF; "sent" here only records
// that the user sent it themselves after approving it here.
// Honest cost note: AGPL/open-source outreach software can be free
// to download and still need a paid model plan, a mailbox and a
// domain to run — the calculator below totals what the user enters,
// it invents no prices.
export const OUTREACH_CHECKED = '2026-12-31';
export const OUTREACH_DISCLAIMER =
  'Local pipeline only — this desk sends nothing, searches nothing ' +
  'and pays for nothing. Nothing leaves this device from here. ' +
  'Cold-email rules below are a checklist, NOT legal advice; ' +
  'check the law where you and the recipient are before sending.';

export type LeadStage =
  | 'found' | 'signal' | 'decision_maker' | 'drafted'
  | 'pending_approval' | 'approved' | 'sent' | 'rejected'
  | 'opted_out';

export const STAGE_ORDER: LeadStage[] = [
  'found', 'signal', 'decision_maker', 'drafted',
  'pending_approval', 'approved', 'sent',
];

export interface SearchQuote {
  provider: string;      // where the user would search (their tap)
  estCost: number;       // shown BEFORE the search runs
  currency: string;
  confirmed: boolean;    // user saw the cost and said go
}

export interface Lead {
  id: string;
  company: string;
  signal: string;        // what changed there, in the user's words
  decisionMaker: string; // name + role, found by the user
  contact: string;       // email the user already lawfully holds
  lawfulBasis: string;   // e.g. legitimate interest note, consent
  quote: SearchQuote;
  stage: LeadStage;
  draftSubject: string;
  draftBody: string;
  approvedBy: string;    // '' until a human approves in this desk
  history: string[];
}

export interface OutreachState {
  leads: Lead[];
  optOuts: string[];     // emails or domains, lower-cased
}

export const emptyState = (): OutreachState => ({leads: [], optOuts: []});

const clean = (s: string) => String(s ?? '').trim();
const norm = (s: string) => clean(s).toLowerCase();

export function isOptedOut(state: OutreachState, contact: string): boolean {
  const c = norm(contact);
  if (!c) return false;
  const domain = c.includes('@') ? c.split('@').pop() ?? '' : c;
  return state.optOuts.some((o) => o === c || (domain !== '' && o === domain));
}

export function addOptOut(state: OutreachState, entry: string): OutreachState {
  const e = norm(entry).replace(/^@/, '');
  if (!e || (!e.includes('@') && !e.includes('.')))
    throw new Error('opt-out needs an email address or a domain');
  const optOuts = state.optOuts.includes(e)
    ? state.optOuts : [...state.optOuts, e];
  // Honoured immediately: live leads matching THIS new entry stop
  // here. Leads already stopped by an earlier opt-out (or rejected /
  // sent) keep their stage and history untouched — no re-appending
  // the same opt-out to every previously opted lead.
  const leads = state.leads.map((l) =>
    l.stage !== 'sent' && l.stage !== 'rejected' &&
    l.stage !== 'opted_out' &&
    isOptedOut({leads: [], optOuts: [e]}, l.contact)
      ? {...l, stage: 'opted_out' as LeadStage,
         history: [...l.history, `opt-out honoured: ${e}`]}
      : l);
  return {leads, optOuts};
}

function checkQuote(quote: SearchQuote): void {
  if (!clean(quote.provider)) throw new Error('search provider required');
  if (!Number.isFinite(quote.estCost) || quote.estCost < 0)
    throw new Error('estimated search cost must be a number >= 0');
  if (!clean(quote.currency)) throw new Error('currency required');
  // Cost-before-search gate: a paid search is never recorded until
  // the user has seen the estimate and confirmed it.
  if (quote.estCost > 0 && !quote.confirmed)
    throw new Error(
      `cost shown before search: confirm the ${quote.currency} ` +
      `${quote.estCost} estimate for ${quote.provider} first`);
}

export function addLead(
  state: OutreachState,
  input: Omit<Lead, 'stage' | 'draftSubject' | 'draftBody' |
    'approvedBy' | 'history'>,
): OutreachState {
  if (!clean(input.id)) throw new Error('lead id required');
  if (state.leads.some((l) => l.id === input.id))
    throw new Error(`duplicate lead id ${input.id}`);
  if (!clean(input.company)) throw new Error('company required');
  if (!clean(input.contact) || !clean(input.contact).includes('@'))
    throw new Error('a contact email the user lawfully holds is required');
  checkQuote(input.quote);
  if (state.leads.some((l) => norm(l.contact) === norm(input.contact) &&
      l.stage !== 'rejected' && l.stage !== 'opted_out'))
    throw new Error(`${input.contact} already has a live lead — ` +
      'one personal note, never a double-send');
  if (isOptedOut(state, input.contact))
    throw new Error(`${input.contact} is on the opt-out list — not added`);
  const lead: Lead = {
    ...input, stage: 'found', draftSubject: '', draftBody: '',
    approvedBy: '',
    history: [`found via ${input.quote.provider} ` +
      `(est. ${input.quote.currency} ${input.quote.estCost}, ` +
      `${input.quote.confirmed ? 'confirmed before search' : 'free'})`],
  };
  return {...state, leads: [...state.leads, lead]};
}

function patch(state: OutreachState, id: string,
               fn: (l: Lead) => Lead): OutreachState {
  if (!state.leads.some((l) => l.id === id))
    throw new Error(`unknown lead ${id}`);
  return {...state,
    leads: state.leads.map((l) => (l.id === id ? fn(l) : l))};
}

const get = (state: OutreachState, id: string): Lead => {
  const l = state.leads.find((x) => x.id === id);
  if (!l) throw new Error(`unknown lead ${id}`);
  return l;
};

function requireStage(l: Lead, want: LeadStage, action: string): void {
  if (l.stage !== want)
    throw new Error(
      `${action} needs stage ${want}, lead is ${l.stage} — ` +
      'pipeline order is find -> signal -> decision-maker -> ' +
      'draft -> approval -> send');
}

export function recordSignal(state: OutreachState, id: string,
                             signal: string): OutreachState {
  const l = get(state, id);
  requireStage(l, 'found', 'record signal');
  if (!clean(signal))
    throw new Error('signal required: what changed at this company?');
  return patch(state, id, (x) => ({...x, signal: clean(signal),
    stage: 'signal', history: [...x.history, `signal: ${clean(signal)}`]}));
}

export function recordDecisionMaker(state: OutreachState, id: string,
                                    who: string,
                                    lawfulBasis: string): OutreachState {
  const l = get(state, id);
  requireStage(l, 'signal', 'record decision-maker');
  if (!clean(who)) throw new Error('decision-maker name/role required');
  if (!clean(lawfulBasis))
    throw new Error(
      'lawful basis required before drafting (consent, legitimate ' +
      'interest note, existing relationship — in your words)');
  return patch(state, id, (x) => ({...x, decisionMaker: clean(who),
    lawfulBasis: clean(lawfulBasis), stage: 'decision_maker',
    history: [...x.history, `decision-maker: ${clean(who)}`,
      `lawful basis: ${clean(lawfulBasis)}`]}));
}

// Personal draft: built only from facts the user recorded (signal,
// decision-maker, company) plus the user's own offer line. No
// invented claims about the recipient, opt-out line always present.
export function buildDraft(state: OutreachState, id: string,
                           senderName: string,
                           offer: string): OutreachState {
  const l = get(state, id);
  // Rebuild is allowed while the draft is unapproved (drafted or
  // pending approval — rebuilding returns it to drafted, so it must
  // be submitted and approved afresh). An approved draft can never
  // be silently rewritten past the approval gate.
  if (l.stage !== 'decision_maker' && l.stage !== 'drafted' &&
      l.stage !== 'pending_approval')
    throw new Error(
      'build draft needs stage decision_maker (or drafted / ' +
      `pending_approval to rebuild an unapproved draft), lead is ` +
      `${l.stage} — pipeline order is find -> signal -> ` +
      'decision-maker -> draft -> approval -> send');
  if (isOptedOut(state, l.contact))
    throw new Error(`${l.contact} opted out — no draft`);
  if (!clean(senderName)) throw new Error('sender identity required');
  if (!clean(offer)) throw new Error('your offer line is required');
  // Recorded facts are excerpted, never verbatim-unbounded: a long
  // signal/company/name recorded earlier cannot be edited here, so
  // it must not make every draft exceed the lint cap and trap the
  // lead. Only the editable offer/sender lines can refuse a build.
  const excerpt = (t: string, n: number) =>
    clean(t).length > n ? `${clean(t).slice(0, n - 1)}…` : clean(t);
  const first = excerpt(clean(l.decisionMaker).split(/[\s,]+/)[0], 40);
  const subject = (`${excerpt(l.company, 40)}: a note on ` +
    `${excerpt(l.signal, 40)}`).slice(0, 78);
  const body = [
    `Hi ${first},`,
    '',
    `I noticed ${excerpt(l.signal, 240)} at ` +
      `${excerpt(l.company, 80)}. ${clean(offer)}`,
    '',
    'Worth a short look? Happy to send details, or close the loop ' +
      'if it is not relevant.',
    '',
    `— ${clean(senderName)}`,
    '',
    'Not relevant? Reply "opt out" and I will not write again.',
  ].join('\n');
  // Validate BEFORE advancing: an invalid draft (e.g. body over
  // 1200 chars from a long signal/offer) is refused here with the
  // lead left exactly where it was, so the user can shorten the
  // offer and rebuild — never trapped holding a draft that can
  // neither submit nor be corrected.
  const lint = lintDraft({...l, draftSubject: subject, draftBody: body});
  if (!lint.ok)
    throw new Error(
      `draft not built: ${lint.problems.join('; ')} — shorten the ` +
      'offer/signal and build again (lead unchanged, nothing trapped)');
  const rebuilt = l.stage !== 'decision_maker';
  return patch(state, id, (x) => ({...x, draftSubject: subject,
    draftBody: body, stage: 'drafted', approvedBy: '',
    history: [...x.history, rebuilt
      ? 'personal draft rebuilt (unapproved draft replaced; ' +
        'approval needed afresh)'
      : 'personal draft built from recorded signal']}));
}

export interface DraftLint { ok: boolean; problems: string[] }

export function lintDraft(l: Lead): DraftLint {
  const problems: string[] = [];
  const subject = clean(l.draftSubject);
  const body = l.draftBody ?? '';
  if (!subject) problems.push('subject is empty');
  if (/^(re|fwd?)\s*:/i.test(subject))
    problems.push('subject must not fake a reply/forward (Re:/Fwd:)');
  if (subject.length > 78) problems.push('subject over 78 characters');
  if (!/opt out/i.test(body))
    problems.push('body must carry a clear opt-out line');
  if (!body.includes('—') && !/regards|sincerely/i.test(body))
    problems.push('body must identify the sender (sign-off)');
  if (l.signal && !body.toLowerCase().includes(
        clean(l.signal).toLowerCase().slice(0, 24)))
    problems.push('draft does not reference the recorded signal ' +
      '(personal, not a blast)');
  if (/\{\{|}}|\[name\]|lorem/i.test(body + subject))
    problems.push('unfilled template placeholder left in draft');
  if (body.length > 1200)
    problems.push('body over 1200 characters — cold notes stay short');
  return {ok: problems.length === 0, problems};
}

export function submitForApproval(state: OutreachState,
                                  id: string): OutreachState {
  const l = get(state, id);
  requireStage(l, 'drafted', 'submit for approval');
  const lint = lintDraft(l);
  if (!lint.ok)
    throw new Error(`draft lint failed: ${lint.problems.join('; ')}`);
  return patch(state, id, (x) => ({...x, stage: 'pending_approval',
    history: [...x.history, 'submitted for human approval']}));
}

// The approval gate: only an explicit human approval, recorded with
// who approved, can move a lead toward sending. There is no
// auto-approve path in this desk.
export function approve(state: OutreachState, id: string,
                        approver: string): OutreachState {
  const l = get(state, id);
  requireStage(l, 'pending_approval', 'approve');
  if (!clean(approver))
    throw new Error('approver required — a human approves, by name');
  if (isOptedOut(state, l.contact))
    throw new Error(`${l.contact} opted out — approval refused`);
  const lint = lintDraft(l);
  if (!lint.ok)
    throw new Error(`draft lint failed: ${lint.problems.join('; ')}`);
  return patch(state, id, (x) => ({...x, stage: 'approved',
    approvedBy: clean(approver),
    history: [...x.history, `approved by ${clean(approver)}`]}));
}

export function reject(state: OutreachState, id: string,
                       reason: string): OutreachState {
  const l = get(state, id);
  if (l.stage === 'sent' || l.stage === 'opted_out')
    throw new Error(`cannot reject a ${l.stage} lead`);
  return patch(state, id, (x) => ({...x, stage: 'rejected',
    history: [...x.history,
      `rejected${clean(reason) ? `: ${clean(reason)}` : ''}`]}));
}

// Records that the USER sent it themselves, outside AnF. Refused
// unless approved, lint-clean and not opted out — an opt-out that
// arrives after approval still blocks the send mark.
export function markSentByUser(state: OutreachState,
                               id: string): OutreachState {
  const l = get(state, id);
  requireStage(l, 'approved', 'mark sent');
  if (!l.approvedBy)
    throw new Error('no recorded human approval — nothing sends');
  if (isOptedOut(state, l.contact))
    throw new Error(`${l.contact} opted out after approval — not sent`);
  const lint = lintDraft(l);
  if (!lint.ok)
    throw new Error(`draft lint failed: ${lint.problems.join('; ')}`);
  return patch(state, id, (x) => ({...x, stage: 'sent',
    history: [...x.history,
      'marked sent by user outside AnF (desk sent nothing)']}));
}

export interface CostLedger {
  byCurrency: Record<string, number>;
  paidSearches: number;
  note: string;
}

export function costLedger(state: OutreachState): CostLedger {
  const byCurrency: Record<string, number> = {};
  let paidSearches = 0;
  for (const l of state.leads) {
    if (l.quote.estCost > 0) {
      paidSearches++;
      byCurrency[l.quote.currency] =
        (byCurrency[l.quote.currency] ?? 0) + l.quote.estCost;
    }
  }
  return {byCurrency, paidSearches,
    note: 'Estimates the user confirmed before each paid search; ' +
      'actual provider billing is outside AnF.'};
}

// "Free" software still costs money to run. User-entered monthly
// figures only — this desk invents no prices.
export const RUNNING_COST_LINES = [
  'model plan (e.g. a paid Claude plan, if the tool needs one)',
  'mailbox / sending domain',
  'domain registration',
  'lead-data / search provider',
  'hosting (if self-hosting the AGPL software)',
] as const;

export function runningCosts(amounts: number[]): {
  lines: {label: string; amount: number}[]; monthly: number;
  yearly: number; note: string;
} {
  if (amounts.length !== RUNNING_COST_LINES.length)
    throw new Error(`expected ${RUNNING_COST_LINES.length} amounts`);
  for (const a of amounts)
    if (!Number.isFinite(a) || a < 0)
      throw new Error('amounts must be numbers >= 0');
  const monthly = amounts.reduce((s, a) => s + a, 0);
  return {
    lines: RUNNING_COST_LINES.map((label, i) =>
      ({label, amount: amounts[i]})),
    monthly, yearly: monthly * 12,
    note: 'AGPL/open-source software can be free to download and ' +
      'still need a paid model plan, mailbox and domain to run. ' +
      'Figures are yours; verify current prices before committing.',
  };
}

// Checklist, not legal advice. Checked Dec 31, 2026 as plain-language
// summaries; the user verifies current law for their jurisdiction.
export const COLD_EMAIL_CHECKLIST = [
  {rule: 'Identify yourself and your organisation honestly; no ' +
     'deceptive subject lines or fake Re:/Fwd:.',
   source: 'CAN-SPAM (US) / PECR (UK) general duties'},
  {rule: 'Give a clear opt-out in every message and honour it ' +
     'promptly — this desk blocks opted-out contacts at draft, ' +
     'approval and send-mark.',
   source: 'CAN-SPAM (US), CASL (Canada), PECR (UK)'},
  {rule: 'Have a lawful basis recorded before writing (consent, ' +
     'or a documented legitimate-interest assessment for B2B).',
   source: 'GDPR / UK GDPR + PECR'},
  {rule: 'Canada is stricter: express or implied consent is ' +
     'generally required before commercial email (CASL).',
   source: 'CASL (Canada)'},
  {rule: 'Include a real postal/contact address where the law ' +
     'requires one, and keep records of basis + opt-outs.',
   source: 'CAN-SPAM (US) / CASL (Canada)'},
  {rule: 'One personal note to a decision-maker beats a blast: ' +
     'reference the real signal, keep it short, no purchased-list ' +
     'spraying.',
   source: 'Desk practice (not law)'},
] as const;

// Persistence, honestly: a failed save (storage full/blocked) must
// never silently discard state — above all an opt-out. The caller
// keeps the in-memory state (opt-outs honoured this session) and
// shows SESSION_ONLY_WARNING with a retry until a save succeeds.
export const OUTREACH_STORAGE_KEY = 'anf-outreach-desk-v1';
export const SESSION_ONLY_WARNING =
  'WARNING: not saved on this device (storage full or blocked). ' +
  'Changes — including opt-outs — are honoured this session only ' +
  'and will be lost when the app closes. Free space or unblock ' +
  'storage, then press "Retry save".';

export const LOAD_WARNING =
  'WARNING: saved Outreach Desk state could not be read ' +
  '(storage blocked or corrupt), so nothing was overwritten. ' +
  'Work this session is kept in memory; press "Retry save" only ' +
  'if you accept replacing the unreadable saved state.';

export function loadOutreachState(
  storage: {getItem(key: string): string | null},
): {state: OutreachState; loadFailed: boolean} {
  try {
    const raw = storage.getItem(OUTREACH_STORAGE_KEY);
    if (raw === null) return {state: emptyState(), loadFailed: false};
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.leads) &&
        Array.isArray(parsed.optOuts))
      return {state: parsed as OutreachState, loadFailed: false};
    return {state: emptyState(), loadFailed: true};
  } catch {
    return {state: emptyState(), loadFailed: true};
  }
}

export function saveOutreachState(
  storage: {setItem(key: string, value: string): void},
  state: OutreachState,
): {saved: boolean; warning: string} {
  try {
    storage.setItem(OUTREACH_STORAGE_KEY, JSON.stringify(state));
    return {saved: true, warning: ''};
  } catch {
    return {saved: false, warning: SESSION_ONLY_WARNING};
  }
}

export function outreachReceipt(state: OutreachState): string {
  const ledger = costLedger(state);
  const lines = [
    'Outreach Desk receipt — local pipeline, desk sent nothing',
    `Checked: ${OUTREACH_CHECKED}. ${OUTREACH_DISCLAIMER}`,
    `Leads: ${state.leads.length}; opt-outs honoured: ` +
      `${state.optOuts.length}`,
    `Paid searches confirmed before running: ${ledger.paidSearches}` +
      (Object.keys(ledger.byCurrency).length
        ? ` (${Object.entries(ledger.byCurrency)
            .map(([c, v]) => `${c} ${v}`).join(', ')} estimated)`
        : ''),
  ];
  for (const l of state.leads) {
    lines.push('', `${l.company} — ${l.stage}`,
      `  contact: ${l.contact}; decision-maker: ` +
        `${l.decisionMaker || '(not recorded)'}`,
      `  signal: ${l.signal || '(not recorded)'}`,
      `  approved by: ${l.approvedBy || '(nobody — not sendable)'}`,
      ...l.history.map((h) => `  - ${h}`));
  }
  if (state.optOuts.length)
    lines.push('', `Opt-out list: ${state.optOuts.join(', ')}`);
  return lines.join('\n');
}
