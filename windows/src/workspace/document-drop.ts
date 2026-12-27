// Drag-and-drop document intake for the workspace library.
// Files are parsed locally (see shared/domain/document-intake); nothing is
// uploaded. A missed drop can never navigate the window away.
import { h } from '../views/dom';
import {
  IntakeQueue, DOCUMENT_ACCEPT, type IntakeItem, type ParsedDocument,
} from '../../../shared/domain/document-intake';
import './document-drop.css';

export interface DocumentAction { label: string; run: (doc: ParsedDocument) => void }
export interface DocumentIntakeHost {
  /** Parse one file locally; may route PDF/DOCX to the native reader. */
  parseFile: (file: File, progress: (label: string) => void) => Promise<ParsedDocument>;
  /** Accept a parsed document into the library. Throw to show a retryable error. */
  acceptDocument: (doc: ParsedDocument, file: File) => Promise<void>;
  knownHashes: () => Set<string>;
  actionsFor: (doc: ParsedDocument) => DocumentAction[];
  notify: (message: string) => void;
}

export function mountDocumentIntake(host: DocumentIntakeHost) {
  const filesById = new Map<number, File>();
  const list = h('div', { class: 'doc-intake-list', 'aria-live': 'polite' });
  const picker = h('input', {
    type: 'file', multiple: 'true', accept: DOCUMENT_ACCEPT + ',.docx,.md,.png,.jpg,.jpeg,.zim',
    'aria-label': 'Choose PDF, MOBI, TXT, EPUB, RTF or FB2 documents',
  }) as HTMLInputElement;
  picker.style.display = 'none';

  const queue = new IntakeQueue(async (item, isCancelled) => {
    const file = filesById.get(item.id);
    if (!file) throw new Error('That file is no longer available. Choose it again.');
    const doc = await host.parseFile(file, (label) => { item.progress = label; render(); });
    // Dedupe is decided by the queue after parsing; only accept fresh docs
    // here when they are not already known, so duplicates never double-add.
    if (isCancelled()) return doc;
    if (!host.knownHashes().has(doc.contentHash)
      && !queue.items.some((i) => i !== item && i.state === 'done' && i.hash === doc.contentHash)) {
      await host.acceptDocument(doc, file);
    }
    return doc;
  }, render, host.knownHashes);

  function render() {
    list.replaceChildren(...queue.items.map((item) => card(item)));
  }
  function card(item: IntakeItem) {
    const buttons: HTMLElement[] = [];
    if (item.state === 'queued' || item.state === 'reading') {
      buttons.push(h('button', { type: 'button', text: 'Cancel', onclick: () => queue.cancel(item.id) }));
    }
    if (item.state === 'error' || item.state === 'cancelled') {
      buttons.push(h('button', { type: 'button', text: 'Retry', onclick: () => queue.retry(item.id) }));
    }
    if (item.state === 'done' && item.doc) {
      for (const action of host.actionsFor(item.doc)) {
        buttons.push(h('button', {
          type: 'button', text: action.label,
          onclick: () => { try { action.run(item.doc!); } catch (err) { host.notify(String(err).replace(/^Error:\s*/, '')); } },
        }));
      }
    }
    return h('article', { class: 'doc-intake-card', 'data-state': item.state },
      h('strong', { text: item.doc?.title ?? item.name }),
      h('p', { class: 'hint', text: item.progress }),
      buttons.length ? h('div', { class: 'row' }, ...buttons) : null);
  }

  function addFiles(files: FileList | File[]) {
    const chosen = Array.from(files);
    if (!chosen.length) return;
    queue.add(chosen.map((f) => f.name),
      (items) => items.forEach((item, i) => filesById.set(item.id, chosen[i])));
    host.notify('Reading ' + chosen.length + (chosen.length === 1 ? ' document' : ' documents') + ' locally…');
  }
  picker.addEventListener('change', () => {
    if (picker.files) addFiles(picker.files);
    picker.value = '';
  });

  const zone = h('div', {
    class: 'doc-drop-zone', role: 'button', tabindex: '0',
    'aria-label': 'Drop documents here, or press Enter to choose PDF, MOBI, TXT, EPUB, RTF or FB2 files',
  },
    h('strong', { text: 'Drop documents here' }),
    h('p', { class: 'hint', text: 'PDF · MOBI · TXT · EPUB · RTF · FB2 — read on this device, nothing uploaded. Or press Enter to choose files.' }),
    picker);
  zone.addEventListener('click', () => picker.click());
  zone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); picker.click(); }
  });
  for (const type of ['dragenter', 'dragover']) {
    zone.addEventListener(type, (e) => { e.preventDefault(); zone.classList.add('dragging'); });
  }
  zone.addEventListener('dragleave', () => zone.classList.remove('dragging'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault(); e.stopPropagation();
    zone.classList.remove('dragging');
    if (e.dataTransfer?.files.length) addFiles(e.dataTransfer.files);
  });

  const root = h('section', { class: 'doc-intake', 'aria-label': 'Add documents' }, zone, list);
  return { root, addFiles, queue };
}

/**
 * Whole-window guard: dragging files anywhere shows the drop state and a
 * missed drop is swallowed instead of navigating to the file. Returns an
 * uninstaller. `onFiles` receives drops outside the intake zone itself.
 */
export function installWindowDropGuard(onFiles: (files: File[]) => void): () => void {
  let depth = 0;
  const overlay = h('div', { class: 'doc-drop-overlay', 'aria-hidden': 'true' },
    h('strong', { text: 'Drop to add to your library' }),
    h('p', { text: 'PDF · MOBI · TXT · EPUB · RTF · FB2 — read locally' }));
  overlay.hidden = true;
  document.body.append(overlay);
  const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
  const enter = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (depth++ === 0) overlay.hidden = false;
  };
  const over = (e: DragEvent) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer!.dropEffect = 'copy'; } };
  const leave = (e: DragEvent) => {
    if (!hasFiles(e) || depth === 0) return;
    if (--depth === 0) overlay.hidden = true;
  };
  const drop = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0; overlay.hidden = true;
    const files = Array.from(e.dataTransfer!.files);
    if (files.length) onFiles(files);
  };
  window.addEventListener('dragenter', enter);
  window.addEventListener('dragover', over);
  window.addEventListener('dragleave', leave);
  window.addEventListener('drop', drop);
  return () => {
    window.removeEventListener('dragenter', enter);
    window.removeEventListener('dragover', over);
    window.removeEventListener('dragleave', leave);
    window.removeEventListener('drop', drop);
    overlay.remove();
  };
}
