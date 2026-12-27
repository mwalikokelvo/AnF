import {h} from '../views/dom';
import {
  browserPrivacyReceipt, checklistProgress, emptyBrowserPrivacyState,
  loadBrowserPrivacyState, saveBrowserPrivacyState, togglesFor,
  type BrowserId, type BrowserPrivacyState, type ToggleAction,
} from '../../../shared/domain/browser-privacy';

// Browser privacy journey: pick Brave or LibreWolf, work the list in the
// browser itself, mark each item here. AnF never reads or writes a real
// browser profile and never restarts a browser. Marks persist on this
// device only; the receipt can be captured into today's log on tap.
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
        )));
      }
      list.append(box);
    }
  }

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
      'Work the list in the browser, mark each item here. AnF never reads or ' +
      'changes a browser profile, and never restarts your browser — verify ' +
      'session restore before any restart. Marks stay on this device.'}),
    tabs, status, list,
    h('div', {class: 'row'}, receiptButton, resetButton),
  );
}
