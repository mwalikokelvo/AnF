/**
 * Three-pile triage panel (dashboard): Needs you / Worth a look / Low.
 * Real by default: piles come from the user's local notes passed in by
 * the dashboard, plus anything the user types here. Example items sit
 * behind an explicit toggle under an example-data banner and are never
 * mixed into the real piles. Sources are never deleted or archived; a
 * draft only saves to today's log after an explicit confirm. AI
 * summaries are not connected in this panel, so no quota is claimed —
 * the one-line summaries are local rules, labelled as such.
 */
import { h } from '../views/dom';
import { EXAMPLE_BANNER, scanPileItems, type LocalNotesLoad } from './local-notes';
import {
  EXAMPLE_PILE_ITEMS, PILE_LABELS, confirmAction, movePile, redactPileSecrets,
  proposeAction, sortPiles, type ActionProposal, type Pile, type PileItem, type SortedItem,
} from './pile-triage';

const PILES: Pile[] = ['needs-you', 'worth-a-look', 'low'];

export function createPileTriagePanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
  loadLocalNotes: () => Promise<LocalNotesLoad> = async () => [],
) {
  let noteItems: PileItem[] = [];
  let typedItems: PileItem[] = [];
  let example = false;
  let sorted: SortedItem[] = [];
  let proposal: ActionProposal | null = null;
  let seq = 0;
  const overrides = new Map<string, Pile>();
  let saving = false;
  let loadGeneration = 0;

  const banner = h('p', { role: 'status', class: 'pile-example-banner', hidden: true, text: EXAMPLE_BANNER });
  const status = h('p', { role: 'status', class: 'hint' });
  const board = h('div', { class: 'pile-board', 'aria-label': 'Three piles' });
  const draftOut = h('pre', { class: 'review-output', hidden: true });

  const kindSel = h('select', { class: 'review-input pile-kind', 'aria-label': 'Item kind' },
    h('option', { value: 'notification', text: 'Notification' }),
    h('option', { value: 'task', text: 'Task' }),
    h('option', { value: 'message', text: 'Message' }));
  const titleIn = h('input', { type: 'text', maxlength: 200, class: 'review-input',
    'aria-label': 'Add a local item', placeholder: 'Add a local item, e.g. “Can you decide today?”' });
  const exampleToggle = h('input', {
    type: 'checkbox', class: 'pile-example-toggle',
    'aria-label': 'Show example data (not connected)',
  });

  const currentItems = (): PileItem[] =>
    example ? [...EXAMPLE_PILE_ITEMS] : [...noteItems, ...typedItems];

  const resort = () => {
    sorted = PILES.flatMap((p) => sortPiles(currentItems())[p])
      .map((x) => (overrides.has(x.item.id) ? movePile(x, overrides.get(x.item.id)!) : x));
  };

  const render = () => {
    banner.hidden = !example;
    board.replaceChildren(...PILES.map((pile) => {
      const cards = sorted.filter((s) => s.pile === pile);
      return h('section', { class: 'pile-col', 'aria-label': PILE_LABELS[pile] },
        h('h3', { text: `${PILE_LABELS[pile]} (${cards.length}${example ? ' example' : ''})` }),
        ...(cards.length ? cards.map(card) : [h('p', { class: 'hint', text: example
          ? 'No example items here.'
          : 'Nothing here yet — load your local notes or type an item below.' })]));
    }));
    draftOut.hidden = !proposal;
    if (proposal) draftOut.textContent = `${proposal.status === 'confirmed' ? 'Confirmed' : 'Proposal only — nothing sent or saved yet'}:\n${proposal.draft}`;
  };

  const card = (s: SortedItem) => {
    const move = h('select', { class: 'pile-move', 'aria-label': `Move “${s.summary}” to another pile` },
      ...PILES.map((p) => h('option', { value: p, text: PILE_LABELS[p] })));
    move.value = s.pile;
    move.addEventListener('change', () => {
      proposal = null; // a draft for the old arrangement is stale
      overrides.set(s.item.id, move.value as Pile);
      sorted = sorted.map((x) => (x.item.id === s.item.id ? movePile(x, move.value as Pile) : x));
      status.textContent = 'Moved in this view only, for this session (not saved) — the source stays exactly where it was.';
      render();
    });
    return h('article', { class: 'pile-card' },
      h('p', { class: 'pile-summary', text: s.summary }),
      h('p', { class: 'hint', text: s.why }),
      h('p', { class: 'hint', text: `${s.item.kind} · ${redactPileSecrets(s.item.source)} · source kept, never deleted or archived` }),
      h('div', { class: 'row' },
        h('button', { text: 'Draft / next step', type: 'button', onclick: () => {
          if (saving) { status.textContent = 'A confirmed draft is still saving — wait for it to settle first.'; return; }
          proposal = proposeAction(s);
          status.textContent = 'Draft proposed. Confirm below to save it — proposing alone does nothing.';
          render();
        } }),
        move));
  };

  const loadBtn = h('button', { text: 'Load from my local notes', type: 'button', onclick: () => {
    if (example) { status.textContent = 'Example data is on — turn it off to load your real local notes.'; return; }
    const generation = ++loadGeneration;
    void loadLocalNotes().then((loaded) => {
      if (generation !== loadGeneration || example) return; // mode changed mid-load
      const notes = Array.isArray(loaded) ? loaded : loaded.notes;
      const totalNotes = Array.isArray(loaded) ? notes.length : loaded.totalNotes;
      const scan = scanPileItems(notes);
      proposal = null;
      noteItems = scan.items;
      resort();
      const coverage = [
        ...(totalNotes > notes.length ? [`only ${notes.length} of ${totalNotes} notes were passed in`] : []),
        ...(scan.truncated ? [`${scan.totalFound} items found, showing the ${noteItems.length} most urgent`] : []),
      ];
      const coverageNote = coverage.length ? ` Coverage incomplete: ${coverage.join('; ')}.` : '';
      status.textContent = noteItems.length
        ? `${noteItems.length} item(s) from ${notes.length} of your local note(s), sorted locally.${coverageNote} Nothing left this device.`
        : `No open tasks or waiting lines in ${notes.length} local note(s) scanned.${coverageNote} Piles stay empty; type an item below if you want one.`;
      render();
    }).catch((e) => { if (generation === loadGeneration && !example) status.textContent = `Could not load your local notes: ${String(e)} Piles were not replaced with example data.`; });
  } });

  const addBtn = h('button', { text: 'Add & sort locally', type: 'button', onclick: () => {
    const title = titleIn.value.trim();
    if (!title) { status.textContent = 'Type an item first.'; return; }
    if (example) { status.textContent = 'Example data is on — turn it off so your item is not mixed with examples.'; return; }
    titleIn.value = '';
    proposal = null;
    typedItems = [...typedItems,
      { id: `local-${++seq}`, kind: kindSel.value as PileItem['kind'], title, source: 'Typed here, this device only' }];
    resort();
    status.textContent = 'Sorted locally for this session only (typed items are not saved). Nothing left this device.';
    render();
  } });

  exampleToggle.addEventListener('change', () => {
    loadGeneration++; // invalidate any in-flight real-notes load
    example = exampleToggle.checked;
    proposal = null;
    resort();
    status.textContent = example
      ? 'Example data — not connected. These piles are made up; your real items return when you turn this off.'
      : 'Example data off. Your real local items are shown; nothing example remains.';
    render();
  });

  const confirmBtn = h('button', { text: 'Confirm draft & save to today’s log', type: 'button', onclick: () => {
    if (!proposal) { status.textContent = 'Propose a draft first — there is nothing to confirm.'; return; }
    if (example) { status.textContent = 'Example data — not connected. Example drafts are not saved to your log.'; return; }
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

  resort();
  render();
  status.textContent = 'Empty until you load your local notes or type an item. No example data is shown.';
  return h('details', { class: 'dashboard-task-drawer pile-panel' },
    h('summary', { text: 'Three piles — Needs you · Worth a look · Low' }),
    h('p', { class: 'hint', text: 'Your local notes and typed items, sorted by local rules with a one-line summary and why each is here. AI summaries are not connected in this panel, so no AI quota is claimed. Sources are never deleted or archived, and drafts do nothing until you confirm.' }),
    banner,
    h('label', { class: 'hint' }, exampleToggle, ' Show example data — not connected (off by default)'),
    h('div', { class: 'row' }, loadBtn),
    board,
    h('h3', { text: 'Add a local item' }), kindSel, titleIn, addBtn,
    h('h3', { text: 'Draft / action' }), draftOut,
    h('div', { class: 'row' }, confirmBtn),
    status);
}
