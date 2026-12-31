import {h} from '../views/dom';
import {
  buildProcessFolder, lintProcessFolder, loadSavedProcesses, processPacket,
  processSlug, saveProcess, zipProcessFolder, type ProcessFields,
} from '../../../shared/domain/process-folder';

// Process folder panel: one shareable folder per process instead of an
// agent per process. Functioning, on this device: fill the fields, lint
// (rules/why/judgment present, bloat budget, secret-shaped strings,
// broken links), preview the budgeted context packet any AI would get,
// save on this device, and download the whole folder as a .zip in one
// click — no rerouting to another site. Honest scope: the folder does
// not run itself. You point an AI (or a person) at it; execution and
// the checks stay theirs, and nothing in a folder is auto-executed.
const GREEN = '#0d2b1f';
const GOLD = '#c9a227';
const BTN = `min-height:48px;min-width:48px;padding:10px 14px;border-radius:10px;`
  + `border:1px solid ${GOLD};background:${GREEN};color:#f5edd6;cursor:pointer`;
const INPUT = 'width:100%;min-height:48px;padding:10px;border-radius:10px;box-sizing:border-box';

export function createProcessFolderPanel(notify: (msg: string) => void = () => {}) {
  const status = h('p', {class: 'hint', role: 'status'});
  const output = h('pre', {style: 'white-space:pre-wrap;overflow-wrap:anywhere;max-height:320px;overflow:auto'});
  const savedBox = h('div', {});

  const field = (label: string, placeholder: string, rows = 0) => {
    const input = rows
      ? h('textarea', {'aria-label': label, placeholder, rows, style: INPUT})
      : h('input', {'aria-label': label, placeholder, maxlength: 200, style: INPUT});
    return {input, wrap: h('label', {}, label, input)};
  };
  const name = field('Process name', 'Process name — e.g. Weekly review');
  const outcome = field('Outcome', 'The finished thing, one or two sentences — not steps', 2);
  const rules = field('Rules (one per line)', 'Hard rules only — what an agent would otherwise get wrong', 3);
  const why = field('Why', 'Why this exists, why the rules are shaped this way', 2);
  const judgment = field('Judgment (one per line)', 'How to decide the ambiguous cases', 3);
  const steps = field('Steps (one per line)', 'Smallest ordered path to the outcome', 3);
  const checks = field('Checks (one per line)', 'Pass/fail checks before anyone claims done', 3);
  const stop = field('Stop (one per line)', 'Stop and ask when… spending, accounts, posting, irreversible', 2);
  const good = field('Good example', 'One real canonical good example', 2);
  const bad = field('Bad example', 'One real failure and why it fails', 2);
  const query = field('Packet query (optional)', 'What the AI is about to do — packet picks relevant files');

  const read = (): ProcessFields => ({
    name: name.input.value, outcome: outcome.input.value, rules: rules.input.value,
    why: why.input.value, judgment: judgment.input.value, steps: steps.input.value,
    checks: checks.input.value, stop: stop.input.value,
    goodExample: good.input.value, badExample: bad.input.value,
  });
  const fill = (f: ProcessFields) => {
    name.input.value = f.name; outcome.input.value = f.outcome; rules.input.value = f.rules;
    why.input.value = f.why; judgment.input.value = f.judgment; steps.input.value = f.steps;
    checks.input.value = f.checks; stop.input.value = f.stop;
    good.input.value = f.goodExample; bad.input.value = f.badExample;
  };
  const today = () => new Date().toISOString().slice(0, 10);
  const build = () => buildProcessFolder(read(), today());

  function renderSaved() {
    let saved: ProcessFields[] = [];
    try { saved = loadSavedProcesses(localStorage); } catch { saved = []; }
    savedBox.replaceChildren(
      h('h4', {text: `Saved on this device (${saved.length})`}),
      ...(saved.length ? saved.map((p) => {
        const btn = h('button', {type: 'button', style: BTN, text: `Load: ${p.name}`});
        btn.addEventListener('click', () => { fill(p); status.textContent = `Loaded “${p.name}”.`; });
        return btn;
      }) : [h('p', {class: 'hint', text: 'Nothing saved yet — every install starts empty.'})]),
    );
  }

  const lintBtn = h('button', {type: 'button', style: BTN, text: 'Lint + preview packet'});
  lintBtn.addEventListener('click', () => {
    const files = build();
    const lint = lintProcessFolder(files);
    const packet = processPacket(files, query.input.value);
    status.textContent = lint.errors.length
      ? `Lint FAILED: ${lint.errors.join(' · ')}`
      : `Lint OK — ${lint.files} files, ${lint.mdChars} markdown chars`
        + (lint.warnings.length ? ` · warnings: ${lint.warnings.join(' · ')}` : ' · no warnings');
    output.textContent = packet.text;
  });

  const downloadBtn = h('button', {type: 'button', style: BTN, text: 'Download folder (.zip)'});
  downloadBtn.addEventListener('click', () => {
    const files = build();
    const lint = lintProcessFolder(files);
    if (lint.errors.length) {
      status.textContent = `Not downloaded — fix lint errors first: ${lint.errors.join(' · ')}`;
      return;
    }
    const slug = processSlug(read().name);
    const zip = zipProcessFolder(slug, files);
    const url = URL.createObjectURL(new Blob([zip.buffer as ArrayBuffer], {type: 'application/zip'}));
    const a = h('a', {href: url, download: `${slug}.zip`});
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    status.textContent = `Downloaded ${slug}.zip (${files.length} files, ${zip.length} bytes). `
      + 'Unzip it, share the folder, point any AI at it — it reads index.md, then AGENTS.md.';
    notify(`Process folder ${slug}.zip downloaded.`);
  });

  const saveBtn = h('button', {type: 'button', style: BTN, text: 'Save on this device'});
  saveBtn.addEventListener('click', () => {
    const f = read();
    if (!f.name.trim()) { status.textContent = 'Give the process a name before saving.'; return; }
    try {
      saveProcess(localStorage, f);
      renderSaved();
      status.textContent = `Saved “${f.name}” on this device only.`;
    } catch {
      status.textContent = 'Could not save on this device (storage full or blocked) — download the .zip instead.';
    }
  });

  renderSaved();
  status.textContent = 'Fill the fields, lint, then download the folder.';

  return h('div', {},
    h('h3', {text: 'Process folders — second brain for processes'}),
    h('p', {class: 'hint', text: 'One folder per process, not one agent per process: rules, why and judgment '
      + 'in plain Markdown any AI can be pointed at. The folder does not run itself — execution '
      + 'stays with the AI or person you point at it, and nothing inside is auto-executed.'}),
    status,
    name.wrap, outcome.wrap, rules.wrap, why.wrap, judgment.wrap,
    steps.wrap, checks.wrap, stop.wrap, good.wrap, bad.wrap, query.wrap,
    h('div', {class: 'row'}, lintBtn, downloadBtn, saveBtn),
    output, savedBox);
}
