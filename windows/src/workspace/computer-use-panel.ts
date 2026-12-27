import { invoke } from '@tauri-apps/api/core';
import { h } from '../views/dom';
import {
  ComputerUseExecutor, receiptLine, speedLine,
  type CuAction, type CuBackend,
} from './computer-use';
import { runAllJourneys } from './computer-use-fixtures';

// Computer-use panel: the hands lane. Grant an app, then click/type/key/
// scroll/navigate in it — every action receipted, send/delete/purchase
// paused for review, your input always wins, Esc twice or "stop" halts.
// Native backend is Windows SendInput/UIA-focus via Rust; on Android the
// Desk accessibility service does gestures where the user enabled it;
// anywhere else the receipt says plainly that nothing happened.

const nativeBackend: CuBackend = {
  name: 'native',
  async perform(action: CuAction, opts?: { approved?: boolean }): Promise<string> {
    return invoke<string>('computer_use_perform', {
      app: action.app, kind: action.kind, label: action.label,
      x: action.x ?? null, y: action.y ?? null, toX: action.toX ?? null, toY: action.toY ?? null, button: action.button ?? 'left',
      text: action.text ?? null, keys: action.keys ?? [],
      dx: action.dx ?? 0, dy: action.dy ?? 0, target: action.target ?? null,
      granted: true, // executor already checked the grant list; Rust re-checks risk
      approved: opts?.approved === true,
    });
  },
};

let escTarget: { executor: ComputerUseExecutor; status: HTMLElement } | null = null;
let escWired = false;

export function createComputerUsePanel(
  capture: (md: string) => Promise<unknown>,
  notify: (msg: string) => void,
) {
  const executor = new ComputerUseExecutor(nativeBackend);
  const status = h('p', { class: 'hint', role: 'status',
    text: 'Grant an app first — no grant, no action. Send, permanent delete and purchase always pause for your review. Esc twice or "stop" halts everything.' });
  const appName = h('input', { 'aria-label': 'App to grant', maxlength: 80,
    placeholder: 'App name, e.g. Calendar', style: 'width:100%' });
  const grantBox = h('input', { type: 'checkbox', 'aria-label': 'Grant this app' });
  const xIn = h('input', { 'aria-label': 'X coordinate', type: 'number', value: '100', style: 'width:90px' });
  const yIn = h('input', { 'aria-label': 'Y coordinate', type: 'number', value: '100', style: 'width:90px' });
  const labelIn = h('input', { 'aria-label': 'Target label', maxlength: 120,
    placeholder: 'What is there? e.g. Save button', style: 'width:100%' });
  const textIn = h('input', { 'aria-label': 'Text to type', maxlength: 500,
    placeholder: 'Text to type', style: 'width:100%' });
  const stopIn = h('input', { 'aria-label': 'Say stop', maxlength: 80,
    placeholder: 'Type/say "stop" to halt', style: 'width:100%' });
  const out = h('pre', { class: 'computer-use-receipts', 'aria-label': 'Action receipts',
    style: 'white-space:pre-wrap;max-height:320px;overflow:auto' });

  const show = (lines: string[]) => { out.textContent = lines.join('\n'); };
  const app = () => appName.value.trim();

  grantBox.addEventListener('change', () => {
    if (!app()) { status.textContent = 'Name the app first, then grant it.'; grantBox.checked = false; return; }
    executor.setGrant({ app: app(), granted: grantBox.checked });
    if (!grantBox.checked) void invoke('computer_use_revoke', { app: app() }).catch(() => {});
    status.textContent = grantBox.checked
      ? `"${app()}" granted. Actions below act in it; every one is receipted.`
      : `"${app()}" grant removed — nothing will act in it.`;
  });
  // The user's own input always wins.
  for (const el of [appName, labelIn, textIn]) {
    el.addEventListener('keydown', () => executor.userInput());
  }
  escTarget = { executor, status };
  if (!escWired) {
    escWired = true;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && escTarget?.executor.handleEscape()) {
        escTarget.status.textContent = 'Stopped (Esc twice).';
      }
    });
  }

  async function act(action: CuAction) {
    executor.resume(); // this tap is the user directing the next action
    const r = await executor.perform(action);
    show(executor.receipts.map(receiptLine));
    status.textContent = r.status === 'done' ? r.detail
      : r.status === 'paused-review'
        ? `${r.detail} Review it, then tap Approve + run if you mean it.`
        : r.detail;
    if (r.status === 'paused-review') pending = action;
  }
  let pending: CuAction | null = null;

  const btn = (text: string, fn: () => void) =>
    h('button', { type: 'button', onclick: fn, text });

  const panel = h('section', { class: 'workspace-panel computer-use-panel',
      'aria-label': 'Computer use' },
    h('h3', { text: 'Computer use — hands in your apps' }),
    h('p', { class: 'hint', text: 'Synthetic fixture journeys below prove the click-paths locally (calendar move, mail draft with subject correction and no send, text colour, timeline drag-reorder, file attach/download/save-as with pauses, measured 2048-style loop). Real apps act only where you grant them; Windows uses SendInput, Android uses the Desk accessibility service you enable in Settings. Device behaviour is unverified until you run it there.' }),
    status,
    appName,
    h('label', {}, grantBox, ' Grant this app (per-app; remove any time)'),
    labelIn,
    h('div', { class: 'row' }, xIn, yIn,
      btn('Click there', () => void act({ kind: 'click', app: app(), label: labelIn.value || 'Click target', x: Number(xIn.value), y: Number(yIn.value) })),
      btn('Drag to 60, same row', () => void act({ kind: 'drag', app: app(), label: labelIn.value || 'Drag target', x: Number(xIn.value), y: Number(yIn.value), toX: 60, toY: Number(yIn.value) })),
      btn('Scroll down', () => void act({ kind: 'scroll', app: app(), label: labelIn.value || 'Scroll', dy: -600 })),
      btn('Navigate to window', () => void act({ kind: 'navigate', app: app(), label: `Focus ${app()}`, target: app() })),
    ),
    textIn,
    h('div', { class: 'row' },
      btn('Type it', () => void act({ kind: 'type', app: app(), label: labelIn.value || 'Text field', text: textIn.value })),
      btn('Press Enter', () => void act({ kind: 'key', app: app(), label: 'Enter key', keys: ['Enter'] })),
      btn('Undo (Ctrl+Z)', () => { executor.resume(); void executor.undo().then(() => show(executor.receipts.map(receiptLine))); }),
    ),
    h('div', { class: 'row' },
      btn('Approve + run paused step', () => {
        if (!pending) { status.textContent = 'Nothing is paused for review.'; return; }
        const a = pending; pending = null; executor.resume();
        // Native risky actions still need the Rust-side approval flag; the
        // executor approval here is per-action and never sticky.
        void executor.perform(a, { approved: true }).then((r) => {
          show(executor.receipts.map(receiptLine));
          status.textContent = r.detail;
        });
      }),
      btn('Stop', () => { executor.stop('Stop button'); void invoke('computer_use_revoke', { app: '' }).catch(() => {}); status.textContent = 'Stopped; native session grants revoked.'; }),
      btn('Reset stop', () => { executor.reset(); status.textContent = 'Ready again — grants unchanged.'; }),
    ),
    stopIn,
    btn('Apply voice/text command', () => {
      if (executor.handleVoice(stopIn.value)) status.textContent = 'Stopped (voice/text stop).';
      else status.textContent = 'Not a stop command — nothing changed.';
    }),
    btn('Run acceptance journeys (synthetic)', () => {
      status.textContent = 'Running journeys on local fixture surfaces…';
      void runAllJourneys().then(async (journeys) => {
        const lines: string[] = [];
        for (const j of journeys) {
          lines.push(`## ${j.title}`, `Outcome: ${j.outcome}`);
          if (j.speed) lines.push(`Speed: ${speedLine(j.speed)}`);
          lines.push(...j.receipts.map(receiptLine), '');
        }
        show(lines);
        status.textContent = 'Journeys done — receipts below. No mail sent, nothing left this install.';
        await capture(`# Computer-use acceptance journeys\n\n${lines.join('\n')}`);
        notify('Computer-use journeys saved to today\'s log');
      }).catch((e: unknown) => {
        status.textContent = `Journeys failed: ${e instanceof Error ? e.message : String(e)}`;
      });
    }),
    out,
  );
  return panel;
}
