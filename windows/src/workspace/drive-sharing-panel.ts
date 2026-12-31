import {h} from '../views/dom';
import {
  AUDIT_STEPS, auditOwnFiles, buildDiscoveryQuery, importVerdict,
  loadChecklist, saveChecklist,
  type LicenceIntent, type OwnFile, type ShareRole, type SharingSetting,
} from '../../../shared/domain/drive-sharing-audit';

// Drive sharing audit panel. Everything runs on this device: no Drive
// sign-in, no fetching, no file lists leave the machine. It teaches the
// corrected truth (anyone-with-link is not search-indexed unless the link
// was posted publicly), walks the user through auditing their OWN sharing,
// and builds discovery queries only for public-domain / openly licensed /
// own material, with a licence gate before anything is imported.
export function createDriveSharingPanel() {
  const status = h('p', {class: 'hint', role: 'status',
    text: 'Runs on this device only. Nothing is signed in, fetched, or sent anywhere.'});

  // --- 1. Audit my own sharing -------------------------------------------
  const files: OwnFile[] = [];
  const nameInput = h('input', {'aria-label': 'Your file name',
    placeholder: 'File name, e.g. Sermon notes', maxlength: 200});
  const settingSelect = h('select', {'aria-label': 'General access setting'},
    h('option', {value: 'restricted', text: 'Restricted (only invited people)'}),
    h('option', {value: 'anyone-link', text: 'Anyone with the link'}),
    h('option', {value: 'org', text: 'Anyone in my school/work organisation'}),
    h('option', {value: 'published', text: 'Published to the web'}));
  const roleSelect = h('select', {'aria-label': 'Link role'},
    h('option', {value: 'viewer', text: 'Viewer'}),
    h('option', {value: 'commenter', text: 'Commenter'}),
    h('option', {value: 'editor', text: 'Editor'}));
  const postedBox = h('input', {type: 'checkbox',
    'aria-label': 'Link was posted somewhere public'});
  const report = h('div', {'aria-label': 'Sharing audit report'});

  const renderReport = () => {
    const r = auditOwnFiles(files);
    report.replaceChildren(h('p', {class: 'hint', text: r.summary}));
    for (const v of r.verdicts) {
      report.append(h('article', {class: 'capture-card'},
        h('h4', {text: `${v.name} — ${v.exposure}`}),
        h('p', {text: v.headline}),
        h('p', {class: 'hint', text: `Fix: ${v.fix}`})));
    }
  };
  const addButton = h('button', {type: 'button', text: 'Check this file'});
  addButton.addEventListener('click', () => {
    if (!nameInput.value.trim()) {
      status.textContent = 'Name the file first, so the report is readable later.';
      nameInput.focus();
      return;
    }
    files.push({
      name: nameInput.value,
      setting: settingSelect.value as SharingSetting,
      role: roleSelect.value as ShareRole,
      linkPostedPublicly: postedBox.checked,
    });
    nameInput.value = '';
    postedBox.checked = false;
    renderReport();
  });
  const clearButton = h('button', {type: 'button', text: 'Clear list'});
  clearButton.addEventListener('click', () => { files.length = 0; renderReport(); });
  renderReport();

  // --- 2. Audit walkthrough checklist (persisted on device) ---------------
  let done: boolean[];
  try { done = loadChecklist(localStorage); } catch { done = AUDIT_STEPS.map(() => false); }
  const stepsBox = h('div', {});
  AUDIT_STEPS.forEach((step, i) => {
    const box = h('input', {type: 'checkbox', 'aria-label': `Step ${i + 1}`});
    box.checked = done[i] === true;
    box.addEventListener('change', () => {
      done[i] = box.checked;
      try { saveChecklist(localStorage, done); }
      catch { status.textContent = 'Could not save the checklist on this device (storage full or blocked).'; }
    });
    stepsBox.append(h('label', {}, box, ` ${step}`), h('br', {}));
  });

  // --- 3. Licensed discovery query builder --------------------------------
  const topicInput = h('input', {'aria-label': 'Topic to find',
    placeholder: 'Topic, e.g. biology notes', maxlength: 120});
  const intentSelect = h('select', {'aria-label': 'What you are allowed to use'},
    h('option', {value: 'unsure', text: 'Not sure what I may use'}),
    h('option', {value: 'public-domain', text: 'Public domain only'}),
    h('option', {value: 'open-licence', text: 'Open licence (Creative Commons etc.)'}),
    h('option', {value: 'own-file', text: 'My own files (self-check)'}));
  const ownerInput = h('input', {'aria-label': 'Your name as it appears on your files',
    placeholder: 'Your name as on your files (own-file check)', maxlength: 80});
  const queryOut = h('p', {class: 'hint', role: 'status'});
  const queryText = h('input', {'aria-label': 'Built search query', readonly: true,
    style: 'width:100%;box-sizing:border-box;max-width:100%'});
  const checksBox = h('div', {});
  const buildButton = h('button', {type: 'button', text: 'Build search'});
  buildButton.addEventListener('click', () => {
    const r = buildDiscoveryQuery({
      topic: topicInput.value,
      intent: intentSelect.value as LicenceIntent,
      ownerName: ownerInput.value,
    });
    queryText.value = r.query;
    queryOut.textContent = r.reason;
    checksBox.replaceChildren(
      ...r.checks.map((c) => h('p', {class: 'hint', text: `Before keeping anything: ${c}`})));
  });
  const copyButton = h('button', {type: 'button', text: 'Copy search'});
  copyButton.addEventListener('click', () => {
    if (!queryText.value) { queryOut.textContent = 'Build a search first.'; return; }
    queryText.select();
    const doneCopy = () => { queryOut.textContent = 'Copied. Paste it into Google search yourself — this app never fetches results.'; };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(queryText.value).then(doneCopy, () => {
        queryOut.textContent = 'Copy blocked; the search text is selected — copy it manually.';
      });
    } else {
      queryOut.textContent = 'Clipboard unavailable; the search text is selected — copy it manually.';
    }
  });

  // --- 4. Import licence gate ----------------------------------------------
  const gateIntent = h('select', {'aria-label': 'Declared licence for import'},
    h('option', {value: 'unsure', text: 'Not sure'}),
    h('option', {value: 'public-domain', text: 'Public domain'}),
    h('option', {value: 'open-licence', text: 'Open licence'}),
    h('option', {value: 'own-file', text: 'My own file'}));
  const seenBox = h('input', {type: 'checkbox',
    'aria-label': 'Licence statement seen inside the file'});
  const creditBox = h('input', {type: 'checkbox',
    'aria-label': 'Author and licence noted'});
  const gateOut = h('p', {class: 'hint', role: 'status'});
  const gateButton = h('button', {type: 'button', text: 'Can I import this?'});
  gateButton.addEventListener('click', () => {
    const v = importVerdict({
      declared: gateIntent.value as LicenceIntent,
      licenceSeenInFile: seenBox.checked,
      attributionNoted: creditBox.checked,
    });
    gateOut.textContent = `${v.ok ? 'Yes. ' : 'Not yet. '}${v.reason}`;
  });

  return h('section', {class: 'capture-card', 'aria-label': 'Drive sharing audit'},
    h('h3', {text: 'Drive sharing audit — what can strangers actually find?'}),
    h('p', {class: 'hint', text:
      'The viral trick is half true: Google search finds Drive files whose links were posted ' +
      'publicly or that were published to the web. "Anyone with the link" alone is not indexed, ' +
      'and Restricted files never appear. Check your own sharing below.'}),
    status,
    h('h4', {text: '1. Check your own files'}),
    h('div', {class: 'row'}, nameInput, settingSelect, roleSelect),
    h('label', {}, postedBox, ' I posted this link somewhere public (site, forum, social)'),
    h('div', {class: 'row'}, addButton, clearButton),
    report,
    h('h4', {text: '2. Walk your Drive account'}),
    stepsBox,
    h('h4', {text: '3. Find public-domain / openly licensed material'}),
    h('div', {class: 'row'}, topicInput, intentSelect, ownerInput, buildButton, copyButton),
    queryText, queryOut, checksBox,
    h('h4', {text: '4. Before importing anything into the library'}),
    h('div', {class: 'row'}, gateIntent,
      h('label', {}, seenBox, ' Licence seen inside the file'),
      h('label', {}, creditBox, ' Author + licence noted'),
      gateButton),
    gateOut);
}
