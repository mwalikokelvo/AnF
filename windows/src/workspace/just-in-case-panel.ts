import {h} from '../views/dom';
import {
  DOC_CHECKS, PACKET_LABEL, PACKET_SECTIONS, completeness, deletePacket, renderPacketPages,
  emptyPacket, loadPacket, packetProgress, renderPacketText, savePacket,
  type DocStatus, type PacketAnswers,
} from '../../../shared/domain/just-in-case-packet';

// Just-in-case packet panel: guided questions + documents checklist,
// answers in localStorage on this device only. Nothing is synced, sent
// to a model, or uploaded; export/print happens only on the user's tap.
// Locator/checklist only — no legal drafting or advice.
export function createJustInCasePanel() {
  let packet: PacketAnswers;
  try { packet = loadPacket(localStorage); } catch { packet = emptyPacket(); }
  const chosen = new Set<string>(); // nothing pre-shared; user picks sections
  const status = h('p', {class: 'hint', role: 'status'});
  const preview = h('pre', {class: 'just-in-case-preview', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const fields = h('div', {});

  const refreshStatus = () => {
    const p = packetProgress(packet);
    const docs = completeness(packet);
    const present = docs.filter((d) => d.status === 'present' && d.location.trim()).length;
    status.textContent =
      `${p.answered}/${p.total} questions answered · ${present}/${docs.length} ` +
      `documents present with a location. Answers stay on this device; ` +
      `nothing is synced or sent to a model. ${PACKET_LABEL}.`;
  };

  const persist = () => {
    try { savePacket(localStorage, packet); refreshStatus(); }
    catch { status.textContent = 'Could not save on this device (storage full or blocked). Answers are not saved.'; }
  };

  function renderFields() {
    fields.replaceChildren();
    for (const section of PACKET_SECTIONS) {
      const box = h('fieldset', {}, h('legend', {text: section.title}));
      for (const q of section.questions) {
        const input = h('textarea', {'aria-label': q.prompt, rows: 2,
          maxlength: 2000, style: 'width:100%'});
        input.value = packet.answers[q.id] ?? '';
        input.addEventListener('change', () => {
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
            packet.docs[doc.id] = {
              status: select.value as DocStatus, location: where.value,
            };
            persist();
          };
          select.addEventListener('change', update);
          where.addEventListener('change', update);
          box.append(h('div', {class: 'row'},
            h('span', {text: doc.label}), select, where));
        }
      }
      const include = h('input', {type: 'checkbox',
        'aria-label': `Include ${section.title} in packet`});
      include.checked = chosen.has(section.id);
      include.addEventListener('change', () => {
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
  let deleteArmed = false;
  const deleteBtn = h('button', {type: 'button', text: 'Delete my answers',
    onclick: () => {
      if (!deleteArmed) {
        deleteArmed = true;
        deleteBtn.textContent = 'Tap again to permanently delete';
        return;
      }
      deleteArmed = false;
      deleteBtn.textContent = 'Delete my answers';
      try { deletePacket(localStorage); } catch { /* already gone/blocked */ }
      packet = emptyPacket();
      preview.textContent = '';
      preview.hidden = true;
      renderFields();
      status.textContent = 'Answers deleted from this device.';
    }});

  renderFields();
  return h('details', {class: 'just-in-case-panel'},
    h('summary', {text: 'JUST IN CASE PACKET — locator/checklist, local only'}),
    h('p', {class: 'hint', text:
      'Answer a few questions so family can find people, things, and the ' +
      'original documents. This records where things are — it does not ' +
      'draft legal documents and is not legal advice. Every page is ' +
      `labelled: ${PACKET_LABEL}.`}),
    status,
    fields,
    h('div', {class: 'row'}, previewBtn, printBtn, exportBtn, deleteBtn),
    preview);
}
