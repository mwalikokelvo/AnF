import {h} from '../views/dom';
import {invoke} from '@tauri-apps/api/core';
import {
  browserPrivacyReceipt, checklistProgress, emptyBrowserPrivacyState,
  loadBrowserPrivacyState, saveBrowserPrivacyState, togglesFor,
  settingsLink, diffScans,
  type BrowserId, type BrowserPrivacyState, type ToggleAction, type BrowserScan,
} from '../../../shared/domain/browser-privacy';

// Browser privacy journey, functioning: Scan reads your own Brave/LibreWolf
// profile on this machine (read-only) and marks each item detected
// hardened / needs-change / unknown with the exact pref evidence. Open
// settings jumps to the exact page in that browser. Apply flips one item
// per explicit tap with a timestamped backup + Undo. Re-scan shows the
// before/after diff. Nothing is sent anywhere; AnF never restarts a
// browser — verify session restore first, always.
const ACTION_LABEL: Record<ToggleAction, string> = {
  guard: 'Safety first',
  'switch-off': 'Switch off',
  'verify-off': 'Verify off',
  'keep-on': 'Keep on',
  choose: 'Your choice',
};
const ACTION_ORDER: ToggleAction[] = ['guard', 'switch-off', 'verify-off', 'keep-on', 'choose'];

export function createBrowserPrivacyPanel(
  capture: (markdown: string) => Promise<void>,
  notify: (text: string) => void,
) {
  let state: BrowserPrivacyState;
  try { state = loadBrowserPrivacyState(localStorage); }
  catch { state = emptyBrowserPrivacyState(); }
  let browser: BrowserId = 'brave';

  const status = h('p', {class: 'hint', role: 'status'});
  const list = h('div', {});
  const tabs = h('div', {class: 'row', 'aria-label': 'Browser'});
  let saveError = '';
  let scan: BrowserScan | null = null;
  let lastBackup = '';
  const profileInput = h('input', {type: 'text', placeholder: 'Profile folder path (optional — blank = standard location)', 'aria-label': 'Browser profile folder path', style: 'flex:1;min-height:44px'});
  const scanOut = h('div', {class: 'hint', role: 'status'});
  const detected = () => new Map((scan?.browser === browser ? scan.items : []).map((i) => [i.id, i]));
  let clearArmed = false;

  const persist = () => {
    try { saveBrowserPrivacyState(localStorage, state); saveError = ''; }
    catch { saveError = 'Could not save marks on this device (storage full or blocked). Marks are not saved. '; }
  };

  function render() {
    tabs.replaceChildren(...(['brave', 'librewolf'] as BrowserId[]).map((id) =>
      h('button', {
        type: 'button',
        'aria-pressed': String(browser === id),
        text: id === 'brave' ? 'Brave' : 'LibreWolf',
        onclick: () => { browser = id; render(); },
      })));
    const progress = checklistProgress(browser, state[browser]);
    status.textContent = saveError + progress.summary;
    list.replaceChildren();
    for (const action of ACTION_ORDER) {
      const items = togglesFor(browser).filter((t) => t.action === action);
      if (!items.length) continue;
      const box = h('fieldset', {}, h('legend', {text: ACTION_LABEL[action]}));
      for (const t of items) {
        const check = h('input', {
          type: 'checkbox',
          'aria-label': `Mark done: ${t.label}`,
          style: 'width:24px;height:24px;flex:none',
        });
        check.checked = state[browser].includes(t.id);
        check.addEventListener('change', () => {
          state[browser] = check.checked
            ? [...new Set([...state[browser], t.id])]
            : state[browser].filter((id) => id !== t.id);
          persist();
          status.textContent = saveError + checklistProgress(browser, state[browser]).summary;
        });
        box.append(h('label', {
          style: 'display:flex;gap:10px;align-items:flex-start;padding:10px 0;min-height:44px',
        }, check, h('span', {},
          h('strong', {text: t.label}),
          h('span', {text: ` — ${t.sends} `}),
          h('span', {text: `Set: ${t.hardened}. Where: ${t.where}.`}),
          t.tradeoff ? h('span', {text: ' Tradeoff: can break sites or lose a feature.'}) : null,
          ...itemActions(t.id),
        )));
      }
      list.append(box);
    }
  }

  function itemActions(id: string) {
    const out: HTMLElement[] = [];
    const d = detected().get(id);
    if (d) out.push(h('span', {text: ` Detected: ${d.status} — ${d.evidence}.`}));
    const link = settingsLink(id);
    if (link) out.push(h('button', {type: 'button', text: `Open ${link}`,
      onclick: () => { void invoke('browser_privacy_open', {browser, url: link})
        .then((m) => notify(String(m))).catch((e) => notify(String(e))); }}));
    if (!d && scan) out.push(h('span', {text: ' Manual item — no pref detection; flip it in the browser.'}));
    const guardId = browser === 'brave' ? 'brave-session-restore' : 'librewolf-session-restore';
    const guardOk = detected().get(guardId)?.status === 'hardened' || state[browser].includes(guardId);
    if (d?.applyable && !guardOk) out.push(h('span', {text: ' Apply locked until session restore is verified — bookmark all tabs (Ctrl+Shift+D) first.'}));
    if (d?.applyable && guardOk) {
      let armed = false;
      const btn = h('button', {type: 'button', text: 'Apply hardened value'});
      btn.addEventListener('click', () => {
        if (!armed) { armed = true; btn.textContent = 'Tap again to apply (backup first)'; return; }
        void invoke<{backup: string; receipt: string}>('browser_privacy_apply',
          {browser, id, profilePath: profileInput.value || null})
          .then((r) => { lastBackup = r.backup; notify(r.receipt); void runScan(); })
          .catch((e) => notify(String(e)));
      });
      out.push(btn);
    }
    return out;
  }
  async function runScan() {
    try {
      const next = await invoke<BrowserScan>('browser_privacy_scan',
        {browser, profilePath: profileInput.value || null});
      const lines = diffScans(scan?.browser === browser ? scan : null, next);
      scan = next;
      // Detected-hardened items check themselves; needs-change unchecks.
      for (const item of next.items) {
        if (item.status === 'hardened' && !state[browser].includes(item.id)) state[browser].push(item.id);
        if (item.status === 'needs-change') state[browser] = state[browser].filter((x) => x !== item.id);
      }
      persist();
      scanOut.replaceChildren(
        h('p', {text: `Scanned ${next.profile}. ${next.note}`}),
        ...lines.map((l) => h('p', {text: l})));
      render();
    } catch (e) { scanOut.replaceChildren(h('p', {text: String(e)})); }
  }
  const scanButton = h('button', {type: 'button', text: 'Scan my profile (local, read-only)',
    onclick: () => { void runScan(); }});
  const undoButton = h('button', {type: 'button', text: 'Undo last Apply',
    onclick: () => {
      if (!lastBackup) { notify('Nothing applied this session to undo.'); return; }
      void invoke('browser_privacy_undo', {backupPath: lastBackup})
        .then((m) => { notify(String(m)); lastBackup = ''; void runScan(); })
        .catch((e) => notify(String(e)));
    }});
  const receiptButton = h('button', {
    type: 'button', text: 'Save receipt to today’s log',
    onclick: () => {
      const md = browserPrivacyReceipt(state, new Date().toLocaleDateString('en-CA'));
      void capture(md)
        .then(() => notify('Browser privacy receipt saved to today’s log.'))
        .catch((e) => notify(String(e)));
    },
  });
  const resetButton = h('button', {
    type: 'button', text: 'Clear all marks',
    onclick: () => {
      if (!clearArmed) { clearArmed = true; resetButton.textContent = 'Tap again to clear all marks'; return; }
      clearArmed = false; resetButton.textContent = 'Clear all marks';
      state = emptyBrowserPrivacyState(); persist(); render();
    },
  });

  render();
  return h('article', {class: 'capture-card', 'aria-label': 'Browser privacy checklist'},
    h('h3', {text: 'Browser privacy — Brave & LibreWolf'}),
    h('p', {class: 'hint', text:
      'Scan reads your own browser profile on this machine and shows what is ' +
      'actually on or off, with evidence. Open settings jumps to the exact ' +
      'page. Apply flips one item per tap, backup first, Undo restores. ' +
      'Nothing is sent anywhere. Verify session restore before any restart.'}),
    tabs,
    h('div', {class: 'row'}, profileInput, scanButton, undoButton),
    scanOut, status, list,
    h('div', {class: 'row'}, receiptButton, resetButton),
  );
}
