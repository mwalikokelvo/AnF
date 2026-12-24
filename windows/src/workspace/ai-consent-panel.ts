/**
 * AI consent / budget / health panel (dashboard). Off by default;
 * turning it on records a named scope first, demo jobs reserve
 * against a monthly cap and pause at the cap or on a >3x overrun,
 * and the health list shows supplied synthetic signals with unknown
 * kept unknown. This panel calls no provider and sends nothing.
 */
import { h } from '../views/dom';
import {
  AI_CONSENT_LIMITS, AI_SCOPE_LABELS, budgetReceipt, eligibleText,
  grantConsent, healthCheck, initialBudget, reserve, resume,
  revokeConsent, settle, type AiScope, type BudgetState, type Reservation,
} from './ai-consent-budget';

export function createAiConsentPanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  let state: BudgetState = initialBudget(100);
  const pending: Reservation[] = [];
  const status = h('p', { role: 'status', class: 'hint' });
  const out = h('pre', { class: 'review-output ai-consent-output', hidden: true });

  const scope = h('select', { 'aria-label': 'What AI help may see', class: 'review-input' },
    ...(['local-only', 'before-my-place', 'whole-document'] as AiScope[])
      .map((s) => h('option', { value: s, text: AI_SCOPE_LABELS[s] })));
  const ack = h('input', { type: 'checkbox', 'aria-label': 'I understand whole-document scope sends the full text off this device' });
  const cap = h('input', {
    type: 'number', min: 0, max: 100000, value: 100, class: 'review-input',
    'aria-label': 'Monthly cap in cents',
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
    state = { ...state, monthlyCapCents: Math.max(0, Math.floor(Number(cap.value) || 0)) };
    const r = grantConsent(state, scope.value as AiScope, new Date().toISOString().slice(0, 10), ack.checked);
    state = r.state;
    render(r.reason);
  } });
  const turnOff = h('button', { text: 'Turn off (revokes consent)', type: 'button', onclick: () => {
    state = revokeConsent(state);
    pending.length = 0;
    render('Off. Consent revoked; spend history kept, nothing can reserve.');
  } });
  const demoReserve = h('button', { text: 'Demo: reserve a 40c job', type: 'button', onclick: () => {
    const r = reserve(state, 40);
    state = r.state;
    if (r.ok) {
      pending.push(r.reservation);
      const sample = eligibleText(state.consent?.scope ?? 'local-only',
        'Synthetic passage before the place. Synthetic passage after the place.', 34);
      render(`Reserved 40c up front.${r.warning ? ' ' + r.warning : ''} Eligible text under this scope: ${sample.length} chars (after-place text excluded).`);
    } else {
      render(r.reason);
    }
  } });
  const demoSettle = h('button', { text: 'Demo: settle at 150c (overrun)', type: 'button', onclick: () => {
    const oldest = pending.shift();
    if (!oldest) { render('Reserve a demo job first.'); return; }
    const r = settle(state, oldest, 150);
    state = r.state;
    render(r.reason);
  } });
  const resumeBtn = h('button', { text: 'Resume after pause (my decision)', type: 'button', onclick: () => {
    const r = resume(state);
    state = r.state;
    render(r.reason);
  } });
  const saveBtn = h('button', { text: 'Save receipt to today’s log', type: 'button', onclick: () => {
    if (out.hidden || !out.textContent) { render('Turn it on or run a demo first — receipt shown above.'); return; }
    void save('\n\n' + out.textContent).then(() => notify('AI consent/budget receipt saved to today’s log.'))
      .catch((e) => { status.textContent = String(e); });
  } });

  return h('details', { class: 'dashboard-task-drawer review-panel ai-consent-panel' },
    h('summary', { text: 'AI consent, budget & health — off by default' }),
    h('p', { class: 'hint ai-consent-limits', text: AI_CONSENT_LIMITS }),
    h('h3', { text: 'Scope' }), scope,
    h('label', { class: 'hint' }, ack, ' Whole-document only: I understand the full text would leave this device.'),
    h('h3', { text: 'Monthly cap (cents)' }), cap,
    h('div', { class: 'row' }, turnOn, turnOff),
    h('div', { class: 'row' }, demoReserve, demoSettle, resumeBtn, saveBtn),
    status, out);
}
