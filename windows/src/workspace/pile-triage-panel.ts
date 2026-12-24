/**
 * Three-pile triage panel (dashboard): Needs you / Worth a look / Low.
 * Synthetic local demo items plus anything the user types here.
 * Sources are never deleted or archived; a draft only saves to today's
 * log after an explicit confirm; AI quota exhaustion shows as paused.
 */
import { h } from '../views/dom';
import {
  AiSummaryQuota, PILE_LABELS, SYNTHETIC_PILE_ITEMS, confirmAction, movePile,
  proposeAction, sortPiles, type ActionProposal, type Pile, type PileItem, type SortedItem,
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
    banner.textContent = quota.banner();
    banner.dataset.state = quota.state;
    board.replaceChildren(...PILES.map((pile) => {
      const cards = sorted.filter((s) => s.pile === pile);
      return h('section', { class: 'pile-col', 'aria-label': PILE_LABELS[pile] },
        h('h3', { text: `${PILE_LABELS[pile]} (${cards.length})` }),
        ...(cards.length ? cards.map(card) : [h('p', { class: 'hint', text: 'Nothing here.' })]));
    }));
    draftOut.hidden = !proposal;
    if (proposal) draftOut.textContent = `${proposal.status === 'confirmed' ? 'Confirmed' : 'Proposal only — nothing sent or saved yet'}:\n${proposal.draft}`;
  };

  const card = (s: SortedItem) => {
    const move = h('select', { class: 'pile-move', 'aria-label': `Move “${s.item.title}” to another pile` },
      ...PILES.map((p) => h('option', { value: p, text: PILE_LABELS[p] })));
    move.value = s.pile;
    move.addEventListener('change', () => {
      overrides.set(s.item.id, move.value as Pile);
      sorted = sorted.map((x) => (x.item.id === s.item.id ? movePile(x, move.value as Pile) : x));
      status.textContent = 'Moved in this view only — the source stays exactly where it was.';
      render();
    });
    return h('article', { class: 'pile-card' },
      h('p', { class: 'pile-summary', text: s.summary }),
      h('p', { class: 'hint', text: s.why }),
      h('p', { class: 'hint', text: `${s.item.kind} · ${s.item.source} · source kept, never deleted or archived` }),
      h('div', { class: 'row' },
        h('button', { text: 'Draft / next step', type: 'button', onclick: () => {
          if (saving) { status.textContent = 'A confirmed draft is still saving — wait for it to settle first.'; return; }
          proposal = proposeAction(s);
          status.textContent = 'Draft proposed. Confirm below to save it — proposing alone does nothing.';
          render();
        } }),
        move));
  };

  const addBtn = h('button', { text: 'Add & sort locally', type: 'button', onclick: () => {
    const title = titleIn.value.trim();
    if (!title) { status.textContent = 'Type an item first.'; return; }
    titleIn.value = '';
    const item: PileItem = { id: `local-${++seq}`, kind: kindSel.value as PileItem['kind'], title, source: 'Typed here, this device only', unread: true };
    items = [...items, item];
    sorted = PILES.flatMap((p) => sortPiles(items)[p])
      .map((x) => (overrides.has(x.item.id) ? movePile(x, overrides.get(x.item.id)!) : x));
    status.textContent = 'Sorted locally. Nothing left this device.';
    render();
  } });

  const aiBtn = h('button', { text: 'Use one AI summary', type: 'button', onclick: () => {
    const r = quota.spend();
    status.textContent = r.ok
      ? 'AI summary slot used (local demo quota). The piles above are local either way.'
      : 'Paused: no AI summary was made up. Local summaries above still work.';
    render();
  } });
  const resetBtn = h('button', { text: 'Reset quota', type: 'button', onclick: () => { quota.reset(); status.textContent = quota.banner(); render(); } });

  const confirmBtn = h('button', { text: 'Confirm draft & save to today’s log', type: 'button', onclick: () => {
    if (!proposal) { status.textContent = 'Propose a draft first — there is nothing to confirm.'; return; }
    if (saving) { status.textContent = 'Already saving — wait for it to settle.'; return; }
    try {
      proposal = confirmAction(proposal, true);
      saving = true;
      const inFlight = proposal;
      const md = `\n\n## Pile triage (confirmed)\n- ${proposal.draft}\n- Source kept: never deleted or archived.\n`;
      const proposed = { ...proposal, status: 'proposed' as const };
      void save(md).then(() => notify('Confirmed draft saved to today’s log. Source untouched.'))
        .catch((e) => {
          // Roll back only the proposal that was saving, never a newer one.
          if (proposal === inFlight) proposal = proposed;
          status.textContent = `Save failed, draft back to proposal: ${String(e)}`;
        })
        .finally(() => { saving = false; render(); });
      status.textContent = 'Confirmed and saving. The source item was not deleted or archived.';
    } catch (e) { status.textContent = String(e).replace(/^Error: /, ''); }
    render();
  } });

  render();
  return h('details', { class: 'dashboard-task-drawer pile-panel' },
    h('summary', { text: 'Three piles — Needs you · Worth a look · Low' }),
    h('p', { class: 'hint', text: 'Local notifications, tasks and messages sorted with a one-line summary and why each is here. Demo items are synthetic; type your own below. Sources are never deleted or archived, drafts do nothing until you confirm, and an empty AI quota shows as paused while local sorting keeps working.' }),
    banner,
    h('div', { class: 'row' }, aiBtn, resetBtn),
    board,
    h('h3', { text: 'Add a local item' }), kindSel, titleIn, addBtn,
    h('h3', { text: 'Draft / action' }), draftOut,
    h('div', { class: 'row' }, confirmBtn),
    status);
}
