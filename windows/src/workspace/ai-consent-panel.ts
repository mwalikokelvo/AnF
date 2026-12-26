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
  const status = h('p', { role: 'status', class: 'hint' });
  const out = h('pre', { class: 'review-output ai-consent-output', hidden: true });

  const scope = h('select', { 'aria-label': 'What AI help may see', class: 'review-input' },
    ...(['local-only', 'before-my-place', 'whole-document'] as AiScope[])
      .map((s) => h('option', { value: s, text: AI_SCOPE_LABELS[s] })));
  const ack = h('input', { type: 'checkbox', 'aria-label': 'I understand whole-document scope sends the full text off this device' });
  const cap = h('input', {
    type: 'number', min: 0, max: 100000, class: 'review-input',
    placeholder: 'cents — you set it',
    'aria-label': 'Monthly cap in cents (a cap you set; nothing is spent here)',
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
    if (cap.value.trim() === '') { render('Type a monthly cap in cents first — none is prefilled for you. Nothing is spent here either way.'); return; }
    state = { ...state, monthlyCapCents: Math.max(0, Math.floor(Number(cap.value) || 0)) };
    const r = grantConsent(state, scope.value as AiScope, new Date().toISOString().slice(0, 10), ack.checked);
    state = r.state;
    render(`${r.reason} Not connected: no provider is wired in, so nothing can be sent or spent from here yet. Consent is held in this session unless you save the receipt.`);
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
    if (out.hidden || !out.textContent) { render('Turn it on first — receipt shown above. Nothing has been spent.'); return; }
    void save('\n\n' + out.textContent).then(() => notify('AI consent/budget receipt saved to today’s log.'))
      .catch((e) => { status.textContent = String(e); });
  } });

  status.textContent = 'Not connected — no AI provider, no demo jobs, no spend. Health is unknown until a real probe exists.';
  return h('details', { class: 'dashboard-task-drawer review-panel ai-consent-panel' },
    h('summary', { text: 'AI consent, budget & health — off by default, not connected' }),
    h('p', { class: 'hint ai-consent-limits', text: AI_CONSENT_LIMITS }),
    h('p', { class: 'hint', text: 'Example data — not connected: there is none here. The cap below is a limit you set, not money spent; spent and reserved stay at a real 0c until a provider is connected and a job you approve reserves against it.' }),
    h('h3', { text: 'Scope' }), scope,
    h('label', { class: 'hint' }, ack, ' Whole-document only: I understand the full text would leave this device.'),
    h('h3', { text: 'Monthly cap (cents) — a limit you set' }), cap,
    h('div', { class: 'row' }, turnOn, turnOff),
    h('div', { class: 'row' }, resumeBtn, saveBtn),
    status, out);
}
