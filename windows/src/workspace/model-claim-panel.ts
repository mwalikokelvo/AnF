// Desktop Settings only. Inspect an explicitly supplied public snapshot;
// no connection, installation, model selection, credential or saved input.
import { h } from '../views/dom';
import { checkModelClaim, MAX_SNAPSHOT_CHARS, parseSuppliedModelSnapshot, renderClaimCheckCard } from '../../../shared/domain/model-claim-check';

const EXAMPLE = JSON.stringify({
  repoId: 'example/model', found: true, gated: false, isPrivate: false, license: null,
  files: [
    { name: 'Example-Q4-00001-of-00002.gguf', sizeGb: 4 },
    { name: 'Example-Q4-00002-of-00002.gguf', sizeGb: 4 },
  ],
}, null, 2);

export function modelClaimPanel() {
  const snapshot = h('textarea', { rows: 7, maxlength: MAX_SNAPSHOT_CHARS, spellcheck: 'false', autocomplete: 'off',
    'aria-label': 'Public model metadata JSON', placeholder: EXAMPLE });
  const budget = h('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal',
    'aria-label': 'Usable model RAM budget in GB', placeholder: 'Unknown' });
  const status = h('p', { role: 'status', class: 'hint' });
  const output = h('div', { 'aria-live': 'polite' });
  const clearResult = () => { output.replaceChildren(); status.textContent = ''; };
  const clear = () => { snapshot.value = ''; budget.value = ''; clearResult(); };
  snapshot.addEventListener('input', clearResult);
  budget.addEventListener('input', clearResult);
  const sample = h('button', { type: 'button', text: 'Use synthetic example' });
  sample.addEventListener('click', () => { clear(); snapshot.value = EXAMPLE; budget.value = '6'; });
  const inspect = h('button', { type: 'button', class: 'primary', text: 'Check supplied snapshot' });
  inspect.addEventListener('click', () => {
    clearResult();
    try {
      const input = { snapshot: parseSuppliedModelSnapshot(snapshot.value),
        ramBudgetGb: Number.isFinite(budget.valueAsNumber) ? budget.valueAsNumber : null,
        claim: 'Supplied public snapshot — not checked live' };
      // The shared renderer escapes metadata and renders only the parsed
      // fields; the raw pasted object is never displayed or retained here.
      output.innerHTML = renderClaimCheckCard(input, checkModelClaim(input));
      snapshot.value = '';
      status.textContent = 'Size estimate only, not a measured RAM check or runtime benchmark.';
    } catch {
      // Never echo raw input (it could include accidental private metadata).
      snapshot.value = '';
      status.textContent = 'Could not read that public snapshot. Use the example format; include no keys, tokens or private data.';
    }
  });
  const reset = h('button', { type: 'button', text: 'Clear' });
  reset.addEventListener('click', clear);
  const panel = h('details', {}, h('summary', { text: 'Check a model snapshot' }),
    h('p', { class: 'hint', text: 'Paste public metadata only (the fields shown in the example). No passwords, API keys, tokens or private data. This checker does not visit the model source, save the input, download files or change your active model.' }),
    h('label', {}, 'Public metadata JSON', snapshot),
    h('label', {}, 'Usable model RAM budget (GB, not total RAM)', budget),
    h('div', { class: 'row' }, sample, inspect, reset), status, output);
  panel.addEventListener('toggle', () => { if (!panel.open) clear(); });
  return { panel, clear };
}
