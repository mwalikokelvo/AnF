import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { h } from '../views/dom';
import {
  ComputerUseExecutor, actionPayloadKey, parseGrants, receiptLine, serializeGrants, speedLine,
  type CuAction, type CuBackend,
} from './computer-use';
import { runAllJourneys } from './computer-use-fixtures';

// Computer-use panel: the hands lane. Grant an app, then click/type/key/
// scroll/navigate in it — every action receipted. The fences live in the
// native side, not here: Windows keeps a HUD-approved grant record bound
// to the granted app's foreground process and re-verifies it (grant
// generation included) before every SendInput; Android keeps the grant
// list natively, bound to the granted package in the foreground, and
// every authority change (grant, auto-approve on, one-shot approval of
// an exact payload) needs a native Android confirmation dialog — the
// brain token alone can only revoke/disable or act under an existing
// grant. Send/permanent-
// delete/purchase, risky keys/typing and unrecognised clicks pause for
// review (HUD card on Windows showing coordinates/text/keys/target).
// Your own input pauses (global watcher on Windows); only the Resume
// button clears that. Esc twice or Stop halts and revokes native grants.

interface AndroidBridge {
  computerUseGrant(token: string, pkg: string): string;
  computerUseRevoke(token: string, pkg: string): string;
  computerUseSetAutoApprove(token: string, enabled: boolean): string;
  computerUseApprove(token: string, pkg: string, kind: string, label: string,
    x: number, y: number, toX: number, toY: number, dx: number, dy: number,
    text: string, keysCsv: string, target: string): string;
  computerUse(token: string, pkg: string, kind: string, label: string,
    x: number, y: number, toX: number, toY: number, dx: number, dy: number,
    text: string, keysCsv: string, target: string): string;
}

const androidBridge = (): AndroidBridge | null => {
  const b = (window as unknown as { AnFAndroid?: Partial<AndroidBridge> }).AnFAndroid;
  return b && typeof b.computerUse === 'function' ? b as AndroidBridge : null;
};
const brainToken = (): string =>
  String((window as unknown as { __anfBrainToken?: unknown }).__anfBrainToken ?? '');
const inTauri = (): boolean => '__TAURI_INTERNALS__' in window;

type Platform = 'windows' | 'android' | 'unavailable';
const platform = (): Platform =>
  androidBridge() ? 'android' : inTauri() ? 'windows' : 'unavailable';

const GRANTS_KEY = 'anf-computer-use-grants';

function makeBackend(plat: Platform): CuBackend {
  if (plat === 'android') {
    return {
      name: 'android-desk',
      async perform(action: CuAction, opts?: { approvedFor?: string }): Promise<string> {
        const bridge = androidBridge();
        if (!bridge) throw new Error('Android Desk bridge unavailable; nothing happened');
        // One-shot native approval for this exact payload: Android
        // shows its own confirmation dialog with the full action and
        // stores a SHA-256 of package/kind/label/coords/text/keys/
        // target bound to the current grant generation; the perform
        // below must hash to the same value or it is denied.
        if (opts?.approvedFor) {
          if (opts.approvedFor !== actionPayloadKey(action)) {
            throw new Error('approval does not match this exact action; nothing happened');
          }
          const ok = bridge.computerUseApprove(brainToken(), action.app, action.kind,
            action.label, action.x ?? 0, action.y ?? 0, action.toX ?? 0, action.toY ?? 0,
            action.dx ?? 0, action.dy ?? 0, action.text ?? '',
            (action.keys ?? []).join(','), action.target ?? '');
          if (/nothing happened|not authorised|denied|refused/.test(ok)) throw new Error(ok);
        }
        const detail = bridge.computerUse(brainToken(), action.app, action.kind,
          action.label, action.x ?? 0, action.y ?? 0, action.toX ?? 0, action.toY ?? 0,
          action.dx ?? 0, action.dy ?? 0, action.text ?? '',
          (action.keys ?? []).join(','), action.target ?? '');
        if (/nothing happened|not authorised|refused|unavailable/.test(detail)) {
          throw new Error(detail);
        }
        return detail;
      },
    };
  }
  return {
    name: 'native',
    async perform(action: CuAction): Promise<string> {
      // No granted/approved flags: Rust derives both from its stored
      // grant record (generation re-checked at dispatch) and its own
      // HUD approval of the exact payload. Nothing here can fake it.
      return invoke<string>('computer_use_perform', {
        app: action.app, kind: action.kind, label: action.label,
        x: action.x ?? null, y: action.y ?? null,
        toX: action.toX ?? null, toY: action.toY ?? null,
        button: action.button ?? 'left',
        text: action.text ?? null, keys: action.keys ?? [],
        dx: action.dx ?? 0, dy: action.dy ?? 0, target: action.target ?? null,
      });
    },
  };
}

let escTarget: { executor: ComputerUseExecutor; halt: () => void } | null = null;
let escWired = false;

export function createComputerUsePanel(
  capture: (md: string) => Promise<unknown>,
  notify: (msg: string) => void,
) {
  const plat = platform();
  const executor = new ComputerUseExecutor(makeBackend(plat));
  // Grants persist in this install; the native record is the fence.
  for (const g of parseGrants(localStorage.getItem(GRANTS_KEY))) executor.setGrant(g);
  const persistGrants = () => {
    try { localStorage.setItem(GRANTS_KEY, serializeGrants(executor.grantList())); }
    catch { /* storage full/blocked: native record still fences */ }
  };

  const status = h('p', { class: 'hint', role: 'status', text: '' });
  const appName = h('input', { 'aria-label': 'App to grant', maxlength: 120,
    placeholder: plat === 'android'
      ? 'App package, e.g. com.example.mail'
      : 'App name, e.g. Calendar', style: 'width:100%' });
  const grantBox = h('input', { type: 'checkbox', 'aria-label': 'Grant this app' });
  const autoBox = h('input', { type: 'checkbox',
    'aria-label': 'Auto-approve unrecognised clicks this session' });
  const xIn = h('input', { 'aria-label': 'X coordinate', type: 'number', value: '100', style: 'width:90px' });
  const yIn = h('input', { 'aria-label': 'Y coordinate', type: 'number', value: '100', style: 'width:90px' });
  const labelIn = h('input', { 'aria-label': 'Target label', maxlength: 120,
    placeholder: 'What is there? e.g. Save button', style: 'width:100%' });
  const textIn = h('input', { 'aria-label': 'Text to type', maxlength: 500,
    placeholder: 'Text to type', style: 'width:100%' });
  const stopIn = h('input', { 'aria-label': 'Type stop', maxlength: 80,
    placeholder: 'Type "stop" to halt', style: 'width:100%' });
  const out = h('pre', { class: 'computer-use-receipts', 'aria-label': 'Action receipts',
    style: 'white-space:pre-wrap;max-height:320px;overflow:auto' });

  const show = (lines: string[]) => { out.textContent = lines.join('\n'); };
  const app = () => appName.value.trim();
  let grantedApp = '';

  const setStatus = () => {
    status.textContent = plat === 'unavailable'
      ? 'Computer use is unavailable here: it needs the installed Windows app (SendInput) or Android with the Desk accessibility service. Synthetic journeys below still run.'
      : 'Grant an app first — no native grant, no action. Actions act only while the granted app is in the foreground (verified natively before each one). Send, permanent delete, purchase, risky keys/typing and unrecognised clicks pause for review. Your input pauses; Resume clears that. Esc twice or Stop halts and revokes grants.';
  };
  setStatus();

  // Restore the first persisted grant into the form (native record is
  // re-checked on the first action; re-granting is a no-op there).
  const restored = executor.grantList().find((g) => g.granted);
  if (restored) {
    appName.value = restored.app;
    grantBox.checked = true;
    grantedApp = restored.app;
  }

  async function nativeGrant(name: string): Promise<string> {
    if (plat === 'android') {
      const bridge = androidBridge();
      if (!bridge) throw new Error('Android Desk bridge unavailable');
      const detail = bridge.computerUseGrant(brainToken(), name);
      if (/nothing happened|not authorised|denied/.test(detail)) throw new Error(detail);
      return detail;
    }
    return invoke<string>('computer_use_grant', { app: name });
  }
  async function nativeRevoke(name: string): Promise<void> {
    if (plat === 'android') androidBridge()?.computerUseRevoke(brainToken(), name);
    else await invoke('computer_use_revoke', { app: name }).catch(() => {});
  }

  grantBox.addEventListener('change', () => {
    void (async () => {
      if (!app()) { status.textContent = 'Name the app first, then grant it.'; grantBox.checked = false; return; }
      if (plat === 'unavailable') {
        status.textContent = 'Computer use is unavailable here; nothing granted.';
        grantBox.checked = false;
        return;
      }
      if (grantBox.checked) {
        try {
          const detail = await nativeGrant(app());
          executor.setGrant({ app: app(), granted: true });
          grantedApp = app();
          persistGrants();
          status.textContent = detail;
        } catch (e) {
          grantBox.checked = false;
          status.textContent = e instanceof Error ? e.message : String(e);
        }
      } else {
        executor.setGrant({ app: app(), granted: false });
        if (grantedApp === app()) grantedApp = '';
        persistGrants();
        await nativeRevoke(app());
        status.textContent = `"${app()}" grant removed — nothing will act in it.`;
      }
    })();
  });

  // Renaming the app moves the grant with it; no orphan native grant.
  appName.addEventListener('change', () => {
    const next = app();
    if (grantedApp && next && next !== grantedApp) {
      const old = grantedApp;
      executor.renameGrant(old, next);
      grantedApp = next;
      persistGrants();
      void nativeRevoke(old)
        .then(() => nativeGrant(next))
        .then((detail) => { status.textContent = `Grant moved: ${detail}`; })
        .catch((e: unknown) => {
          grantBox.checked = false;
          executor.setGrant({ app: next, granted: false });
          persistGrants();
          status.textContent = e instanceof Error ? e.message : String(e);
        });
    }
  });

  autoBox.addEventListener('change', () => {
    void (async () => {
      try {
        if (plat === 'android') {
          const bridge = androidBridge();
          if (!bridge) throw new Error('Android Desk bridge unavailable');
          const detail = bridge.computerUseSetAutoApprove(brainToken(), autoBox.checked);
          if (/not authorised|denied|nothing happened/.test(detail)) throw new Error(detail);
          status.textContent = detail;
        } else if (plat === 'windows') {
          await invoke<boolean>('computer_use_set_auto_approve', { enabled: autoBox.checked });
          status.textContent = autoBox.checked
            ? 'Auto-approve unrecognised clicks on for this session. Risky steps still ask.'
            : 'Auto-approve unrecognised clicks off.';
        } else {
          throw new Error('Computer use is unavailable here.');
        }
        executor.autoApproveUnknown = autoBox.checked;
      } catch (e) {
        autoBox.checked = false;
        executor.autoApproveUnknown = false;
        status.textContent = e instanceof Error ? e.message : String(e);
      }
    })();
  });

  // Directing from this panel is not a takeover; input in other apps
  // is (global watcher on Windows). A user-input pause clears only via
  // the Resume button.
  // One halt path for Esc twice, Stop and text stop: stop the
  // executor, clear local grants, and actually invoke the native
  // revoke (Android bridge revoke-all / Windows computer_use_stop) —
  // the status line only claims revocation after that call is made.
  const haltAndRevoke = (reason: string) => {
    executor.stop(reason);
    grantBox.checked = false;
    for (const g of executor.grantList()) executor.setGrant({ ...g, granted: false });
    grantedApp = '';
    persistGrants();
    if (plat === 'android') androidBridge()?.computerUseRevoke(brainToken(), '');
    else if (plat === 'windows') void invoke('computer_use_stop').catch(() => {});
    status.textContent = `Stopped (${reason}); native grants revoked. Grant again to restart.`;
  };
  escTarget = { executor, halt: () => haltAndRevoke('Esc twice') };
  if (!escWired) {
    escWired = true;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && escTarget?.executor.handleEscape()) {
        escTarget.halt();
      }
    });
  }
  if (plat === 'windows') {
    // Global watcher events from Rust: real input anywhere pauses,
    // Esc twice anywhere stops and revokes.
    void listen('computer-use://user-input', () => {
      executor.userInput();
      status.textContent = 'Paused: your input — you have control. Tap Resume to continue.';
    }).catch(() => {});
    void listen('computer-use://stopped', () => {
      executor.stop('Esc twice');
      grantBox.checked = false;
      for (const g of executor.grantList()) executor.setGrant({ ...g, granted: false });
      grantedApp = '';
      persistGrants();
      status.textContent = 'Stopped (Esc twice). Native grants revoked; grant again to restart.';
    }).catch(() => {});
  }

  let pending: CuAction | null = null;
  async function act(action: CuAction) {
    // Never auto-resume: a user-input pause stands until Resume.
    const r = await executor.perform(action);
    show(executor.receipts.map(receiptLine));
    status.textContent = r.status === 'paused-review'
      ? `${r.detail} Review it, then tap Approve + run if you mean it.`
      : r.detail;
    if (r.status === 'paused-review') pending = action;
  }

  const btn = (text: string, fn: () => void) =>
    h('button', { type: 'button', onclick: fn, text });

  const panel = h('section', { class: 'workspace-panel computer-use-panel',
      'aria-label': 'Computer use' },
    h('h3', { text: 'Computer use — hands in your apps' }),
    h('p', { class: 'hint', text: plat === 'android'
      ? 'Android: actions use the Desk accessibility service you enable in Settings, bound to the granted package in the foreground. Granting, auto-approve and approving a risky step each need the native Android confirmation dialog — the panel alone cannot grant itself authority. Key chords and pointer move are unavailable on Android; Undo is unavailable there. Device behaviour is unverified until you run it there.'
      : 'Windows: actions use SendInput, bound to the granted app in the foreground (verified before every action). Synthetic fixture journeys below prove the click-paths locally. Device behaviour is unverified until you run it there.' }),
    status,
    appName,
    h('label', {}, grantBox, plat === 'android'
      ? ' Grant this package (per-app; remove any time)'
      : ' Grant this app (per-app; remove any time)'),
    h('label', {}, autoBox,
      ' Auto-approve unrecognised clicks this session (default off; risky steps still ask)'),
    labelIn,
    h('div', { class: 'row' }, xIn, yIn,
      btn('Click there', () => void act({ kind: 'click', app: app(), label: labelIn.value || 'Click target', x: Number(xIn.value), y: Number(yIn.value) })),
      btn('Drag to 60, same row', () => void act({ kind: 'drag', app: app(), label: labelIn.value || 'Drag target', x: Number(xIn.value), y: Number(yIn.value), toX: 60, toY: Number(yIn.value) })),
      btn('Scroll down', () => void act({ kind: 'scroll', app: app(), label: labelIn.value || 'Scroll', dy: -600 })),
      btn(plat === 'android' ? 'Open granted package' : 'Navigate to window',
        () => void act({ kind: 'navigate', app: app(), label: `Focus ${app()}`, target: app() })),
    ),
    textIn,
    h('div', { class: 'row' },
      btn('Type it', () => void act({ kind: 'type', app: app(), label: labelIn.value || 'Text field', text: textIn.value })),
      btn('Press Enter', () => void act({ kind: 'key', app: app(), label: 'Enter key', keys: ['Enter'] })),
      btn('Undo (Ctrl+Z)', () => {
        void executor.undo().then((r) => {
          show(executor.receipts.map(receiptLine));
          status.textContent = r.detail;
        });
      }),
    ),
    h('div', { class: 'row' },
      btn('Approve + run paused step', () => {
        if (!pending) { status.textContent = 'Nothing is paused for review.'; return; }
        if (executor.userPaused) {
          status.textContent = 'Paused by your input — tap Resume first, then approve.';
          return;
        }
        const a = pending; pending = null;
        void executor.perform(a, { approvedFor: actionPayloadKey(a) }).then((r) => {
          show(executor.receipts.map(receiptLine));
          status.textContent = r.detail;
        });
      }),
      btn('Resume', () => {
        executor.resumeFromUserPause();
        if (plat === 'windows') void invoke('computer_use_resume').catch(() => {});
        status.textContent = 'Resumed.';
      }),
      btn('Stop', () => haltAndRevoke('Stop button')),
      btn('Reset stop', () => {
        executor.reset();
        if (plat === 'windows') void invoke('computer_use_reset').catch(() => {});
        status.textContent = 'Ready again — grants revoked by a stop stay revoked until re-granted.';
      }),
    ),
    stopIn,
    btn('Apply text stop', () => {
      if (executor.handleStopText(stopIn.value)) {
        haltAndRevoke('text stop');
      } else status.textContent = 'Not a stop command — nothing changed.';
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
  if (plat === 'unavailable') {
    // Honest gate: controls that cannot act are disabled, not erroring.
    panel.querySelectorAll('input, button').forEach((el) => {
      const label = el.textContent ?? '';
      if (!label.includes('acceptance journeys')) {
        (el as HTMLInputElement | HTMLButtonElement).disabled = true;
      }
    });
  }
  return panel;
}
