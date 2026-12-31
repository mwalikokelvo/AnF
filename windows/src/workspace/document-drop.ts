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
  /** Parse one file locally; may route PDF/DOCX/images to the native reader. */
  parseFile: (file: File, progress: (label: string) => void) => Promise<ParsedDocument>;
  /** Accept a parsed document into the library. Throw to show a retryable
   *  error (the parsed document is kept for Retry). May return an undo,
   *  run if the user cancels while accepting. `fenceOk` is false when the
   *  project changed since the drop; accepting must then refuse. */
  acceptDocument: (doc: ParsedDocument, file: File, fenceOk: () => boolean) =>
    Promise<void | (() => Promise<void>)>;
  /** Capture a fence at drop time (e.g. current project generation). */
  captureFence?: () => () => boolean;
  knownHashes: () => Set<string>;
  actionsFor: (doc: ParsedDocument, file?: File) => DocumentAction[];
  notify: (message: string) => void;
}

export function mountDocumentIntake(host: DocumentIntakeHost) {
  const filesById = new Map<number, File>();
  const fencesById = new Map<number, () => boolean>();
  const list = h('div', { class: 'doc-intake-list', 'aria-live': 'polite' });
  const picker = h('input', {
    type: 'file', multiple: 'true', accept: DOCUMENT_ACCEPT + ',.zim',
    'aria-label': 'Choose books, documents, archives, audio or images',
  }) as HTMLInputElement;
  picker.style.display = 'none';

  const queue = new IntakeQueue(async (item) => {
    const file = filesById.get(item.id);
    if (!file) throw new Error('That file is no longer available. Choose it again.');
    return host.parseFile(file, (label) => { item.progress = label; render(); });
  }, render, host.knownHashes, async (doc, item) => {
    const file = filesById.get(item.id);
    if (!file) throw new Error('That file is no longer available. Choose it again.');
    return host.acceptDocument(doc, file, fencesById.get(item.id) ?? (() => true));
  });

  function render() {
    list.replaceChildren(...queue.items.map((item) => card(item)));
  }
  function card(item: IntakeItem) {
    const buttons: HTMLElement[] = [];
    if (item.state === 'queued' || item.state === 'reading') {
      buttons.push(h('button', { type: 'button', text: 'Cancel', onclick: () => queue.cancel(item.id) }));
    }
    if (item.state === 'error' || item.state === 'cancelled') {
      buttons.push(h('button', {
        type: 'button', text: 'Retry',
        onclick: () => {
          // Retry belongs to the project on screen now, not the old fence.
          if (host.captureFence) fencesById.set(item.id, host.captureFence());
          queue.retry(item.id);
        },
      }));
    }
    if (item.state === 'done' && item.doc) {
      for (const action of host.actionsFor(item.doc, filesById.get(item.id))) {
        buttons.push(h('button', {
          type: 'button', text: action.label,
          onclick: () => { try { action.run(item.doc!); } catch (err) { host.notify(String(err).replace(/^Error:\s*/, '')); } },
        }));
      }
    }
    const extras: HTMLElement[] = [];
    if (item.state === 'done' && item.doc) {
      const doc = item.doc;
      const file = filesById.get(item.id);
      if (doc.kind === 'audio' && file) {
        const player = h('audio', {
          controls: 'true', preload: 'metadata',
          'aria-label': 'Play ' + doc.title,
        }) as HTMLAudioElement;
        player.src = URL.createObjectURL(file);
        extras.push(player);
      }
      if (doc.preview) {
        const img = h('img', {
          alt: 'Preview of ' + doc.title, class: 'doc-intake-preview',
        }) as HTMLImageElement;
        img.src = URL.createObjectURL(new Blob([doc.preview.bytes as BlobPart],
          { type: doc.preview.mime }));
        extras.push(img);
      }
      if (doc.items?.length) {
        extras.push(h('details', {},
          h('summary', { text: 'Items in this file (' + doc.items.length + ')' }),
          h('ul', {}, ...doc.items.map((entry) => h('li', {
            text: entry.name + ' — ' + (entry.state === 'read'
              ? (entry.receipt ?? 'read') : entry.error ?? entry.state),
          })))));
      }
    }
    return h('article', { class: 'doc-intake-card', 'data-state': item.state },
      h('strong', { text: item.doc?.title ?? item.name }),
      h('p', { class: 'hint', text: item.progress }),
      ...extras,
      buttons.length ? h('div', { class: 'row' }, ...buttons) : null);
  }

  function addFiles(files: FileList | File[]) {
    const chosen = Array.from(files);
    if (!chosen.length) return;
    queue.add(chosen.map((f) => f.name), (items) => items.forEach((item, i) => {
      filesById.set(item.id, chosen[i]);
      if (host.captureFence) fencesById.set(item.id, host.captureFence());
    }));
    host.notify('Reading ' + chosen.length + (chosen.length === 1 ? ' document' : ' documents') + ' locally…');
  }
  picker.addEventListener('change', () => {
    if (picker.files) addFiles(picker.files);
    picker.value = '';
  });

  const zone = h('div', {
    class: 'doc-drop-zone', role: 'button', tabindex: '0',
    'aria-label': 'Drop files here, or press Enter to choose books, documents, archives, audio or images',
  },
    h('strong', { text: 'Drop documents here' }),
    h('p', { class: 'hint', text: 'Books (PDF · MOBI · AZW3 · EPUB · FB2 · CBZ · DjVu), documents (DOCX · ODT · HTML · Markdown · TXT · RTF), ZIP archives, audio and images — read on this device, nothing uploaded. Or press Enter to choose files.' }),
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
    h('p', { text: 'Books, documents, archives, audio and images — read locally' }));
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
