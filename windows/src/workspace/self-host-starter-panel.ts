/**
 * Self-host starter panel (dashboard). Three services the user can
 * run on hardware they own, ticked only after each is actually
 * running outside AnF. Ticks persist in this install's local storage
 * only; AnF installs nothing and connects to no server.
 */
import { h } from '../views/dom';
import {
  HOST_SERVICES, SELF_HOST_LIMITS, hostProgress, hostReceipt,
  sanitizeHostState, setHostStatus, type HostState, type HostStatus,
} from './self-host-starter';

const STORAGE_KEY = 'anf-self-host-starter-v1';

/** Local calendar date, same convention as the daily log destination. */
function localDate(): string {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0')].join('-');
}

function loadState(): HostState {
  try {
    return sanitizeHostState(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return sanitizeHostState(null);
  }
}

export function createSelfHostStarterPanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  let state = loadState();
  const status = h('p', { role: 'status', class: 'hint' });
  const progress = h('p', { class: 'hint self-host-progress' });
  const out = h('pre', { class: 'review-output self-host-output', hidden: true });
  const boxes = new Map<string, HTMLInputElement>();
  const skipButtons = new Map<string, HTMLButtonElement>();

  const persist = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* ticks stay in memory */ }
  };

  const render = (note: string) => {
    const p = hostProgress(state);
    progress.textContent = `Done ${p.done}/${p.total} · skipped ${p.skipped} · pending ${p.pending}` +
      (p.next ? ` · next: ${p.next.name}` : ' · no pending services — keep updates and backups monthly');
    out.textContent = hostReceipt(state, localDate());
    out.hidden = false;
    status.textContent = note;
    for (const service of HOST_SERVICES) {
      const box = boxes.get(service.id);
      if (box) box.checked = state[service.id] === 'done';
      const skip = skipButtons.get(service.id);
      if (skip) skip.textContent = state[service.id] === 'skipped' ? 'Un-skip' : 'Skip for now';
    }
  };

  const apply = (id: string, next: HostStatus) => {
    const r = setHostStatus(state, id, next);
    state = r.state;
    persist();
    render(r.reason);
  };

  const serviceNodes = HOST_SERVICES.map((service, i) => {
    const box = h('input', {
      type: 'checkbox',
      'aria-label': `Done: ${service.name}`,
      onchange: () => apply(service.id, box.checked ? 'done' : 'pending'),
    }) as HTMLInputElement;
    boxes.set(service.id, box);
    const skip = h('button', {
      text: state[service.id] === 'skipped' ? 'Un-skip' : 'Skip for now',
      type: 'button',
      onclick: () => apply(service.id, state[service.id] === 'skipped' ? 'pending' : 'skipped'),
    }) as HTMLButtonElement;
    skipButtons.set(service.id, skip);
    return h('div', { class: 'self-host-service' },
      h('h3', {}, box, ` ${i + 1}. ${service.name}`),
      h('p', { class: 'hint', text: service.replaces }),
      h('p', { class: 'hint', text: service.does }),
      h('p', { class: 'hint', text: service.beforeYouStart }),
      h('p', { class: 'hint', text: service.limit }),
      skip);
  });

  const reset = h('button', { text: 'Reset all ticks', type: 'button', onclick: () => {
    state = sanitizeHostState(null);
    persist();
    render('Ticks reset. Nothing was uninstalled — only this checklist.');
  } });
  const saveBtn = h('button', { text: 'Save receipt to today’s log', type: 'button', onclick: () => {
    render('Receipt shown below.');
    void save('\n\n' + out.textContent).then(() => notify('Self-host starter receipt saved to today’s log.'))
      .catch((e) => { status.textContent = String(e); });
  } });

  const panel = h('details', { class: 'dashboard-task-drawer review-panel self-host-panel' },
    h('summary', { text: 'Self-host starter — your photos, DNS, and files on your own hardware' }),
    h('p', { class: 'hint self-host-limits', text: SELF_HOST_LIMITS }),
    progress,
    ...serviceNodes,
    h('div', { class: 'row' }, saveBtn, reset),
    status, out);
  render('Tick each service only after it is running and you have tested a restore or an undo.');
  return panel;
}
