import { h } from '../views/dom';
import {
  addAgent, attachDiff, board, createSession, deleteSession,
  delegationReceipt, loadState, removeAgent, saveState, sessionDiff,
  setIncluded, setPinned, STATUSES, testAgent, transitionSession,
  type ControlRoomState, type GroupKey, type SessionStatus,
  type Transport,
} from '../../../shared/domain/control-room';

// Agent control room panel: session board (needs attention / working /
// pinned / idle & done), ACP agent registry with initialize-handshake
// test, unified-diff review with included/pending, delegation receipt
// export. State persists in localStorage on this device. The mock
// agent is labelled mock; stdio agents cannot run in the webview and
// their test says so (manual), HTTP agents get a real handshake POST.
const GROUPS: [GroupKey, string][] = [
  ['needs_attention', 'Needs attention'],
  ['working', 'Working'],
  ['pinned', 'Pinned'],
  ['idle_done', 'Idle & done'],
];

export function createControlRoomPanel(
  capture: (md: string) => Promise<void>, notify: (text: string) => void,
) {
  let state: ControlRoomState = loadState(localStorage);
  let selected: string | null = null;
  const out = h('p', { class: 'hint', role: 'status' });
  const boardBox = h('div', { class: 'control-room-board' });
  const agentsBox = h('div', { class: 'control-room-agents' });
  const diffBox = h('div', { class: 'control-room-diff' });

  const persist = () => {
    try { saveState(localStorage, state); }
    catch (e) { notify(`Control room could not save: ${String(e)}`); }
  };
  const run = async (fn: () => void | Promise<void>) => {
    try { await fn(); persist(); render(); }
    catch (e) { out.textContent = `Failed: ${String(e).replace(/^Error: /, '')}`; }
  };
  const btn = (label: string, fn: () => void | Promise<void>) => {
    const b = h('button', { type: 'button', text: label });
    b.addEventListener('click', () => void run(fn));
    return b;
  };
  const field = (label: string, placeholder: string, multiline = false) => {
    const input = multiline
      ? h('textarea', { rows: 5, placeholder })
      : h('input', { type: 'text', placeholder, autocomplete: 'off' });
    const id = `cr-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`;
    input.id = id;
    const wrap = h('div', {}, h('label', { for: id, text: label }), input);
    return [wrap, input] as const;
  };
  const select = (label: string, options: [string, string][]) => {
    const input = h('select', {},
      ...options.map(([v, t]) => h('option', { value: v, text: t })));
    const id = `cr-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`;
    input.id = id;
    const wrap = h('div', {}, h('label', { for: id, text: label }), input);
    return [wrap, input] as const;
  };
  const download = (name: string, text: string, type: string) => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    h('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };

  function renderDiff() {
    diffBox.replaceChildren();
    if (!selected) {
      diffBox.append(h('p', { class: 'hint',
        text: 'Select a session (Review diff / receipt) first.' }));
      return;
    }
    const diff = sessionDiff(state, selected);
    if (!diff.files.length) {
      diffBox.append(h('p', { class: 'hint', text: 'No diff attached yet.' }));
      return;
    }
    const included = new Set(diff.included);
    const inc = diff.files.filter((f) => included.has(f.path));
    diffBox.append(h('p', { class: 'hint', text:
      `${inc.length}/${diff.files.length} files included · ` +
      `+${inc.reduce((n, f) => n + f.additions, 0)}/` +
      `-${inc.reduce((n, f) => n + f.deletions, 0)} in included files ` +
      `(totals +${diff.additions}/-${diff.deletions})` }));
    for (const f of diff.files) {
      const toggle = h('input', { type: 'checkbox' });
      toggle.checked = included.has(f.path);
      toggle.setAttribute('aria-label', `Include ${f.path}`);
      toggle.addEventListener('change', () => void run(() => {
        const next = new Set(sessionDiff(state, selected!).included);
        if (toggle.checked) next.add(f.path); else next.delete(f.path);
        setIncluded(state, selected!, [...next]);
        out.textContent = `${f.path} ${toggle.checked
          ? 'included' : 'pending (excluded)'} — saved`;
      }));
      const pre = h('pre', { class: 'hint', text:
        f.lines.map((l) =>
          (l.kind === 'add' ? '+ ' : l.kind === 'del' ? '- ' :
           l.kind === 'hunk' ? '' : '  ') + l.text).join('\n') +
        (f.truncated ? '\n… (lines truncated in view; counts are full)' : '') });
      pre.style.whiteSpace = 'pre-wrap';
      pre.style.overflowWrap = 'anywhere';
      diffBox.append(h('details', {},
        h('summary', {}, toggle, h('span', { text:
          ` ${f.path}  +${f.additions}/-${f.deletions}` +
          (f.binary ? ' · binary' : '') +
          (included.has(f.path) ? '' : ' · pending') })),
        pre));
    }
  }

  function render() {
    const groups = board(state);
    boardBox.replaceChildren();
    for (const [key, label] of GROUPS) {
      const items = groups[key];
      boardBox.append(h('h4', { text: `${label} (${items.length})` }));
      if (!items.length) {
        boardBox.append(h('p', { class: 'hint', text: 'Nothing here.' }));
      }
      for (const s of items) {
        const [statusWrap, statusSel] = select(`Move ${s.title} to`,
          STATUSES.map((v) => [v, v.replace('_', ' ')] as [string, string]));
        statusSel.value = s.status;
        boardBox.append(h('article', { class: 'card' },
          h('p', {}, h('strong', { text: s.title }),
            h('span', { class: 'hint', text:
              ` · ${s.status.replace('_', ' ')}` +
              (s.pinned ? ' · pinned' : '') +
              (s.agent ? ` · ${s.agent}` : '') })),
          ...(s.task ? [h('p', { class: 'hint', text: s.task })] : []),
          ...(s.evidence
            ? [h('p', { class: 'hint', text: `Evidence: ${s.evidence}` })]
            : []),
          h('div', { class: 'row' }, statusWrap,
            btn('Move', () => {
              const r = transitionSession(
                state, s.id, statusSel.value as SessionStatus);
              out.textContent = `${s.title} → ${r.status} (saved)`;
            }),
            btn(s.pinned ? 'Unpin' : 'Pin', () => {
              setPinned(state, s.id, !s.pinned);
            }),
            btn('Review diff / receipt', () => {
              selected = s.id;
              out.textContent = `Selected: ${s.title}`;
            }),
            btn('Delete', () => {
              deleteSession(state, s.id);
              if (selected === s.id) selected = null;
            }))));
      }
    }
    agentsBox.replaceChildren();
    if (!state.agents.length) {
      agentsBox.append(h('p', { class: 'hint',
        text: 'No agents registered yet.' }));
    }
    for (const a of state.agents) {
      const last = a.lastTest
        ? ` · last test ${a.lastTest.ok ? 'passed' : 'FAILED'} — ` +
          a.lastTest.detail
        : ' · never tested';
      agentsBox.append(h('div', { class: 'row' },
        h('span', { class: 'hint', text:
          `${a.name} · ${a.transport}` +
          (a.transport === 'mock'
            ? ' (mock — synthetic, not a real agent)'
            : ` · ${a.target}`) + last }),
        btn('Test connection', async () => {
          const v = await testAgent(state, a.id);
          out.textContent = `${a.name}: ${v.detail} (${v.ms} ms)`;
        }),
        btn('Remove', () => {
          removeAgent(state, a.id);
          out.textContent = `Removed ${a.name}`;
        })));
    }
    renderDiff();
  }

  const [titleWrap, titleIn] = field('New session title', 'Fix the flaky test');
  const [agentWrap, agentIn] = field('Agent', 'who is doing it');
  const [taskWrap, taskIn] = field('Task', 'what was delegated');
  const [statusWrap, statusIn] = select('Start as',
    STATUSES.map((v) => [v, v.replace('_', ' ')] as [string, string]));
  statusIn.value = 'working';
  const [nameWrap, nameIn] = field('Agent name', 'my-acp-agent');
  const [transportWrap, transportIn] = select('Transport', [
    ['stdio', 'stdio command (manual test in this app)'],
    ['http', 'HTTP endpoint'],
    ['mock', 'mock (synthetic, labelled)'],
  ]);
  const [targetWrap, targetIn] = field('Command or endpoint',
    'my-agent --acp   or   http://127.0.0.1:7777/acp');
  const [diffWrap, diffIn] = field('Unified diff for selected session',
    'paste git diff output', true);

  const panel = h('details', { class: 'control-room-panel' },
    h('summary', { text: 'Agent control room' }),
    h('p', { class: 'hint', text:
      'Sessions persist on this device with a real status history. ' +
      'Registry test sends one ACP initialize handshake: HTTP agents ' +
      'get a real POST (blocked endpoints fail honestly), the mock ' +
      'answers in-process and is labelled mock, stdio commands cannot ' +
      'run inside this app and their test is labelled manual. ' +
      'Registering does not run tasks.' }),
    out,
    h('h3', { text: 'Sessions' }), boardBox,
    titleWrap, agentWrap, taskWrap, statusWrap,
    btn('Add session', () => {
      const s = createSession(state, {
        title: titleIn.value, agent: agentIn.value, task: taskIn.value,
        status: statusIn.value as SessionStatus,
      });
      titleIn.value = ''; taskIn.value = '';
      selected = s.id;
      out.textContent = `Session added: ${s.title} (${s.status})`;
    }),
    h('h3', { text: 'ACP agent registry (settings)' }), agentsBox,
    nameWrap, transportWrap, targetWrap,
    btn('Add agent', () => {
      const a = addAgent(state, {
        name: nameIn.value, transport: transportIn.value as Transport,
        target: targetIn.value,
      });
      nameIn.value = ''; targetIn.value = '';
      out.textContent = `Registered ${a.name} (${a.transport}` +
        `${a.transport === 'mock' ? ', mock' : ''}) — test it to verify.`;
    }),
    h('h3', { text: 'Session diff' }), diffWrap,
    btn('Attach diff to selected session', () => {
      if (!selected) { out.textContent = 'Select a session first.'; return; }
      attachDiff(state, selected, diffIn.value);
      out.textContent = 'Diff attached and parsed.';
    }),
    diffBox,
    h('h3', { text: 'Delegation receipt' }),
    btn('Export receipt (.md)', () => {
      if (!selected) { out.textContent = 'Select a session first.'; return; }
      download('delegation-receipt.md',
        delegationReceipt(state, selected).markdown, 'text/markdown');
      out.textContent = 'Receipt exported.';
    }),
    btn('Export receipt (.json)', () => {
      if (!selected) { out.textContent = 'Select a session first.'; return; }
      download('delegation-receipt.json', JSON.stringify(
        delegationReceipt(state, selected).data, null, 2),
        'application/json');
      out.textContent = 'Receipt exported.';
    }),
    btn("Save receipt to today's log", async () => {
      if (!selected) { out.textContent = 'Select a session first.'; return; }
      await capture('\n\n' + delegationReceipt(state, selected).markdown);
      out.textContent = "Receipt saved to today's log.";
    }));
  render();
  return panel;
}
