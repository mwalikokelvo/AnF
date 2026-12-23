/**
 * Writing integrity panel (dashboard): paste your own draft, get
 * sentence-level evidence to inspect — uncited claims and quotes,
 * vague wording, phrases repeated from your own notes, and
 * reference-format checks. Local only, no authorship verdict, no
 * rewrite-to-evade: the banner says "not proof" before any result.
 */
import { h } from '../views/dom';
import { checkDraft, integrityReceipt, INTEGRITY_LIMITS } from './writing-integrity';

export function createWritingIntegrityPanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  const status = h('p', { role: 'status', class: 'hint' });
  const out = h('pre', { class: 'review-output integrity-output', hidden: true });
  let lastReceipt = '';

  const draft = h('textarea', {
    'aria-label': 'Your draft to check', rows: 6, maxlength: 20000, class: 'review-input',
    placeholder: 'Paste your own draft. It stays on this device.',
  });
  const notes = h('textarea', {
    'aria-label': 'Your own notes, for repeated-phrase comparison', rows: 3, maxlength: 20000, class: 'review-input',
    placeholder: 'Optional: paste your own notes — phrases repeated word-for-word from them get flagged.',
  });
  const references = h('textarea', {
    'aria-label': 'References, one per line', rows: 3, maxlength: 5000, class: 'review-input',
    placeholder: 'Optional: one reference per line. DOI / arXiv / year shape is checked locally; existence is not.',
  });

  const checkBtn = h('button', { text: 'Check my draft (local, evidence only)', type: 'button', onclick: () => {
    if (!draft.value.trim()) { status.textContent = 'Paste a draft first.'; return; }
    const report = checkDraft(draft.value, notes.value, references.value);
    lastReceipt = integrityReceipt(report, new Date().toISOString().slice(0, 10));
    out.textContent = lastReceipt;
    out.hidden = false;
    status.textContent = report.flags.length
      ? `${report.flags.length} flag(s) to look at — evidence above, not a verdict.`
      : 'No pattern matched. That is not proof the draft is clean.';
  } });
  const saveBtn = h('button', { text: 'Save receipt to today’s log', type: 'button', onclick: () => {
    if (!lastReceipt) { status.textContent = 'Run the check first.'; return; }
    void save('\n\n' + lastReceipt).then(() => notify('Integrity receipt saved to today’s log.'))
      .catch((e) => { status.textContent = String(e); });
  } });

  return h('details', { class: 'dashboard-task-drawer review-panel integrity-panel' },
    h('summary', { text: 'Writing integrity — sentence evidence, never a verdict' }),
    h('p', { class: 'hint integrity-limits', text: INTEGRITY_LIMITS }),
    h('h3', { text: 'Your draft' }), draft,
    h('h3', { text: 'Your own notes (optional)' }), notes,
    h('h3', { text: 'References (optional, one per line)' }), references,
    h('div', { class: 'row' }, checkBtn, saveBtn), status, out);
}
