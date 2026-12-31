import { h } from '../views/dom';

/** Plain-text whitespace edits; retaining original line endings and all other characters. */
export function cleanPlainText(source: string, trimEnds: boolean, reduceBlankLines: boolean): string {
  if (!trimEnds && !reduceBlankLines) return source;
  const parts = source.split(/(\r\n|\r|\n)/);
  let consecutiveEndings = 0;
  const result: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (i % 2) {
      consecutiveEndings++;
      if (!reduceBlankLines || consecutiveEndings <= 2) result.push(part);
    } else {
      let end = part.length;
      if (trimEnds) while (end && (part[end - 1] === ' ' || part[end - 1] === '\t')) end--;
      if (end) consecutiveEndings = 0;
      result.push(part.slice(0, end));
    }
  }
  return result.join('');
}

export function openTextCleanup(host: HTMLElement, restoreFocus: () => void): void {
  const dialog = h('dialog', { class: 'music-dialog writing-text-cleanup', 'aria-label': 'Plain-text cleanup' });
  const input = h('textarea', { rows: 5, 'aria-label': 'Original plain text', placeholder: 'Paste your own plain text here', autofocus: true, spellcheck: 'false' });
  const output = h('textarea', { rows: 5, 'aria-label': 'Cleaned text preview', readonly: true, spellcheck: 'false' });
  const trim = h('input', { type: 'checkbox' });
  const blanks = h('input', { type: 'checkbox' });
  const status = h('p', { class: 'hint', role: 'status' });
  let revision = 0;
  let copying = false;
  const copy = h('button', { type: 'button', class: 'primary', text: 'Copy preview', disabled: true });
  const refresh = () => {
    revision++;
    output.value = cleanPlainText(input.value, trim.checked, blanks.checked);
    copy.disabled = copying || output.value.length === 0;
    status.textContent = input.value === '' ? 'Paste text to begin.' :
      output.value === input.value ? 'No changes to your text.' :
      output.value === '' ? 'Preview is empty. Nothing to copy.' : 'Preview updated. Original unchanged.';
  };
  for (const event of [input, trim, blanks]) event.addEventListener(event === input ? 'input' : 'change', refresh);
  copy.addEventListener('click', async () => {
    if (copying || !dialog.open || !output.value) return;
    const current = revision;
    const text = output.value;
    copying = true;
    copy.disabled = true;
    let copied = false;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch { /* manual selection remains available */ }
    copying = false;
    if (!dialog.open) return;
    copy.disabled = output.value.length === 0;
    if (current !== revision) {
      status.textContent = copied ? 'Earlier preview copied. Current preview has not been copied.' :
        'Earlier copy failed. Current preview has not been copied.';
      return;
    }
    if (copied) status.textContent = 'Preview copied to clipboard.';
    else {
      status.textContent = 'Could not copy. Select and copy the preview manually.';
      output.focus();
      output.select();
    }
  });
  const close = () => dialog.close();
  dialog.addEventListener('close', () => {
    input.value = '';
    output.value = '';
    dialog.remove();
    restoreFocus();
  });
  dialog.append(
    h('h3', { text: 'Plain-text cleanup' }),
    h('p', { class: 'hint', text: 'Local scratch space. Nothing is saved or sent. Not for Markdown: trailing spaces and blank lines may be meaningful.' }),
    h('label', { class: 'cleanup-text-field' }, 'Original', input),
    h('label', { class: 'cleanup-option' }, trim, 'Remove trailing spaces and tabs'),
    h('label', { class: 'cleanup-option' }, blanks, 'Reduce consecutive empty lines to one'),
    h('label', { class: 'cleanup-text-field' }, 'Preview (line endings follow the text box)', output),
    status, copy, h('button', { type: 'button', text: 'Close', onclick: close })
  );
  refresh();
  host.append(dialog);
  dialog.showModal();
}
