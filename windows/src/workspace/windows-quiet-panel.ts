import {h} from '../views/dom';
import {
  QUIET_CHECKS, auditOwnApp, loadQuietState, quietProgress,
  renderQuietText, saveQuietState,
  type QuietMark, type QuietState,
} from '../../../shared/domain/windows-quiet';

// Windows Quiet panel on Home: guided checklist for the settings that
// nag, watch, and linger. AnF flips nothing itself — each row gives
// the exact Settings path and a copyable deep link; the user flips
// the toggle and marks it. Marks live in localStorage on this device.
export function createWindowsQuietPanel(
  capture?: (md: string) => void,
  notify?: (msg: string) => void,
) {
  let state: QuietState = {};
  try { state = loadQuietState(localStorage); } catch { state = {}; }

  const status = h('p', {class: 'hint', role: 'status'});
  const list = h('div', {class: 'windows-quiet-list'});
  const preview = h('pre', {hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});

  const refresh = () => {
    const p = quietProgress(state);
    status.textContent =
      `${p.done}/${p.total} done · ${p.skipped} skipped · ${p.unknown} not checked. ` +
      (p.remainingOff.length
        ? `Still on (recommended off): ${p.remainingOff.length}. `
        : 'Every recommended-off toggle is marked done — re-check after Windows updates. ') +
      'AnF changes no Windows setting itself and runs no debloat script.';
    preview.textContent = renderQuietText(state);
  };

  const persist = () => {
    try { saveQuietState(localStorage, state); }
    catch { status.textContent = 'Could not save marks on this device (storage full or blocked).'; }
    refresh();
  };

  for (const check of QUIET_CHECKS) {
    const select = h('select', {'aria-label': `${check.title} status`},
      h('option', {value: 'unknown', text: 'Not checked'}),
      h('option', {value: 'done', text: 'Done'}),
      h('option', {value: 'skipped', text: 'Skipped'}));
    select.value = state[check.id] ?? 'unknown';
    select.addEventListener('change', () => {
      state[check.id] = select.value as QuietMark;
      persist();
    });
    const copy = check.deepLink
      ? h('button', {type: 'button', text: 'Copy settings link',
          onclick: () => {
            const link = check.deepLink!;
            if (!navigator.clipboard) { notify?.(link); return; }
            void navigator.clipboard.writeText(link)
              .then(() => notify?.(`Copied ${link} — paste it in the Run box (Win+R) or Edge address bar.`))
              .catch(() => notify?.(link));
          }})
      : null;
    list.append(h('article', {class: 'capture-card windows-quiet-card'},
      h('h4', {text: check.title}),
      h('p', {class: 'hint', text: check.path.join(' → ')}),
      h('p', {text: check.effect}),
      h('p', {class: 'hint', text: `Honest floor: ${check.floor}`}),
      h('div', {class: 'row'}, select, copy),
    ));
  }

  const own = auditOwnApp('AnF', {
    recommendations: false, telemetry: false, backgroundAfterClose: false,
  });

  const root = h('article', {class: 'capture-card windows-quiet-panel'},
    h('h3', {text: 'Windows Quiet'}),
    h('p', {class: 'hint',
      text: 'Turn off what nags, watches, and lingers: Start recommendations, ' +
        'optional diagnostic data, and Edge running after close — plus the ' +
        'neighbouring toggles on the same Settings pages, each labelled by source.'}),
    status,
    list,
    h('p', {class: 'hint',
      text: own.length
        ? `AnF self-audit: ${own.join('; ')}`
        : 'AnF self-audit: no recommendations, no telemetry, nothing running after close.'}),
    h('div', {class: 'row'},
      h('button', {type: 'button', text: 'Show checklist text',
        onclick: () => { preview.hidden = !preview.hidden; refresh(); }}),
      capture
        ? h('button', {type: 'button', text: 'Save checklist to today’s log',
            onclick: () => {
              capture('## Windows Quiet\n\n' + renderQuietText(state));
              notify?.('Windows Quiet checklist saved to today’s log.');
            }})
        : null,
    ),
    preview,
  );
  refresh();
  return root;
}
