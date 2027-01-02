import { h } from '../views/dom';
import {
  buildCutPlan, exportReceipt, parseBrief, parseFactors, parsePieces,
  CUT_LIMIT, type CutPlan,
} from '../../../shared/domain/variant-cut';

// Variant Cut Desk: one cut, many variants. Brief lines, factor
// choices and scene pieces go in; the variant matrix, shared vs
// unique pieces with stable keys, frames drawn vs total, per-line
// brief checks and contact-sheet moments come out, with a JSON plan
// export. Collapsed inside the video area (declutter); everything is
// computed on this device and persisted locally. Honest limit is
// stated in the panel: plan/estimate only, no video is rendered.
const EXAMPLE = {
  brief: 'size 1080x1920\n<= 15s\n"Save today"',
  factors: 'opening: bold, soft\nsize: 1080x1920, 1080x1080',
  pieces: [
    'hook | 2 | opening | "Watch this"',
    'demo | 8 | - | "Save today"',
    'end card | 2 | size | "Save today"',
  ].join('\n'),
  fps: 30,
};

export function createVariantCutPanel(notify?: (text: string) => void) {
  const KEY = 'anf_variant_cut_v1';
  let stored = { ...EXAMPLE };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<typeof EXAMPLE>;
      stored = {
        brief: typeof p.brief === 'string' ? p.brief.slice(0, 8000) : EXAMPLE.brief,
        factors: typeof p.factors === 'string' ? p.factors.slice(0, 8000) : EXAMPLE.factors,
        pieces: typeof p.pieces === 'string' ? p.pieces.slice(0, 20000) : EXAMPLE.pieces,
        fps: Number.isFinite(Number(p.fps)) ? Math.min(240, Math.max(1, Number(p.fps))) : 30,
      };
    }
  } catch { /* example stands; persist() names storage failures */ }

  const status = h('p', { class: 'hint variant-cut-status', role: 'status' });
  const out = h('div', { class: 'variant-cut-out', 'aria-label': 'Variant cut results' });

  const area = (label: string, value: string, hint: string, rows: number) => {
    const input = h('textarea', {
      'aria-label': label, rows, placeholder: hint,
      style: 'width:100%;min-height:48px',
    }) as HTMLTextAreaElement;
    input.value = value;
    return { input, el: h('label', {}, `${label} `, h('span', { class: 'hint', text: hint }), input) };
  };
  const briefA = area('Brief lines', stored.brief,
    'one checkable line each: size 1080x1920 · <= 15s · "quoted words" · opening=bold', 3);
  const factorsA = area('Factor choices', stored.factors,
    'one factor per line: name: value, value', 3);
  const piecesA = area('Scene pieces', stored.pieces,
    'one piece per line: name | seconds | depends-on factors (or -) | "words"', 4);
  const fpsInput = h('input', {
    type: 'number', min: 1, max: 240, 'aria-label': 'Frames per second',
    style: 'min-height:48px;width:6em',
  }) as HTMLInputElement;
  fpsInput.value = String(stored.fps);

  const persist = (): boolean => {
    stored = {
      brief: briefA.input.value, factors: factorsA.input.value,
      pieces: piecesA.input.value, fps: Number(fpsInput.value) || 30,
    };
    try {
      const raw = JSON.stringify(stored);
      localStorage.setItem(KEY, raw);
      if (localStorage.getItem(KEY) !== raw) throw new Error('readback');
      return true;
    } catch {
      status.textContent = 'Save NOT confirmed on this device (storage full or blocked). ' +
        'What you see is still here; export the plan to keep it.';
      return false;
    }
  };

  const compute = (): CutPlan | null => {
    const factors = parseFactors(factorsA.input.value);
    const pieces = parsePieces(piecesA.input.value);
    const errors = [...factors.errors, ...pieces.errors];
    if (errors.length) {
      out.replaceChildren(...errors.map((e) => h('p', { class: 'hint', text: `✗ ${e}` })));
      status.textContent = 'Fix the named lines, then compute again. Nothing was guessed.';
      return null;
    }
    const { plan, error } = buildCutPlan({
      brief: parseBrief(briefA.input.value),
      factors: factors.factors, pieces: pieces.pieces,
      fps: Number(fpsInput.value) || 30,
    }, new Date().toISOString());
    if (!plan) {
      out.replaceChildren(h('p', { class: 'hint', text: `✗ ${error}` }));
      status.textContent = 'No plan computed — the reason is named above.';
      return null;
    }
    const saved = persist();
    out.replaceChildren(
      h('p', { class: 'hint variant-cut-summary', text: plan.summary }),
      h('h4', { text: 'Variants and brief check' }),
      ...plan.variants.map((v) => h('p', { class: 'hint', text:
        `${v.id} ${v.label} · ${v.seconds}s${v.size ? ` · ${v.size}` : ''} · ` +
        (v.firstFailure ? `brief FAILS first at: ${v.firstFailure}` : 'brief passes every line') })),
      h('h4', { text: 'Pieces: shared vs unique (stable keys)' }),
      ...plan.distinctPieces.map((d) => h('p', { class: 'hint', text:
        `${d.shared ? 'shared' : 'unique'} · ${d.piece} · key ${d.key} · ${d.seconds}s (${d.frames} frames) · ` +
        `used by ${d.usedBy} variant(s)` +
        (d.dependsOn.length ? ` · changes with ${d.dependsOn.join(', ')}` : ' · same everywhere') })),
      h('p', { class: 'hint', text:
        `Frames at ${plan.frames.fps}fps: draw ${plan.frames.drawn} of ${plan.frames.total} ` +
        `(${plan.frames.saved} saved by reuse, ${plan.frames.savedPct}%).` }),
      h('h4', { text: 'Contact sheet — moments to inspect before rendering' }),
      ...plan.contactSheet.map((m) => h('p', { class: 'hint', text:
        `${m.atSec}s (frame ${m.frame}) · ${m.piece} in ${m.variant} — ${m.why}` })),
    );
    status.textContent = saved
      ? 'Computed and saved on this device. Export gives the full JSON plan.'
      : 'Computed, but save NOT confirmed on this device — export the plan to keep it.';
    return plan;
  };

  const btn = (label: string, fn: () => void) => {
    const b = h('button', { type: 'button', text: label, style: 'min-height:48px;min-width:48px' });
    b.addEventListener('click', fn);
    return b;
  };

  const panel = h('details', { class: 'variant-cut-panel' },
    h('summary', { text: 'Variant Cut Desk — one cut, every variant, brief checked' }),
    h('p', { class: 'hint', text:
      'Name the factors that change (opening, size…), the scene pieces and ' +
      'what each piece depends on, and a brief of checkable lines. The desk ' +
      'expands every variant, keys each distinct piece so unchanged pieces ' +
      'are shared instead of redrawn, estimates frames drawn vs total, ' +
      'checks the brief line by line, and lists the contact-sheet moments ' +
      `to look at first. ${CUT_LIMIT} Local only; nothing is sent anywhere.` }),
    briefA.el, factorsA.el, piecesA.el,
    h('label', {}, 'Frames per second ', fpsInput),
    h('div', { class: 'row' },
      btn('Compute variants', () => { compute(); }),
      btn('Export JSON plan', () => {
        const plan = compute();
        if (!plan) return;
        const json = JSON.stringify(plan, null, 2);
        const filename = `anf-variant-cut-plan-${plan.exportedAt.slice(0, 10)}.json`;
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json;charset=utf-8' }));
        const link = h('a', { href: url, download: filename }) as HTMLAnchorElement;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        status.textContent = exportReceipt(json, filename);
        notify?.(status.textContent);
      })),
    out,
    status,
  );
  for (const a of [briefA, factorsA, piecesA])
    a.input.addEventListener('input', () => { persist(); });
  fpsInput.addEventListener('input', () => { persist(); });
  compute();
  return panel;
}
