/**
 * Three-pile triage panel (dashboard): Needs you / Worth a look / Low.
 * Synthetic local demo items plus anything the user types here.
 * Sources are never deleted or archived; a draft only saves to today's
 * log after an explicit confirm; AI quota exhaustion shows as paused.
 */
import { h } from '../views/dom';
import {
  AiSummaryQuota, PILE_LABELS, SYNTHETIC_PILE_ITEMS, confirmAction, movePile,
  proposeAction, redactPileSecrets, sortPiles, type ActionProposal, type Pile, type PileItem, type SortedItem,
} from './pile-triage';

const PILES: Pile[] = ['needs-you', 'worth-a-look', 'low'];

export function createPileTriagePanel(save: (md: string) => Promise<void>, notify: (t: string) => void) {
  const quota = new AiSummaryQuota(3);
  let items: PileItem[] = [...SYNTHETIC_PILE_ITEMS];
  let sorted: SortedItem[] = PILES.flatMap((p) => sortPiles(items)[p]);
  let proposal: ActionProposal | null = null;
  let seq = 0;
  const overrides = new Map<string, Pile>();
  let saving = false;
  let saved = false;
  let generation = 0;
  let panel: HTMLDetailsElement | null = null;
  const visible = (node: HTMLElement) => node.isConnected && !node.closest('[hidden],[inert],[aria-hidden="true"]') && node.getClientRects().length > 0 && (!node.checkVisibility || node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}));
  const live = () => !!panel?.open && visible(panel);
  const clearProposal = () => { proposal = null; saved = false; };

  const banner = h('p', { role: 'status', class: 'pile-quota' });
  const status = h('p', { role: 'status', class: 'hint' });
  const board = h('div', { class: 'pile-board', 'aria-label': 'Three piles' });
  const draftOut = h('pre', { class: 'review-output', hidden: true });

  const kindSel = h('select', { class: 'review-input pile-kind', 'aria-label': 'Item kind' },
    h('option', { value: 'notification', text: 'Notification' }),
    h('option', { value: 'task', text: 'Task' }),
    h('option', { value: 'message', text: 'Message' }));
  const titleIn = h('input', { type: 'text', maxlength: 200, class: 'review-input',
    'aria-label': 'Add a local item', placeholder: 'Add a local item, e.g. “Can you decide today?”' });

  const render = () => {
    generation++;
    banner.textContent = quota.banner();
    banner.dataset.state = quota.state;
    board.replaceChildren(...PILES.map((pile) => {
      const cards = sorted.filter((s) => s.pile === pile);
      return h('section', { class: 'pile-col', 'aria-label': PILE_LABELS[pile] },
        h('h3', { text: `${PILE_LABELS[pile]} (${cards.length})` }),
        ...(cards.length ? cards.map(card) : [h('p', { class: 'hint', text: 'Nothing here.' })]));
    }));
    draftOut.hidden = !proposal;
    draftOut.textContent = proposal ? `${saving ? 'Confirmed — saving' : saved ? 'Saved to today’s log' : 'Proposal only — nothing sent or saved yet'}:\n${proposal.draft}` : '';
    confirmBtn.disabled = saving || !proposal || proposal.status !== 'proposed';
  };

  const card = (s: SortedItem) => {
    const shown = generation;
    const active = () => live() && generation === shown && board.contains(row) && visible(row);
    const move = h('select', { class: 'pile-move', 'aria-label': `Move “${redactPileSecrets(s.summary)}” to another pile` },
      ...PILES.map((p) => h('option', { value: p, text: PILE_LABELS[p] })));
    move.value = s.pile;
    move.addEventListener('change', () => {
      if (!active()) return;
      clearProposal();
      overrides.set(s.item.id, move.value as Pile);
      sorted = sorted.map((x) => (x.item.id === s.item.id ? movePile(x, move.value as Pile) : x));
      status.textContent = 'Moved in this view only — the source stays exactly where it was.';
      render();
    });
    const row = h('article', { class: 'pile-card' },
      h('p', { class: 'pile-summary', text: s.summary }),
      h('p', { class: 'hint', text: s.why }),
      h('p', { class: 'hint', text: `${s.item.kind} · ${redactPileSecrets(s.item.source)} · source kept, never deleted or archived` }),
      h('div', { class: 'row' },
        h('button', { text: 'Draft / next step', type: 'button', onclick: () => {
          if (!active()) return;
          if (saving) { status.textContent = 'A confirmed draft is still saving — wait for it to settle first.'; return; }
          proposal = proposeAction(s); saved = false;
          status.textContent = 'Draft proposed. Confirm below to save it — proposing alone does nothing.';
          render();
        } }),
        move));
    return row;
  };

  const addBtn = h('button', { text: 'Add & sort locally', type: 'button', onclick: () => {
    if (!live()) return;
    const title = redactPileSecrets(titleIn.value.trim());
    if (!title) { status.textContent = 'Type an item first.'; return; }
    titleIn.value = '';
    clearProposal();
    const item: PileItem = { id: `local-${++seq}`, kind: kindSel.value as PileItem['kind'], title, source: 'Typed here, this device only', unread: true };
    items = [...items, item];
    sorted = PILES.flatMap((p) => sortPiles(items)[p])
      .map((x) => (overrides.has(x.item.id) ? movePile(x, overrides.get(x.item.id)!) : x));
    status.textContent = 'Sorted locally. Nothing left this device.';
    render();
  } });

  const aiBtn = h('button', { text: 'Simulate one summary slot', type: 'button', onclick: () => {
    if (!live()) return;
    const r = quota.spend();
    status.textContent = r.ok
      ? 'Demo counter advanced — no AI request or summary was made.'
      : 'Paused: no AI summary was made up. Local summaries above still work.';
    render();
  } });
  const resetBtn = h('button', { text: 'Reset demo counter', type: 'button', onclick: () => { if (!live()) return; quota.reset(); status.textContent = quota.banner(); render(); } });

  const confirmBtn = h('button', { text: 'Confirm draft & save to today’s log', type: 'button', disabled: true, onclick: () => {
    if (!live() || !visible(confirmBtn) || !proposal || saving || proposal.status !== 'proposed') return;
    try {
      const proposed = proposal;
      const inFlight = confirmAction(proposed, true);
      proposal = inFlight;
      saving = true;
      const md = `\n\n## Pile triage (confirmed)\n- ${redactPileSecrets(inFlight.draft)}\n- Source kept: never deleted or archived.\n`;
      status.textContent = 'Confirmed and saving. The source item was not deleted or archived.';
      // A detached/closed panel cannot start a queued adapter write.
      void Promise.resolve().then(async () => {
        if (!live() || proposal !== inFlight) { if (proposal === inFlight) proposal = null; return; }
        await save(md);
        if (proposal === inFlight) saved = true;
        if (live() && proposal === inFlight) {
          status.textContent = 'Confirmed draft saved to today’s log. Source untouched.';
          notify(status.textContent);
        }
      }).catch(() => {
        if (proposal === inFlight) proposal = proposed;
        if (live()) status.textContent = 'Save failed. Check the proposal and confirm again.';
      }).finally(() => { saving = false; if (live()) render(); });
    } catch {
      status.textContent = 'Draft could not be confirmed.';
    }
    render();
  } });

  render();
  panel = h('details', { class: 'dashboard-task-drawer pile-panel' },
    h('summary', { text: 'Three piles — Needs you · Worth a look · Low' }),
    h('p', { class: 'hint', text: 'Local notifications, tasks and messages sorted with a one-line summary and why each is here. Demo items are synthetic; type your own below. Sources are never deleted or archived, drafts do nothing until you confirm, and the demo count simulates a paused quota, not real AI availability. Common credential shapes are omitted; do not enter credentials.' }),
    banner,
    h('div', { class: 'row' }, aiBtn, resetBtn),
    board,
    h('h3', { text: 'Add a local item' }), kindSel, titleIn, addBtn,
    h('h3', { text: 'Draft / action' }), draftOut,
    h('div', { class: 'row' }, confirmBtn),
    status);
  titleIn.addEventListener('input', () => { if (proposal && !saving) { clearProposal(); render(); } });
  panel.addEventListener('toggle', () => {
    if (!panel?.open) { clearProposal(); draftOut.textContent = ''; draftOut.hidden = true; confirmBtn.disabled = true; }
    else render();
  });
  return panel;
}
