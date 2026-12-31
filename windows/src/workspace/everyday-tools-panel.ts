import {h} from '../views/dom';
import {cleanLink} from '../../../shared/domain/clean-link';
import {cleanDictation} from '../../../shared/domain/filler-cleanup';
import {
  VPN_MANUAL_STEPS, parseVpnSelfReport, vpnStatusLines,
  type VpnSelfReport,
} from '../../../shared/domain/vpn-honesty';

// Everyday tools panel. Each section is labelled with what it really
// is: clean-link and dictation cleanup work in-app, locally and
// deterministically; the VPN section is a manual check, because this
// build has no signal that can see a VPN and will not pretend to.

const VPN_KEY = 'anf.vpnSelfReport.v1';

async function copyText(
  text: string, status: HTMLElement, selectTarget?: HTMLTextAreaElement,
) {
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = 'Copied.';
  } catch {
    if (selectTarget) {
      selectTarget.focus();
      selectTarget.select();
    }
    status.textContent =
      'Copy was blocked — the text is selected, copy it by hand.';
  }
}

function cleanLinkSection() {
  const input = h('input', {
    'aria-label': 'Link to clean', maxlength: 4000,
    placeholder: 'Paste a link…', style: 'width:100%',
  });
  const output = h('textarea', {
    'aria-label': 'Cleaned link', rows: 2, readonly: true,
    style: 'width:100%',
  });
  const status = h('p', {class: 'hint', role: 'status'});
  const clean = h('button', {type: 'button', text: 'Clean link', onclick: () => {
    const result = cleanLink(input.value);
    if (!result.ok) {
      output.value = '';
      copy.disabled = true;
      status.textContent = result.error;
      return;
    }
    output.value = result.cleaned;
    copy.disabled = !output.value;
    const removed = result.removed.length
      ? `Removed ${result.removed.length} tracking parameter` +
        `${result.removed.length === 1 ? '' : 's'}: ${result.removed.join(', ')}.`
      : 'No tracking parameters found — the link is unchanged.';
    const kept = result.kept.length
      ? ` Kept ${result.kept.join(', ')} (may make the page work).`
      : '';
    const assumed = result.assumedScheme
      ? ' https:// was assumed for the bare domain.' : '';
    status.textContent = removed + kept + assumed;
  }});
  const copy = h('button', {type: 'button', text: 'Copy cleaned link', disabled: true,
    onclick: () => {
      if (!output.value) {
        status.textContent = 'Clean a link first — nothing to copy yet.';
        return;
      }
      void copyText(output.value, status, output);
    }});
  input.addEventListener('input', () => {
    output.value = '';
    copy.disabled = true;
    status.textContent = 'Link changed — clean again for a current preview.';
  });
  return h('section', {},
    h('h3', {text: 'Clean link — works in-app, local only'}),
    h('p', {class: 'hint', text:
      'Strips known tracking parameters (utm_…, fbclid, gclid and ' +
      'friends) and keeps everything else, naming both lists. Nothing ' +
      'is fetched or sent; short links are not expanded, because that ' +
      'would need a network request.'}),
    input,
    h('div', {class: 'row'}, clean, copy),
    output,
    status);
}

function dictationSection() {
  const input = h('textarea', {
    'aria-label': 'Dictated text to clean', rows: 4, maxlength: 20000,
    placeholder: 'Paste dictated text…', style: 'width:100%',
  });
  const output = h('textarea', {
    'aria-label': 'Cleaned text', rows: 4, readonly: true,
    style: 'width:100%',
  });
  const status = h('p', {class: 'hint', role: 'status'});
  const toggles = {
    fillers: h('input', {type: 'checkbox', 'aria-label': 'Remove um and uh'}),
    like: h('input', {type: 'checkbox',
      'aria-label': 'Remove discourse like'}),
    youKnow: h('input', {type: 'checkbox',
      'aria-label': 'Remove discourse you know'}),
    repeats: h('input', {type: 'checkbox',
      'aria-label': 'Remove repeated words'}),
  };
  toggles.fillers.checked = true;
  toggles.like.checked = true;
  toggles.repeats.checked = true;
  function invalidate(message: string) {
    undo.disabled = true;
    output.value = '';
    copy.disabled = true;
    status.textContent = message;
  }
  const undo = h('button', {type: 'button', text: 'Undo cleanup',
    disabled: true, onclick: () => {
      if (undo.disabled) return;
      // The input was never replaced by the preview. Discard it only;
      // never write older text back over an edit.
      invalidate('Preview discarded. Current text kept.');
    }});
  const clean = h('button', {type: 'button', text: 'Clean dictation',
    onclick: () => {
      if (!input.value.trim()) {
        invalidate('Paste some dictated text first.');
        return;
      }
      const result = cleanDictation(input.value, {
        fillers: toggles.fillers.checked,
        like: toggles.like.checked,
        youKnow: toggles.youKnow.checked,
        repeats: toggles.repeats.checked,
      });
      undo.disabled = false;
      output.value = result.cleaned;
      copy.disabled = !output.value;
      const c = result.counts;
      status.textContent = result.total === 0
        ? 'Nothing to remove — the text is already clean by these rules.'
        : `Removed ${result.total}: ${c.fillers} filler, ${c.like} like, ` +
          `${c.youKnow} you-know, ${c.repeats} repeat. ` +
          'Original kept above; Undo discards the preview.';
    }});
  const copy = h('button', {type: 'button', text: 'Copy cleaned text', disabled: true,
    onclick: () => {
      if (!output.value) {
        status.textContent = 'Clean some text first — nothing to copy yet.';
        return;
      }
      void copyText(output.value, status, output);
    }});
  input.addEventListener('input', () => invalidate('Text changed — clean again for a current preview.'));
  for (const box of Object.values(toggles)) {
    box.addEventListener('change', () => invalidate('Rules changed — clean again for a current preview.'));
  }
  const label = (box: HTMLInputElement, text: string) =>
    h('label', {}, box, ' ' + text);
  return h('section', {},
    h('h3', {text: 'Dictation cleanup — works in-app, offline rules'}),
    h('p', {class: 'hint', text:
      'Deterministic rules, no model: removes um/uh, comma-bounded ' +
      '“like” (never “I like it”), and immediate repeats (“the the”). ' +
      'Before and after stay side by side, with Undo.'}),
    input,
    h('div', {class: 'row'},
      label(toggles.fillers, 'um / uh'),
      label(toggles.like, '“like”'),
      label(toggles.youKnow, '“you know”'),
      label(toggles.repeats, 'repeats')),
    h('div', {class: 'row'}, clean, copy, undo),
    output,
    status);
}

function vpnSection() {
  const lines = h('div', {role: 'status'});
  let selfReport: VpnSelfReport | null = null;
  try { selfReport = parseVpnSelfReport(localStorage.getItem(VPN_KEY)); }
  catch { selfReport = null; }
  const render = () => {
    const connection = (navigator as Navigator & {
      connection?: {effectiveType?: string};
    }).connection;
    lines.replaceChildren(...vpnStatusLines({
      online: typeof navigator.onLine === 'boolean'
        ? navigator.onLine : null,
      effectiveType: connection?.effectiveType ?? '',
      selfReport,
      now: Date.now(),
    }).map((line) => h('p', {class: 'hint', text: line})));
  };
  const record = (state: 'on' | 'off') => {
    selfReport = {state, at: Date.now()};
    try { localStorage.setItem(VPN_KEY, JSON.stringify(selfReport)); }
    catch { /* shown for this session even if storage is blocked */ }
    render();
  };
  window.addEventListener('online', render);
  window.addEventListener('offline', render);
  render();
  return h('section', {},
    h('h3', {text: 'VPN status — manual check, not detected'}),
    h('p', {class: 'hint', text:
      'AnF cannot see your VPN from inside this build, so it will not ' +
      'claim to. What it can really see is below; the VPN itself is ' +
      'checked by hand:'}),
    h('ol', {}, ...VPN_MANUAL_STEPS.map((step) => h('li', {text: step}))),
    lines,
    h('div', {class: 'row'},
      h('button', {type: 'button', text: 'I checked — VPN is on',
        onclick: () => record('on')}),
      h('button', {type: 'button', text: 'I checked — VPN is off',
        onclick: () => record('off')})));
}

export function createEverydayToolsPanel() {
  return h('details', {class: 'everyday-tools-panel'},
    h('summary', {text: 'EVERYDAY TOOLS — clean link, dictation, VPN check'}),
    cleanLinkSection(),
    dictationSection(),
    vpnSection());
}
