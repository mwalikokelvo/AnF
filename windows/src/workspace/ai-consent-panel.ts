/**
 * AI consent / budget / health panel (dashboard). Not connected: no AI
 * provider is wired into this panel, so there are no demo jobs and no
 * invented spend — the budget stays at a real zero until a provider
 * exists. Turning it on records a named consent scope and a cap you
 * set, in this session only; the health list stays unknown because no
 * probe is run here. Saving writes that honest receipt to today's log.
 */
import { h } from '../views/dom';
import {
  AI_CONSENT_LIMITS, AI_SCOPE_LABELS, budgetReceipt,
  grantConsent, healthCheck, initialBudget, resume,
  revokeConsent, type AiScope, type BudgetState,
} from './ai-consent-budget';

export function createAiConsentPanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  let state: BudgetState = initialBudget(0);
  let savingReceipt = false;
  const status = h('p', { role: 'status', class: 'hint' });
  const out = h('pre', { class: 'review-output ai-consent-output', hidden: true });

  const scope = h('select', { 'aria-label': 'What AI help may see', class: 'review-input' },
    ...(['local-only', 'before-my-place', 'whole-document'] as AiScope[])
      .map((s) => h('option', { value: s, text: AI_SCOPE_LABELS[s] })));
  const ack = h('input', { type: 'checkbox', 'aria-label': 'I understand whole-document scope sends the full text off this device' });
  const cap = h('input', {
    type: 'number', min: 0, max: 100000, class: 'review-input',
    placeholder: 'cents — you set it',
    'aria-label': 'Session-only cap in cents (a simulated limit; nothing is spent here)',
  });

  const render = (note: string) => {
    // No probe is run by this panel, so every signal stays unknown —
    // a pass here would be invented. Real signals plug in later.
    const health = healthCheck({});
    out.textContent = budgetReceipt(state, health, new Date().toISOString().slice(0, 10));
    out.hidden = false;
    status.textContent = note;
  };

  const turnOn = h('button', { text: 'Turn on with this scope (records consent)', type: 'button', onclick: () => {
    if (cap.value.trim() === '') { render('Type a session-only cap in cents first — none is prefilled for you. Nothing is spent here either way.'); return; }
    const capCents = Number(cap.value);
    if (!Number.isInteger(capCents) || capCents < 0 || capCents > 100_000) {
      render('Session-only cap must be a whole number of cents from 0 to 100000 — it was not recorded.'); return;
    }
    // Cap applies only if consent is actually granted: a refused
    // whole-document ack must not silently change the recorded cap.
    const r = grantConsent({ ...state, monthlyCapCents: capCents }, scope.value as AiScope, new Date().toISOString().slice(0, 10), ack.checked);
    if (r.ok) state = r.state;
    render(`${r.reason} Not connected: no provider is wired in, so nothing can be sent or spent from here yet. Consent and cap reset on reload; saving a receipt does not persist them.`);
  } });
  const turnOff = h('button', { text: 'Turn off (revokes consent)', type: 'button', onclick: () => {
    state = revokeConsent(state);
    render('Off. Consent revoked; nothing can reserve. Spent stays at its real total: 0c in this panel.');
  } });
  const resumeBtn = h('button', { text: 'Resume after pause (my decision)', type: 'button', onclick: () => {
    const r = resume(state);
    state = r.state;
    render(r.reason);
  } });
  const saveBtn = h('button', { text: 'Save receipt to today’s log', type: 'button', onclick: () => {
    if (savingReceipt) { status.textContent = 'Receipt is already saving — wait for it to settle.'; return; }
    if (out.hidden || !out.textContent) { render('Turn it on first — receipt shown above. Nothing has been spent.'); return; }
    savingReceipt = true;
    const receipt = out.textContent;
    void save('\n\n' + receipt).then(() => notify('AI consent/budget receipt saved to today’s log. Consent itself is session-only and does not persist from that receipt.'))
      .catch((e) => { status.textContent = String(e); })
      .finally(() => { savingReceipt = false; });
  } });

  status.textContent = 'Not connected — no AI provider, no demo jobs, no spend. Health is unknown until a real probe exists.';
  return h('details', { class: 'dashboard-task-drawer review-panel ai-consent-panel' },
    h('summary', { text: 'AI consent, budget & health — off by default, not connected' }),
    h('p', { class: 'hint ai-consent-limits', text: AI_CONSENT_LIMITS }),
    h('p', { class: 'hint', text: 'Example data — not connected: there is none here. The session-only cap below is a simulated limit you set, not a billing-period ledger or money spent; spent and reserved stay at a real 0c until a provider is connected and a job you approve reserves against it.' }),
    h('h3', { text: 'Scope' }), scope,
    h('label', { class: 'hint' }, ack, ' Whole-document only: I understand the full text would leave this device.'),
    h('h3', { text: 'Session-only cap (cents) — simulated limit' }), cap,
    h('div', { class: 'row' }, turnOn, turnOff),
    h('div', { class: 'row' }, resumeBtn, saveBtn),
    status, out);
}
