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
  let checkedInputs: string[] | null = null;
  let version = 0;
  let saving = false;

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

  const currentInputs = () => [draft.value, notes.value, references.value];
  const isCurrent = () => !!lastReceipt && !!checkedInputs &&
    currentInputs().every((value, i) => value === checkedInputs![i]);
  const syncSave = () => { saveBtn.disabled = saving || !isCurrent(); };
  const clearReceipt = () => {
    version++;
    lastReceipt = '';
    checkedInputs = null;
    out.textContent = '';
    out.hidden = true;
    syncSave();
  };
  const edited = () => {
    const hadReceipt = !!lastReceipt;
    clearReceipt();
    status.textContent = saving
      ? 'Receipt cleared. An earlier explicit save is still in progress.'
      : hadReceipt ? 'Draft or sources changed. Check again before saving.' : '';
  };

  const checkBtn = h('button', { text: 'Check my draft (local, evidence only)', type: 'button', onclick: () => {
    clearReceipt();
    const values = currentInputs();
    if (!values[0].trim()) { status.textContent = 'Paste a draft first.'; return; }
    try {
      const report = checkDraft(values[0], values[1], values[2]);
      lastReceipt = integrityReceipt(report, new Date().toISOString().slice(0, 10));
      checkedInputs = values;
      out.textContent = lastReceipt;
      out.hidden = false;
      status.textContent = report.flags.length
        ? `${report.flags.length} flag(s) to look at — evidence below, not a verdict.`
        : 'No pattern matched. That is not proof the draft is clean.';
      syncSave();
    } catch {
      clearReceipt();
      status.textContent = 'Could not check this draft. Nothing is available to save.';
    }
  } });
  const saveBtn = h('button', { text: 'Save receipt to today’s log', type: 'button', disabled: true, onclick: () => {
    if (saving) return;
    // Compare the actual values as well as input events (e.g. a programmatic
    // clear or replacement must not leave a stale receipt saveable).
    if (!isCurrent()) {
      clearReceipt();
      status.textContent = 'Check the current draft before saving.';
      return;
    }
    const md = lastReceipt;
    const saveVersion = version;
    saving = true;
    syncSave();
    status.textContent = 'Saving this receipt, including its excerpts, to today’s log.';
    void Promise.resolve().then(() => {
      // An edit before the adapter starts must invalidate the queued write.
      if (version !== saveVersion || !isCurrent()) return;
      return save('\n\n' + md).then(() => {
        if (version === saveVersion && isCurrent()) notify('Integrity receipt saved to today’s log.');
      });
    }).catch(() => {
      if (version === saveVersion && isCurrent()) status.textContent = 'Could not save the receipt.';
    }).finally(() => {
      saving = false;
      if (version !== saveVersion && status.textContent === 'Receipt cleared. An earlier explicit save is still in progress.')
        status.textContent = 'Receipt cleared. Check again before saving. Previously requested saves may have completed.';
      syncSave();
    });
  } });
  for (const field of [draft, notes, references]) field.addEventListener('input', edited);

  return h('details', { class: 'dashboard-task-drawer review-panel integrity-panel' },
    h('summary', { text: 'Writing integrity — sentence evidence, never a verdict' }),
    h('p', { class: 'hint integrity-limits', text: INTEGRITY_LIMITS }),
    h('h3', { text: 'Your draft' }), draft,
    h('h3', { text: 'Your own notes (optional)' }), notes,
    h('h3', { text: 'References (optional, one per line)' }), references,
    h('p', { class: 'hint', text: 'Check stays on this device. Save copies the receipt with verbatim flagged draft, note and reference excerpts to today’s log. Clearing the inputs does not erase already saved copies.' }),
    h('div', { class: 'row' }, checkBtn, saveBtn), status, out);
}
