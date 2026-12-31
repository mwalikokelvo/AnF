import {h} from '../views/dom';
import {
  COLD_EMAIL_CHECKLIST, OUTREACH_DISCLAIMER,
  RUNNING_COST_LINES, addLead, addOptOut, approve, buildDraft,
  LOAD_WARNING, costLedger, lintDraft, loadOutreachState,
  markSentByUser, outreachReceipt, recordDecisionMaker,
  recordSignal, reject, runningCosts,
  saveOutreachState, submitForApproval,
  type OutreachState,
} from '../../../shared/domain/outreach-desk';

// Outreach Desk panel. Local pipeline only — labelled in the UI,
// first line: this desk sends nothing, searches nothing and pays
// for nothing. Find -> signal -> decision-maker -> personal draft
// -> human approve before send, with the search cost shown and
// confirmed before any paid search is recorded, and an opt-out
// list honoured at every stage. State persists on this device.

function load() {
  return loadOutreachState(localStorage);
}

export function createOutreachDeskPanel() {
  const loaded = load();
  let state = loaded.state;
  // Unreadable saved state is never wiped by the boot render: saves
  // stay blocked (warning shown) until the user taps Retry save.
  let loadBlocked = loaded.loadFailed;
  // A failed save is surfaced, never silent: state (incl. opt-outs)
  // stays honoured in-session, the warning shows until a retry —
  // automatic on the next action, or the Retry save button — lands.
  let saveWarning = '';
  const save = () => {
    saveWarning = loadBlocked
      ? LOAD_WARNING
      : saveOutreachState(localStorage, state).warning;
  };
  const text = (label: string, value = '') => {
    const input = h('input', {type: 'text', value,
      'aria-label': label});
    return {input, el: h('label', {}, `${label} `, input),
      v: () => input.value};
  };
  const num = (label: string, value: string) => {
    const input = h('input', {type: 'number', value, min: '0',
      'aria-label': label});
    return {input, el: h('label', {}, `${label} `, input),
      v: () => Number(input.value)};
  };
  const check = (label: string) => {
    const input = h('input', {type: 'checkbox', 'aria-label': label});
    return {input, el: h('label', {}, `${label} `, input),
      v: () => input.checked};
  };
  const pre = () => h('pre',
    {style: 'white-space:pre-wrap;overflow-wrap:anywhere',
     'aria-live': 'polite'});
  const section = (title: string, honesty: string, ...kids: Node[]) =>
    h('details', {}, h('summary', {text: title}),
      h('p', {class: 'hint', text: honesty}), ...kids);

  const out = pre();
  const render = (msg = '') => {
    save();
    const ledger = costLedger(state);
    const lines = [
      saveWarning,
      msg,
      `Leads: ${state.leads.length}; opt-outs: ` +
        `${state.optOuts.join(', ') || '(none)'}`,
      `Paid searches confirmed before running: ` +
        `${ledger.paidSearches}` +
        (Object.keys(ledger.byCurrency).length
          ? ` (${Object.entries(ledger.byCurrency)
              .map(([c, v]) => `${c} ${v}`).join(', ')} est.)` : ''),
    ];
    for (const l of state.leads) {
      lines.push('', `${l.id} · ${l.company} — ${l.stage}`,
        `  ${l.contact}` +
        (l.decisionMaker ? ` · ${l.decisionMaker}` : '') +
        (l.signal ? ` · signal: ${l.signal}` : ''),
        `  approved by: ${l.approvedBy || '(nobody — not sendable)'}`);
      if (l.draftBody)
        lines.push(`  subject: ${l.draftSubject}`,
          ...l.draftBody.split('\n').map((x) => `  ${x}`),
          `  draft lint: ${lintDraft(l).ok ? 'clean'
            : lintDraft(l).problems.join('; ')}`);
    }
    out.textContent = lines.filter(Boolean).join('\n');
  };
  const act = (fn: () => OutreachState, ok: string) => () => {
    try { state = fn(); render(ok); }
    catch (e) { render(`Refused: ${(e as Error).message}`); }
  };
  const btn = (label: string, fn: () => void) => {
    const b = h('button', {type: 'button', text: label});
    b.addEventListener('click', fn);
    return b;
  };

  // 1. Find — cost shown before any paid search is recorded.
  const leadId = text('Lead id', 'lead-1');
  const company = text('Company');
  const contact = text('Contact email (lawfully held)');
  const provider = text('Search provider', 'manual web search');
  const estCost = num('Estimated search cost (shown before search)', '0');
  const currency = text('Currency', 'USD');
  const confirmed = check('I saw the cost and confirm this search');
  const addBtn = btn('Add lead (find)', act(() => addLead(state, {
    id: leadId.v(), company: company.v(), signal: '',
    decisionMaker: '', contact: contact.v(), lawfulBasis: '',
    quote: {provider: provider.v(), estCost: estCost.v(),
      currency: currency.v(), confirmed: confirmed.v()},
  }), 'Lead added at stage: found'));

  // 2-5. Signal -> decision-maker -> draft -> approval -> send mark.
  const workId = text('Work on lead id', 'lead-1');
  const signal = text('Signal (what changed there)');
  const who = text('Decision-maker (name, role)');
  const basis = text('Lawful basis (your words)');
  const sender = text('Sender identity');
  const offer = text('Your offer line');
  const approver = text('Approver (human, by name)');
  const stepBtns = [
    btn('Record signal', act(
      () => recordSignal(state, workId.v(), signal.v()),
      'Signal recorded')),
    btn('Record decision-maker', act(
      () => recordDecisionMaker(state, workId.v(), who.v(), basis.v()),
      'Decision-maker recorded')),
    btn('Build personal draft', act(
      () => buildDraft(state, workId.v(), sender.v(), offer.v()),
      'Draft built from the recorded signal')),
    btn('Submit for approval', act(
      () => submitForApproval(state, workId.v()),
      'Pending human approval — nothing sent')),
    btn('Approve (human)', act(
      () => approve(state, workId.v(), approver.v()),
      'Approved by a named human')),
    btn('Mark sent by me (outside AnF)', act(
      () => markSentByUser(state, workId.v()),
      'Marked sent by you; the desk sent nothing')),
    btn('Reject lead', act(
      () => reject(state, workId.v(), 'rejected in desk'),
      'Lead rejected')),
  ];

  // Opt-out list, honoured immediately and at every later stage.
  const optOut = text('Opt-out email or domain');
  const optBtn = btn('Add opt-out (honoured now)', act(
    () => addOptOut(state, optOut.v()), 'Opt-out honoured'));

  // Running costs: free/AGPL software, paid plan/mailbox/domain.
  const costInputs = RUNNING_COST_LINES.map((label) =>
    num(`Monthly: ${label}`, '0'));
  const costOut = pre();
  const renderCosts = () => {
    try {
      const c = runningCosts(costInputs.map((i) => i.v()));
      costOut.textContent =
        `Monthly total ${c.monthly}; yearly ${c.yearly}. ${c.note}`;
    } catch (e) {
      costOut.textContent = `Cannot total: ${(e as Error).message}`;
    }
  };
  for (const i of costInputs)
    i.input.addEventListener('input', renderCosts);
  renderCosts();

  const download = h('button',
    {type: 'button', text: 'Download outreach receipt'});
  download.addEventListener('click', () => {
    const url = URL.createObjectURL(
      new Blob([outreachReceipt(state)], {type: 'text/plain'}));
    const a = h('a', {href: url, download: 'outreach-desk-receipt.txt'});
    a.click();
    URL.revokeObjectURL(url);
  });

  const retrySave = btn('Retry save', () => {
    loadBlocked = false; // explicit tap accepts replacing it
    save();
    render(saveWarning
      ? 'Retry failed — still session only, see warning above'
      : 'Saved on this device');
  });
  render();
  return h('section', {class: 'outreach-desk-panel'},
    h('h3', {text: 'Outreach Desk — human-approved pipeline'}),
    h('p', {class: 'hint', text: OUTREACH_DISCLAIMER}),
    h('p', {class: 'hint', text:
      'Functioning on-device: find -> signal -> decision-maker -> ' +
      'personal draft -> human approve before send. Search cost is ' +
      'shown and confirmed before any paid search is recorded; ' +
      'opt-outs are honoured at draft, approval and send-mark. ' +
      'Manual, labelled: searching, paying and sending are your ' +
      'taps outside AnF.'}),
    section('1 · Find (cost before search)',
      'A paid search is refused until you tick that you saw the ' +
      'estimated cost. Free/manual search: cost 0.',
      leadId.el, company.el, contact.el, provider.el, estCost.el,
      currency.el, confirmed.el, addBtn),
    section('2–5 · Signal, decision-maker, draft, approval',
      'Pipeline order is enforced. Nothing is sendable until a ' +
      'named human approves a lint-clean personal draft here.',
      workId.el, signal.el, who.el, basis.el, sender.el, offer.el,
      approver.el, ...stepBtns),
    section('Opt-out list',
      'Adding an email or domain stops matching live leads at ' +
      'once, including already-approved ones.',
      optOut.el, optBtn),
    section('What "free" software really costs to run',
      'AGPL/open-source tools can still need a paid model plan, ' +
      'mailbox and domain. Enter your figures; none are invented.',
      ...costInputs.map((i) => i.el), costOut),
    section('Cold-email law checklist (not legal advice)',
      'Plain-language checklist; verify current law where you ' +
      'and the recipient are.',
      ...COLD_EMAIL_CHECKLIST.map((c) => h('p', {class: 'hint'},
        `${c.rule} (${c.source})`))),
    out, retrySave, download);
}
