/**
 * Design review gate panel (dashboard, Home on phone + desktop).
 * Paste your own colour tokens and copy/CSS, see the live specimen, pin
 * annotations on the preview, approve storyboard frames, and get a
 * READY / NOT READY verdict with a receipt. Everything is computed
 * locally; nothing is sent, uploaded or stored except the receipt the
 * user explicitly saves to today's log.
 */
import { h } from '../views/dom';
import {
  gateReceipt, makeAnnotation, parseFrames, runGate,
  type Annotation, type GateResult, type Severity, type StoryFrame,
} from './design-review-gate';

const OWN_TOKENS = [
  '--bg:#101e21; --surface:#182a2d; --ink:#edf4ef; --muted:#b0c4bd;',
  '--accent:#a3e5cd; --accent-ink:#10392e; --line:#385052;',
].join('\n');

export function createDesignReviewPanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  const status = h('p', { role: 'status', class: 'hint' });
  const out = h('pre', { class: 'review-output design-review-output', hidden: true });
  const specimen = h('div', { class: 'design-specimen', 'aria-label': 'Live token and type specimen. Click to pin an annotation.' });
  specimen.style.cssText =
    'position:relative;border:1px solid var(--line);border-radius:12px;padding:16px;min-height:150px;cursor:crosshair;overflow:hidden';
  let annotations: Annotation[] = [];
  let frames: StoryFrame[] = [];
  let nextId = 1;
  let lastReceipt = '';
  let lastResult: GateResult | null = null;
  let saving = false;
  let receiptSnapshot = '';

  const tokens = h('textarea', {
    class: 'review-input', rows: 3, 'aria-label': 'Colour tokens as CSS custom properties',
  });
  tokens.value = OWN_TOKENS;
  const copy = h('textarea', {
    class: 'review-input', rows: 3,
    'aria-label': 'Copy or CSS to scan for vague words and slop tells (optional)',
    placeholder: 'Optional: paste headline copy or CSS to scan — e.g. “make it pop” gets named, gradient text gets flagged.',
  });
  const basePx = h('input', { type: 'number', min: 10, max: 24, step: 1, value: 16, class: 'review-input', 'aria-label': 'Body text size in pixels' });
  const ratio = h('input', { type: 'number', min: 1.05, max: 1.618, step: 0.01, value: 1.25, class: 'review-input', 'aria-label': 'Type scale ratio' });
  const iconPx = h('input', { type: 'number', min: 0, step: 1, value: 512, class: 'review-input', 'aria-label': 'App icon source size in pixels' });
  const noteText = h('input', {
    type: 'text', class: 'review-input', maxlength: 280,
    'aria-label': 'Annotation note for the next pin',
    placeholder: 'Annotation note, then click the specimen to pin it',
  });
  const noteSeverity = h('select', { class: 'review-input', 'aria-label': 'Annotation severity' },
    h('option', { value: 'blocker', text: 'blocker' }),
    h('option', { value: 'warn', text: 'warn', selected: true }),
    h('option', { value: 'info', text: 'info' }),
  );
  const frameName = h('input', {
    type: 'text', class: 'review-input', maxlength: 60, value: 'screen',
    'aria-label': 'Frame or screen name for pins',
  });
  const pinList = h('div', { class: 'design-pins', 'aria-label': 'Review pins' });
  const framesText = h('textarea', {
    class: 'review-input', rows: 4,
    'aria-label': 'Storyboard frames, one per line: title, shot, seconds',
    placeholder: 'Storyboard, one frame per line: Title | shot | seconds\nOpening wide | wide | 3\nHands on keys | close-up | 2',
  });
  const frameList = h('div', { class: 'design-frames', 'aria-label': 'Storyboard approvals' });

  const snapshot = () => JSON.stringify([
    tokens.value, copy.value, basePx.value, ratio.value, iconPx.value,
    noteText.value, noteSeverity.value, frameName.value, framesText.value,
    annotations, frames,
  ]);
  const invalidate = () => {
    lastReceipt = '';
    receiptSnapshot = '';
    lastResult = null;
    out.textContent = '';
    out.hidden = true;
    status.textContent = 'Design changed — run the gate again for a current receipt.';
  };
  const currentReceipt = () => {
    if (lastReceipt && receiptSnapshot !== snapshot()) invalidate();
    return lastReceipt;
  };
  for (const input of [tokens, copy, basePx, ratio, iconPx, noteText, noteSeverity, frameName]) {
    input.addEventListener('input', invalidate);
    input.addEventListener('change', invalidate);
  }

  const renderPins = () => {
    for (const pin of Array.from(specimen.querySelectorAll('.design-pin'))) pin.remove();
    for (const a of annotations) {
      const dot = h('span', {
        class: 'design-pin', text: String(a.id),
        title: `${a.severity}: ${a.note}`,
        'aria-label': `Pin ${a.id}, ${a.severity}${a.resolved ? ', resolved' : ''}: ${a.note}`,
      });
      dot.style.cssText =
        `position:absolute;left:${a.x}%;top:${a.y}%;transform:translate(-50%,-50%);` +
        'width:22px;height:22px;border-radius:9999px;display:grid;place-items:center;' +
        'font-size:11px;font-weight:700;background:var(--accent);color:var(--accent-ink);' +
        (a.resolved ? 'opacity:.45;' : '') +
        (a.severity === 'blocker' && !a.resolved ? 'outline:3px solid #e5534b;' : '');
      specimen.append(dot);
    }
    pinList.replaceChildren(
      ...annotations.map((a) => {
        const toggle = h('button', { type: 'button', text: a.resolved ? 'Reopen' : 'Resolve' });
        toggle.addEventListener('click', () => { a.resolved = !a.resolved; invalidate(); renderPins(); });
        const remove = h('button', { type: 'button', text: 'Remove' });
        remove.addEventListener('click', () => {
          annotations = annotations.filter((x) => x.id !== a.id);
          invalidate(); renderPins();
        });
        return h('p', { class: 'hint' },
          `#${a.id} ${a.severity} · ${a.frame} @ ${a.x}%,${a.y}% — ${a.note} `, toggle, ' ', remove);
      }),
    );
  };

  specimen.addEventListener('click', (event) => {
    const rect = specimen.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    const annotation = makeAnnotation(
      nextId, frameName.value, x, y, noteText.value, noteSeverity.value as Severity,
    );
    if (!annotation) {
      notify('Write the annotation note first, then click the specimen to pin it.');
      noteText.focus();
      return;
    }
    nextId++;
    annotations.push(annotation);
    noteText.value = '';
    invalidate(); renderPins();
    notify(`Pin ${annotation.id} added (${annotation.severity}). Run the gate to include it in the verdict.`);
  });

  // Keyboard path: pinning must not require a pointer.
  const centrePinBtn = h('button', { type: 'button', text: 'Pin note at specimen centre' });
  centrePinBtn.addEventListener('click', () => {
    const annotation = makeAnnotation(
      nextId, frameName.value, 50, 50, noteText.value, noteSeverity.value as Severity,
    );
    if (!annotation) {
      notify('Write the annotation note first, then pin it.');
      noteText.focus();
      return;
    }
    nextId++;
    annotations.push(annotation);
    noteText.value = '';
    invalidate(); renderPins();
    notify(`Pin ${annotation.id} added at centre (${annotation.severity}).`);
  });

  const renderFrames = () => {
    frameList.replaceChildren(
      ...frames.map((f, i) => {
        const box = h('input', {
          type: 'checkbox', 'aria-label': `Approve frame ${i + 1}: ${f.title}`,
        });
        box.checked = f.approved;
        box.addEventListener('change', () => { f.approved = box.checked; invalidate(); });
        const row = h('label', {}, box, ` ${i + 1}. ${f.title} — ${f.shot}, ${f.seconds}s`);
        row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:6px 0';
        box.style.cssText = 'width:auto;flex:none';
        return row;
      }),
    );
  };
  let frameError = '';
  const syncFrames = () => {
    try {
      const previous = frames;
      frames = parseFrames(framesText.value).map((f, i) => ({
        ...f,
        approved: previous[i]?.title === f.title && previous[i]?.shot === f.shot
          && previous[i]?.seconds === f.seconds ? previous[i].approved : false,
      }));
      frameError = '';
    } catch (e) {
      frames = [];
      frameError = e instanceof Error ? e.message : 'Storyboard could not be reviewed.';
    }
    renderFrames();
  };
  const editFrames = () => {
    invalidate();
    syncFrames();
    if (frameError) status.textContent = frameError;
  };
  framesText.addEventListener('input', editFrames);
  framesText.addEventListener('change', editFrames);

  const renderSpecimen = (result: GateResult) => {
    const byName = new Map(result.tokens.map((t) => [t.name, t.value]));
    specimen.style.background = byName.get('bg') ?? '';
    specimen.style.color = byName.get('ink') ?? '';
    const swatches = result.tokens.map((t) => {
      const chip = h('span', { title: `--${t.name}: ${t.value}` });
      chip.style.cssText =
        `display:inline-block;width:26px;height:26px;border-radius:8px;margin:0 6px 6px 0;` +
        `border:1px solid var(--line);background:${t.value}`;
      return chip;
    });
    const specimenLines = result.typeScale.map((s) => {
      const line = h('div', { text: `${s.step} ${s.px}px — hierarchy you can see` });
      line.style.cssText = `font-size:${s.px}px;line-height:1.25;` +
        (s.step === 'caption' && byName.get('muted') ? `color:${byName.get('muted')};` : '');
      return line;
    });
    specimen.replaceChildren(
      h('div', {}, ...swatches),
      ...specimenLines,
      h('p', { class: 'hint', text: 'Write a note below, then click anywhere here to pin it.' }),
    );
    renderPins();
  };

  const runCheck = () => {
    invalidate();
    syncFrames();
    if (frameError) { status.textContent = frameError; notify(frameError); return; }
    lastResult = runGate({
      tokenCss: tokens.value,
      copyOrCss: copy.value,
      basePx: Number(basePx.value),
      ratio: Number(ratio.value),
      iconSourcePx: Number(iconPx.value),
      annotations,
      frames,
    });
    renderSpecimen(lastResult);
    lastReceipt = gateReceipt(
      lastResult, annotations, frames, new Date().toLocaleDateString('en-CA'),
    );
    receiptSnapshot = snapshot();
    out.textContent = lastReceipt;
    out.hidden = false;
    const blockers = lastResult.findings.filter((f) => f.severity === 'blocker').length;
    const warnings = lastResult.findings.filter((f) => f.severity === 'warn').length;
    status.textContent = lastResult.ready
      ? `READY — no blockers (${warnings} warning(s) in the receipt). Save or download the receipt.`
      : `NOT READY — ${blockers} blocker(s), ${warnings} warning(s). The receipt names each one.`;
    notify(status.textContent);
  };

  const checkBtn = h('button', { type: 'button', class: 'primary', text: 'Run design gate' });
  checkBtn.addEventListener('click', runCheck);
  const saveBtn = h('button', { type: 'button', text: 'Save receipt to today’s log' });
  saveBtn.addEventListener('click', () => {
    const receipt = currentReceipt();
    if (!receipt) { notify('Run the design gate first — there is no current receipt.'); return; }
    if (saving) return;
    saving = true;
    void save(receipt)
      .then(() => notify(currentReceipt() === receipt
        ? 'Design gate receipt saved to today’s log. Nothing was sent anywhere.'
        : 'Earlier design snapshot saved; run the gate again for a current receipt.'))
      .catch((e) => notify('Could not save the receipt: ' + String(e).replace(/^Error: /, '')))
      .finally(() => { saving = false; });
  });
  const downloadBtn = h('button', { type: 'button', text: 'Download receipt (.md)' });
  downloadBtn.addEventListener('click', () => {
    const receipt = currentReceipt();
    if (!receipt) { notify('Run the design gate first — there is no current receipt.'); return; }
    const blob = new Blob([receipt], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: 'design-review-gate.md' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  // Show the specimen immediately so the click-to-pin surface exists
  // before the first run; the verdict still requires pressing Run.
  renderSpecimen(runGate({
    tokenCss: tokens.value, copyOrCss: '', basePx: 16, ratio: 1.25,
    iconSourcePx: 0, annotations: [], frames: [],
  }));

  return h('details', { class: 'dashboard-task-drawer review-panel design-review-panel' },
    h('summary', { text: 'Design review gate — tokens, contrast, pins, storyboard' }),
    h('p', {
      class: 'hint',
      text: 'Check a screen before it ships: colour-token contrast, a live type specimen, vague-word and slop tells in pasted copy/CSS, pinned annotations, and storyboard approval before rendering. Local only — your paste never leaves this device and is not in the receipt.',
    }),
    h('label', {}, 'Colour tokens (CSS custom properties) ', tokens),
    h('label', {}, 'Copy or CSS to scan (optional) ', copy),
    h('label', {}, 'Body size px ', basePx),
    h('label', {}, 'Type ratio ', ratio),
    h('label', {}, 'Icon source px ', iconPx),
    specimen,
    h('label', {}, 'Frame / screen name ', frameName),
    h('label', {}, 'Annotation note ', noteText),
    h('label', {}, 'Severity ', noteSeverity),
    centrePinBtn,
    pinList,
    h('label', {}, 'Storyboard frames ', framesText),
    frameList,
    h('div', { class: 'row' }, checkBtn, saveBtn, downloadBtn),
    status,
    out,
  );
}
