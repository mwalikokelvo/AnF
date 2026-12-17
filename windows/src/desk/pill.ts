// Desk pill overlay: reuses the shared desk contract (dry-run default,
// approval confirm, numbered badges, kill resets). Native snapshot/invoke
// go through Tauri commands on desktop and the Android bridge on phone;
// with neither, the pill says so plainly and acts on nothing.
import {
  DeskSession, type DeskControl, type DeskMode,
} from '../../../shared/domain/desk';

export interface DeskBackend {
  snapshot(): Promise<{ backend: string; available: boolean; note: string; controls: DeskControl[] }>;
  invoke(id: string, approve: boolean, c: DeskControl): Promise<string>;
}

export function nativeDeskBackend(): DeskBackend {
  const android = (globalThis as any).AnFAndroid;
  if (android?.deskSnapshot) {
    return {
      snapshot: async () => JSON.parse(android.deskSnapshot()),
      invoke: async (id, approve, c) =>
        android.deskInvoke(id, approve, c.name, c.role, c.windowId ?? '', c.bounds.x, c.bounds.y, c.bounds.w, c.bounds.h),
    };
  }
  return {
    snapshot: async () => {
      const { invoke } = await import('@tauri-apps/api/core');
      return invoke('desk_snapshot');
    },
    invoke: async (id, approve, c) => {
      const { invoke } = await import('@tauri-apps/api/core');
      return invoke('desk_invoke', {
        id, approve, name: c.name, role: c.role, windowId: c.windowId ?? '', x: c.bounds.x, y: c.bounds.y, w: c.bounds.w, h: c.bounds.h,
      });
    },
  };
}

const MODES: DeskMode[] = ['dry-run', 'guide', 'background', 'drive'];

export function mountDeskPill(root: HTMLElement, backend: DeskBackend = nativeDeskBackend()): DeskSession {
  const session = new DeskSession();
  let controls: DeskControl[] = [];
  root.innerHTML = `
    <section aria-label="Desk" style="font:13px system-ui;color:#f5f1e6;background:#123524;border:1px solid #c9a227;border-radius:18px;padding:10px 12px;max-width:420px">
      <div style="display:flex;gap:8px;align-items:center;justify-content:space-between">
        <strong>Desk</strong>
        <label>Mode <select data-desk="mode" aria-label="Desk mode">
          ${MODES.map((m) => `<option value="${m}">${m}</option>`).join('')}
        </select></label>
        <button data-desk="stop" type="button">Stop</button>
      </div>
      <p data-desk="note" role="status" aria-live="polite" style="margin:8px 0"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button data-desk="numbers" type="button">Show numbers</button>
        <button data-desk="plan" type="button">Plan first control</button>
        <button data-desk="approve" type="button" hidden>Approve</button>
        <button data-desk="deny" type="button" hidden>Deny</button>
      </div>
      <ol data-desk="badges" style="margin:8px 0 0;padding-left:20px"></ol>
    </section>`;
  const el = (name: string) => root.querySelector<HTMLElement>(`[data-desk="${name}"]`)!;
  const render = () => {
    const snap = session.snapshot();
    el('note').textContent = `${snap.mode} · ${snap.state} — ${snap.note}`;
    (el('mode') as HTMLSelectElement).value = snap.mode;
    el('approve').hidden = snap.state !== 'confirm';
    el('deny').hidden = snap.state !== 'confirm';
    el('badges').replaceChildren(...snap.badges.map((b) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button'; btn.dataset.badge = String(b.n);
      btn.textContent = `${b.n}. ${b.name}`;
      li.appendChild(btn);
      return li;
    }));
    el('badges').querySelectorAll<HTMLButtonElement>('[data-badge]').forEach((btn) => {
      btn.onclick = () => {
        const badge = session.selectBadge(Number(btn.dataset.badge));
        if (badge) {
          session.plan(`Use ${badge.name}`, controls, badge.name);
        }
        render();
      };
    });
  };
  const refresh = async () => {
    try {
      const snap = await backend.snapshot();
      controls = snap.controls;
      if (!snap.available) session.note = snap.note;
    } catch {
      controls = [];
      session.note = 'Desk backend unavailable here; nothing will be clicked.';
    }
    render();
  };
  (el('mode') as HTMLSelectElement).onchange = (event) => {
    const mode = (event.target as HTMLSelectElement).value as DeskMode;
    // Drive is an explicit enable, never a silent select.
    if (!session.setMode(mode, mode === 'drive' ? confirm('Drive moves your real pointer. Enable?') : false)) {
      session.note = 'Mode switch refused while busy or without enable.';
    }
    render();
  };
  el('numbers').onclick = async () => { await refresh(); session.showNumbers(controls); render(); };
  el('plan').onclick = async () => {
    await refresh();
    const first = controls.find((c) => c.name.trim());
    if (first) session.plan(`Use ${first.name}`, controls, first.name);
    render();
  };
  el('approve').onclick = async () => {
    const step = session.steps[0];
    const result = session.confirm(true);
    if (result.acted && step?.controlId) {
      const control = controls.find((c) => c.id === step.controlId);
      if (control) session.note = await backend.invoke(control.id, true, control).catch((e) => String(e));
    }
    render();
  };
  el('deny').onclick = () => { session.confirm(false); render(); };
  el('stop').onclick = () => { session.kill(); render(); };
  render();
  return session;
}
