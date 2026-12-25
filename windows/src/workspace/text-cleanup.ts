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
  let disposed = false;
  const visible = () => host.isConnected && host.getClientRects().length > 0;
  const active = () => !disposed && dialog.open && dialog.isConnected && visible();
  const copy = h('button', { type: 'button', class: 'primary', text: 'Copy preview', disabled: true });
  const refresh = () => {
    if (disposed) return;
    revision++;
    output.value = cleanPlainText(input.value, trim.checked, blanks.checked);
    copy.disabled = copying || output.value.length === 0;
    status.textContent = input.value === '' ? 'Paste text to begin.' :
      output.value === input.value ? 'No changes to your text.' :
      output.value === '' ? 'Preview is empty. Nothing to copy.' : 'Preview updated. Original unchanged.';
  };
  for (const event of [input, trim, blanks]) event.addEventListener(event === input ? 'input' : 'change', refresh);
  copy.addEventListener('click', async () => {
    if (copying || !checkActive() || !output.value) return;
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
    if (!checkActive()) return;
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
  // The writer can be hidden by showView without closing the native dialog.
  // Keep scratch data scoped to this opening, including a detached/reused host.
  const dispose = (focus: boolean) => {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    document.removeEventListener('anf-view-changed', viewChanged);
    input.value = '';
    output.value = '';
    trim.checked = false;
    blanks.checked = false;
    copy.disabled = true;
    status.textContent = '';
    if (dialog.open) dialog.close();
    dialog.remove();
    if (focus && visible()) restoreFocus();
  };
  const viewChanged = () => { if (!active()) dispose(false); };
  const ancestors = new Set<Node>();
  const removed = (records: MutationRecord[]) =>
    records.some(record => Array.from(record.removedNodes).some(node => ancestors.has(node)));
  const observer = new MutationObserver(records => {
    if (!active() || removed(records)) dispose(false);
  });
  // A programmatic old control could run before mutation delivery.
  const checkActive = () => {
    if (!active() || removed(observer.takeRecords())) {
      dispose(false);
      return false;
    }
    return true;
  };
  const close = () => dispose(true);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', close);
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
  document.addEventListener('anf-view-changed', viewChanged);
  // Only watch the dialog's ancestry for removal, not unrelated subtree edits.
  for (let node: Node | null = dialog; node; node = node.parentNode) {
    ancestors.add(node);
    if (node.parentNode) observer.observe(node.parentNode, { childList: true });
  }
}
