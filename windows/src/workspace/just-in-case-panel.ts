import {h} from '../views/dom';
import {
  DOC_CHECKS, PACKET_LABEL, PACKET_SECTIONS, completeness, deleteCurrentPacket, renderPacketPages,
  emptyPacket, readPacketSnapshot, packetProgress, renderPacketText, saveCurrentPacket, PACKET_STORAGE_KEY,
  type DocStatus, type PacketAnswers,
} from '../../../shared/domain/just-in-case-packet';

// Just-in-case packet panel: guided questions + documents checklist,
// answers in localStorage on this device only. Nothing is synced, sent
// to a model, or uploaded; export/print happens only on the user's tap.
// Locator/checklist only — no legal drafting or advice.
export function createJustInCasePanel() {
  let packet: PacketAnswers = emptyPacket();
  let revision: string | null | undefined;
  let corrupt = false;
  try {
    const initial = readPacketSnapshot(localStorage);
    revision = initial.raw;
    packet = initial.packet;
    corrupt = initial.corrupt;
  } catch { /* storage unavailable; never treat an unreadable store as empty */ }
  const chosen = new Set<string>(); // nothing pre-shared; user picks sections
  const status = h('p', {class: 'hint', role: 'status'});
  const preview = h('pre', {class: 'just-in-case-preview', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const fields = h('div', {});

  let generation = 0;
  let deleteArmed = false;
  let listening = false;
  const invalidate = () => {
    deleteArmed = false;
    deleteBtn.textContent = 'Delete my answers';
    preview.textContent = '';
    preview.hidden = true;
  };
  const refreshStatus = () => {
    if (revision === undefined) {
      status.textContent = 'Could not read local answers. Reload or retry after storage is available.';
      return;
    }
    if (corrupt) {
      status.textContent =
        'Saved local answers are unreadable (corrupt record). Editing, preview, ' +
        'print and export are blocked and changes are not saved, so the record ' +
        'is not silently overwritten. Reload will not fix it; use “Delete my ' +
        'answers” below and tap twice to remove the corrupt record.';
      return;
    }
    const p = packetProgress(packet);
    const docs = completeness(packet);
    const present = docs.filter((d) => d.status === 'present' && d.location.trim()).length;
    status.textContent =
      `${p.answered}/${p.total} questions answered · ${present}/${docs.length} ` +
      `documents present with a location. Answers stay on this device; ` +
      `nothing is synced or sent to a model. ${PACKET_LABEL}.`;
  };

  // forDelete: a corrupt record blocks edits/preview but must stay removable.
  const current = (forceRefresh = false, forDelete = false) => {
    if (!panel.isConnected) {
      revision = undefined;
      corrupt = false;
      invalidate();
      return false;
    }
    listen();
    try {
      const snapshot = readPacketSnapshot(localStorage);
      if (!forceRefresh && revision !== undefined && snapshot.raw === revision) {
        if (corrupt && !forDelete) { refreshStatus(); return false; }
        return true;
      }
      revision = snapshot.raw;
      packet = snapshot.packet;
      corrupt = snapshot.corrupt;
      chosen.clear();
      invalidate();
      renderFields();
      if (!corrupt) {
        status.textContent = 'Local answers changed. Review the current answers before trying again.';
      }
    } catch {
      revision = undefined;
      corrupt = false;
      invalidate();
      status.textContent = 'Could not verify local answers. No change made; retry when storage is available.';
    }
    return false;
  };
  const persist = () => {
    try {
      revision = saveCurrentPacket(localStorage, revision!, packet);
      refreshStatus();
      window.dispatchEvent(new CustomEvent('anf-packet-changed', {detail: panel}));
    } catch {
      revision = undefined;
      corrupt = false;
      status.textContent = 'Could not verify this save on this device. Changes may not be saved.';
    }
  };

  function renderFields() {
    const rendered = ++generation;
    fields.replaceChildren();
    for (const section of PACKET_SECTIONS) {
      const box = h('fieldset', {}, h('legend', {text: section.title}));
      for (const q of section.questions) {
        const input = h('textarea', {'aria-label': q.prompt, rows: 2,
          maxlength: 2000, style: 'width:100%'});
        input.value = packet.answers[q.id] ?? '';
        input.addEventListener('input', () => {
          if (rendered !== generation || !current()) return;
          invalidate();
          packet.answers[q.id] = input.value;
          persist();
        });
        box.append(h('label', {text: q.prompt}), input);
      }
      if (section.id === 'documents') {
        for (const doc of DOC_CHECKS) {
          const entry = packet.docs[doc.id] ?? {status: 'unknown' as DocStatus, location: ''};
          const select = h('select', {'aria-label': `${doc.label} status`},
            h('option', {value: 'present', text: 'Present'}),
            h('option', {value: 'missing', text: 'Missing'}),
            h('option', {value: 'unknown', text: 'Unknown'}));
          select.value = entry.status;
          const where = h('input', {'aria-label': `${doc.label} location`,
            placeholder: 'Where is the original?', maxlength: 2000});
          where.value = entry.location;
          const update = () => {
            if (rendered !== generation || !current()) return;
            invalidate();
            packet.docs[doc.id] = {
              status: select.value as DocStatus, location: where.value,
            };
            persist();
          };
          select.addEventListener('change', update);
          where.addEventListener('input', update);
          box.append(h('div', {class: 'row'},
            h('span', {text: doc.label}), select, where));
        }
      }
      const include = h('input', {type: 'checkbox',
        'aria-label': `Include ${section.title} in packet`});
      include.checked = chosen.has(section.id);
      include.addEventListener('change', () => {
        if (rendered !== generation || !current()) return;
        invalidate();
        if (include.checked) chosen.add(section.id);
        else chosen.delete(section.id);
      });
      box.append(h('label', {}, include,
        ` Include “${section.title}” when printing/exporting`));
      fields.append(box);
    }
    refreshStatus();
  }

  const showPreview = () => {
    if (!current()) return '';
    invalidate();
    const text = renderPacketText(packet, [...chosen], new Date().toLocaleDateString());
    preview.textContent = text || 'Choose at least one section to include.';
    preview.hidden = false;
    return text;
  };

  const previewBtn = h('button', {type: 'button', text: 'Preview packet',
    onclick: () => { showPreview(); }});
  const printBtn = h('button', {type: 'button', text: 'Print packet',
    onclick: () => {
      const text = showPreview();
      if (!text) return;
      const win = window.open('', '_blank');
      if (!win) { status.textContent = 'Print window blocked; use Export instead.'; return; }
      const style = win.document.createElement('style');
      style.textContent = 'pre{white-space:pre-wrap;break-after:page}';
      win.document.head.append(style);
      for (const page of renderPacketPages(packet, [...chosen],
          new Date().toLocaleDateString())) {
        const pre = win.document.createElement('pre');
        pre.textContent = page;
        win.document.body.append(pre);
      }
      win.document.title = 'Just in case packet';
      win.focus();
      win.print();
    }});
  const exportBtn = h('button', {type: 'button', text: 'Export packet (.txt)',
    onclick: () => {
      const text = showPreview();
      if (!text) return;
      const url = URL.createObjectURL(
        new Blob([text], {type: 'text/plain;charset=utf-8'}));
      const a = h('a', {href: url, download: 'just-in-case-packet.txt'});
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }});
  const deleteBtn = h('button', {type: 'button', text: 'Delete my answers',
    onclick: () => {
      if (!current(false, true)) return;
      if (!deleteArmed) {
        deleteArmed = true;
        deleteBtn.textContent = corrupt
          ? 'Tap again to remove the corrupt record'
          : 'Tap again to remove local answers';
        return;
      }
      const wasCorrupt = corrupt;
      invalidate();
      try { deleteCurrentPacket(localStorage, revision!); }
      catch {
        revision = undefined;
        corrupt = false;
        status.textContent = 'Could not verify removal. Local answers may remain; try again.';
        return;
      }
      revision = null;
      corrupt = false;
      packet = emptyPacket();
      chosen.clear();
      renderFields();
      status.textContent = wasCorrupt
        ? 'Corrupt local record removed. You can enter answers again. Previously printed or exported copies are not removed.'
        : 'Local answer record removed. Previously printed or exported copies are not removed.';
      window.dispatchEvent(new CustomEvent('anf-packet-changed', {detail: panel}));
    }});

  renderFields();
  const panel = h('details', {class: 'just-in-case-panel'},
    h('summary', {text: 'JUST IN CASE PACKET — locator/checklist, local only'}),
    h('p', {class: 'hint', text:
      'Answer a few questions so family can find people, things, and the ' +
      'original documents. This records where things are — it does not ' +
      'draft legal documents and is not legal advice. Answers use local browser storage, not an encrypted vault. ' +
      'Prints and exported text are separate copies. Every page is ' +
      `labelled: ${PACKET_LABEL}.`}),
    status,
    fields,
    h('div', {class: 'row'}, previewBtn, printBtn, exportBtn, deleteBtn),
    preview);
  const externalChange = (event: Event) => {
    if (event instanceof StorageEvent && event.key !== null && event.key !== PACKET_STORAGE_KEY) return;
    if (event instanceof CustomEvent && event.detail === panel) return;
    if (!panel.isConnected) {
      revision = undefined;
      corrupt = false;
      invalidate();
      listening = false;
      window.removeEventListener('storage', externalChange);
      window.removeEventListener('anf-packet-changed', externalChange);
      return;
    }
    current(true);
  };
  function listen() {
    if (listening) return;
    listening = true;
    window.addEventListener('storage', externalChange);
    window.addEventListener('anf-packet-changed', externalChange);
  }
  listen();
  return panel;
}
