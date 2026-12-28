/**
 * Local board & relational grid (AppFlowy-style, not connected to
 * AppFlowy). Kanban boards and table databases over cards the user
 * creates on this device, with zero cloud requirements. A fresh
 * install starts empty — no example cards are seeded as real work.
 * A stored card matching an older build's example is ambiguous (it
 * may have been edited and reverted), so it is preserved and
 * labelled, never automatically deleted; only the user deletes it.
 */
import { h } from '../views/dom';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';

export interface AppFlowyCard {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  tags: string[];
  dueDate?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AppFlowyDatabase {
  id: string;
  name: string;
  cards: AppFlowyCard[];
}

const STORAGE_KEY = 'anf-appflowy-board';

/** 'unreadable' is not fresh-empty: stored data exists (or may exist)
 * but could not be read/parsed, so writes stay blocked rather than
 * overwriting it. 'session-only' means no storage exists at all. */
export type BoardStorageState = 'ready' | 'unreadable' | 'session-only';

const emptyDb = (): AppFlowyDatabase => ({ id: 'appflowy-default', name: 'Project Workspace', cards: [] });

function isStoredCard(c: unknown): boolean {
  if (!c || typeof c !== 'object') return false;
  const card = c as Record<string, unknown>;
  // Unknown status/priority would hide a card from the kanban columns,
  // so unknown shapes are unreadable (preserved), never half-shown.
  return typeof card.id === 'string' && !!card.id && typeof card.title === 'string'
    && ['todo', 'in_progress', 'review', 'done'].includes(card.status as string)
    && ['low', 'medium', 'high', 'urgent'].includes(card.priority as string)
    && Array.isArray(card.tags) && card.tags.every((t) => typeof t === 'string')
    && (card.description === undefined || typeof card.description === 'string')
    && (card.dueDate === undefined || typeof card.dueDate === 'string')
    && (card.createdAt === undefined || (typeof card.createdAt === 'number' && Number.isFinite(card.createdAt)))
    && (card.updatedAt === undefined || (typeof card.updatedAt === 'number' && Number.isFinite(card.updatedAt)));
}

export class AppFlowyManager {
  private db: AppFlowyDatabase;
  private listeners: (() => void)[] = [];
  private state: BoardStorageState = 'ready';
  private error: string | null = null;
  /** Exact stored payload this manager last read/wrote. A different
   * payload at write time means another tab/manager saved first:
   * adopt theirs and refuse, rather than overwriting their cards. */
  private lastSeenRaw: string | null = null;

  constructor() {
    this.db = emptyDb();
    this.adopt(this.readStored());
  }

  get storageState(): BoardStorageState { return this.state; }
  get storageError(): string | null { return this.error; }

  private readStored(): { state: BoardStorageState; db: AppFlowyDatabase; error: string | null; raw: string | null } {
    let storage: Storage | undefined;
    try { storage = typeof localStorage === 'undefined' ? undefined : localStorage; }
    catch {
      return { state: 'unreadable', db: emptyDb(), raw: null, error: 'Saved board storage could not be accessed, so changes are blocked rather than overwriting it.' };
    }
    if (!storage) {
      return { state: 'session-only', db: emptyDb(), raw: null, error: 'Board storage is unavailable here; cards last only for this session and are not saved.' };
    }
    let raw: string | null;
    try { raw = storage.getItem(STORAGE_KEY); }
    catch {
      return { state: 'unreadable', db: emptyDb(), raw: null, error: 'Your saved board could not be read, so changes are blocked rather than overwriting it. Nothing was deleted.' };
    }
    if (raw === null) return { state: 'ready', db: emptyDb(), raw: null, error: null }; // fresh: empty, nothing seeded
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        && Array.isArray(parsed.cards) && parsed.cards.every(isStoredCard)) {
        // Preserve every stored card, including one matching an older
        // example: content alone cannot prove it was never
        // edited/moved and reverted. Such cards are labelled in the
        // UI/export; deletion is the user's explicit action.
        return { state: 'ready', db: parsed, raw, error: null };
      }
    } catch { /* corrupt: fall through to unreadable, never overwrite */ }
    return { state: 'unreadable', db: emptyDb(), raw, error: 'Your saved board could not be read (its stored data is damaged or in an unknown shape), so changes are blocked rather than overwriting it. Nothing was deleted.' };
  }

  private adopt(read: ReturnType<AppFlowyManager['readStored']>): void {
    this.state = read.state;
    this.db = read.db;
    this.error = read.error;
    this.lastSeenRaw = read.raw;
  }

  /** True when storage still holds what this manager last saw. On an
   * external change, adopt the stored board (or unreadable) and say
   * so — the pending mutation is refused, never written over theirs. */
  private storageUnchanged(): boolean {
    if (this.state === 'session-only') return true;
    let raw: string | null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch {
      this.state = 'unreadable';
      this.error = 'Your saved board could not be read, so changes are blocked rather than overwriting it. Nothing was deleted.';
      return false;
    }
    if (raw === this.lastSeenRaw) return true;
    const read = this.readStored();
    if (read.state !== 'ready') {
      // A failed adoption read is not an authoritative empty snapshot.
      // Keep the last known visible records and block further writes.
      this.state = 'unreadable';
      this.error = read.error;
      return false;
    }
    this.adopt(read);
    this.error = 'Your board changed elsewhere (another tab or window), so this change was not kept and the saved board is shown instead. Try again.';
    return false;
  }

  /** Re-read after a failed load. Adopts the stored board only when the
   * read now succeeds; a still-failing read leaves storage untouched. */
  retryLoad(): boolean {
    if (this.state !== 'unreadable') return true;
    const read = this.readStored();
    if (read.state !== 'ready') { this.error = read.error; return false; }
    this.adopt(read);
    return true;
  }

  private notifyListeners(): void {
    for (const l of this.listeners) {
      try { l(); } catch {}
    }
  }

  /** Persist the current board. False when storage refused or the saved
   * board was never successfully read: callers must not claim it saved,
   * and nothing is written over unread data. */
  save(): boolean {
    if (this.state !== 'ready' || !this.storageUnchanged()) { this.notifyListeners(); return false; }
    let ok = true;
    const raw = JSON.stringify(this.db);
    try {
      localStorage.setItem(STORAGE_KEY, raw);
      this.lastSeenRaw = raw;
    } catch { ok = false; }
    this.notifyListeners();
    return ok;
  }

  /** Commit a mutation already applied to this.db. On a refused write
   * the previous board is restored, so the visible state never claims
   * a change that reopening would undo. Session-only boards commit in
   * memory (storageError says they are not saved). */
  private commit(snapshot: AppFlowyDatabase): boolean {
    if (this.state === 'session-only') { this.notifyListeners(); return true; }
    // Hide the tentative mutation until the freshness check and write
    // succeed. A healthy conflicting read may adopt a newer snapshot.
    const candidate = this.db;
    this.db = snapshot;
    if (!this.storageUnchanged()) { this.notifyListeners(); return false; }
    let ok = true;
    const raw = JSON.stringify(candidate);
    try {
      localStorage.setItem(STORAGE_KEY, raw);
      this.lastSeenRaw = raw;
      this.db = candidate;
    } catch { ok = false; }
    if (!ok) {
      this.error = 'The board could not be saved on this device, so the change was not kept. Your previous board is unchanged.';
    } else if (this.state === 'ready') {
      this.error = null;
    }
    this.notifyListeners();
    return ok;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter(l => l !== fn);
    };
  }

  getCards(filterStatus?: TaskStatus): AppFlowyCard[] {
    return structuredClone(filterStatus ? this.db.cards.filter(c => c.status === filterStatus) : this.db.cards);
  }

  /** Throws when the saved board is unreadable or the write is refused;
   * the card is not kept in either case. */
  addCard(card: Omit<AppFlowyCard, 'id' | 'createdAt' | 'updatedAt'>): AppFlowyCard {
    if (!this.retryLoad()) throw new Error(this.error ?? 'Saved board could not be read; card not added.');
    if (!card.title?.trim()
      || !['todo', 'in_progress', 'review', 'done'].includes(card.status)
      || !['low', 'medium', 'high', 'urgent'].includes(card.priority)
      || !Array.isArray(card.tags) || !card.tags.every((t) => typeof t === 'string')) {
      throw new Error('Card needs a title and a known status/priority; it was not added.');
    }
    const snapshot = structuredClone(this.db);
    let id = '';
    do {
      const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
      id = 'card-' + Date.now() + '-' + rand;
    } while (this.db.cards.some((c) => c.id === id));
    const newCard: AppFlowyCard = {
      ...card,
      title: card.title.trim(),
      id,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    this.db.cards.push(newCard);
    if (!this.commit(snapshot)) throw new Error(this.error ?? 'Card could not be saved; it was not kept.');
    return structuredClone(newCard);
  }

  updateCard(id: string, updates: Partial<Omit<AppFlowyCard, 'id' | 'createdAt'>>): boolean {
    if (!this.retryLoad()) return false;
    const card = this.db.cards.find(c => c.id === id);
    if (!card) return false;
    if ((updates.status !== undefined && !['todo', 'in_progress', 'review', 'done'].includes(updates.status))
      || (updates.priority !== undefined && !['low', 'medium', 'high', 'urgent'].includes(updates.priority))
      || (updates.title !== undefined && !updates.title.trim())
      || (updates.tags !== undefined && (!Array.isArray(updates.tags) || !updates.tags.every((t) => typeof t === 'string')))) {
      return false;
    }
    const snapshot = structuredClone(this.db);
    const { id: _id, createdAt: _createdAt, ...safe } = updates as Record<string, unknown>;
    Object.assign(card, safe, { updatedAt: Date.now() });
    return this.commit(snapshot);
  }

  moveCard(id: string, newStatus: TaskStatus): boolean {
    return this.updateCard(id, { status: newStatus });
  }

  /** True only when the deletion actually persisted (or the board is
   * session-only). A refused write restores the card and returns false. */
  deleteCard(id: string): boolean {
    if (!this.retryLoad()) return false;
    const idx = this.db.cards.findIndex(c => c.id === id);
    if (idx < 0) return false;
    const snapshot = structuredClone(this.db);
    this.db.cards = this.db.cards.filter((_, i) => i !== idx);
    return this.commit(snapshot);
  }

  exportMarkdownTable(): string {
    let md = `| Title | Status | Priority | Due Date | Tags |\n| --- | --- | --- | --- | --- |\n`;
    for (const c of this.db.cards) {
      const label = matchesExampleCard(c) ? ' (matches an example card from an older build — kept, not deleted)' : '';
      const cell = (v: string) => String(v ?? '').replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
      md += `| ${cell(c.title + label)} | ${cell(c.status)} | ${cell(c.priority)} | ${cell(c.dueDate || '—')} | ${cell(c.tags.join(', '))} |\n`;
    }
    return md;
  }
}

/**
 * Visual AppFlowy Kanban & Relational Grid View Component
 */
export function createAppFlowyBoard(manager: AppFlowyManager, notify?: (msg: string) => void): HTMLElement {
  const container = h('div', { class: 'appflowy-workspace' });

  let activeView: 'kanban' | 'grid' = 'kanban';

  const header = h('div', { class: 'appflowy-header' });
  const viewToggleBtn = h('button', { type: 'button', class: 'chip', text: 'Switch to Database Grid' }) as HTMLButtonElement;
  const addCardBtn = h('button', { type: 'button', class: 'primary', text: '+ Add Card' }) as HTMLButtonElement;
  const exportBtn = h('button', { type: 'button', text: 'Export Table (.md)' }) as HTMLButtonElement;

  header.append(
    h('div', { class: 'appflowy-title-wrap' },
      h('strong', { text: 'Local board' }),
      h('span', { class: 'badge quiet', text: 'Local only — not connected to AppFlowy' })
    ),
    h('div', { class: 'row' }, viewToggleBtn, addCardBtn, exportBtn)
  );

  const storageWarning = h('p', { class: 'hint', role: 'alert', hidden: true });
  const mainView = h('div', { class: 'appflowy-main' });

  function renderKanban(): HTMLElement {
    const kanbanGrid = h('div', { class: 'appflowy-kanban-board' });
    if (!manager.getCards().length) {
      kanbanGrid.append(h('p', { class: 'hint', text: 'Empty board — no example cards. Add your first card with + Add Card.' }));
    }
    const cols: { status: TaskStatus; label: string }[] = [
      { status: 'todo', label: 'To Do' },
      { status: 'in_progress', label: 'In Progress' },
      { status: 'review', label: 'Review' },
      { status: 'done', label: 'Done' },
    ];

    for (const col of cols) {
      const cards = manager.getCards(col.status);
      const colEl = h('div', { class: 'appflowy-column' });
      const colHead = h('div', { class: 'appflowy-column-head' },
        h('span', { text: col.label }),
        h('span', { class: 'badge', text: String(cards.length) })
      );
      const cardsList = h('div', { class: 'appflowy-cards-list' });

      for (const card of cards) {
        const cardEl = h('div', { class: 'appflowy-card', 'data-priority': card.priority });
        const cardTitle = h('strong', { class: 'appflowy-card-title', text: card.title });
        const exampleLabel = matchesExampleCard(card)
          ? h('p', { class: 'hint', text: 'Matches an example card from an older build — kept, not deleted. Delete it yourself if it is not yours.' })
          : null;
        const cardDesc = card.description ? h('p', { class: 'hint', text: card.description }) : null;
        const priorityBadge = h('span', { class: `badge priority-${card.priority}`, text: card.priority.toUpperCase() });
        const tagsRow = h('div', { class: 'appflowy-card-tags' }, ...card.tags.map(t => h('span', { class: 'tag-chip', text: '#' + t })));

        // Move button dropdown
        const nextStatus: Record<TaskStatus, TaskStatus> = {
          todo: 'in_progress',
          in_progress: 'review',
          review: 'done',
          done: 'todo',
        };
        const nextLabels: Record<TaskStatus, string> = {
          todo: 'Start →',
          in_progress: 'Review →',
          review: 'Done ✓',
          done: 'Reopen ↺',
        };

        const moveBtn = h('button', {
          type: 'button',
          class: 'appflowy-move-btn',
          text: nextLabels[card.status],
          onclick: () => {
            if (!manager.moveCard(card.id, nextStatus[card.status])) {
              notify?.(manager.storageError ?? 'Card could not be moved or saved; it stays where it was.');
            }
            render();
          },
        });

        const deleteBtn = h('button', {
          type: 'button',
          class: 'appflowy-del-btn',
          text: '✕',
          title: 'Delete card',
          onclick: () => {
            if (!manager.deleteCard(card.id)) {
              notify?.(manager.storageError ?? 'Card could not be deleted or saved; it is still on your board.');
            }
            render();
          },
        });

        const cardFooter = h('div', { class: 'appflowy-card-footer' }, priorityBadge, h('div', { class: 'row' }, moveBtn, deleteBtn));
        cardEl.append(cardTitle, exampleLabel || '', cardDesc || '', tagsRow, cardFooter);
        cardsList.append(cardEl);
      }

      colEl.append(colHead, cardsList);
      kanbanGrid.append(colEl);
    }
    return kanbanGrid;
  }

  function renderGrid(): HTMLElement {
    const tableWrap = h('div', { class: 'appflowy-grid-wrap' });
    const table = h('table', { class: 'appflowy-grid-table' });
    const thead = h('thead', {},
      h('tr', {},
        h('th', { text: 'Title' }),
        h('th', { text: 'Status' }),
        h('th', { text: 'Priority' }),
        h('th', { text: 'Due Date' }),
        h('th', { text: 'Tags' }),
        h('th', { text: 'Actions' })
      )
    );
    const tbody = h('tbody');

    for (const card of manager.getCards()) {
      const tr = h('tr');
      const titleTd = h('td', { text: card.title + (matchesExampleCard(card) ? ' (matches an older example — kept, not deleted)' : '') });
      const statusTd = h('td', { text: card.status.replace('_', ' ') });
      const priorityTd = h('td', {}, h('span', { class: `badge priority-${card.priority}`, text: card.priority }));
      const dueTd = h('td', { text: card.dueDate || '—' });
      const tagsTd = h('td', { text: card.tags.join(', ') || '—' });

      const delBtn = h('button', {
        type: 'button',
        text: 'Delete',
        onclick: () => {
          if (!manager.deleteCard(card.id)) {
            notify?.(manager.storageError ?? 'Card could not be deleted or saved; it is still on your board.');
          }
          render();
        },
      });

      const actionsTd = h('td', {}, delBtn);
      tr.append(titleTd, statusTd, priorityTd, dueTd, tagsTd, actionsTd);
      tbody.append(tr);
    }

    table.append(thead, tbody);
    tableWrap.append(table);
    return tableWrap;
  }

  function render(): void {
    manager.retryLoad();
    storageWarning.hidden = !manager.storageError;
    storageWarning.textContent = manager.storageError ?? '';
    if (manager.storageState === 'unreadable') {
      // Not an empty board: the saved board is preserved unread, and
      // showing zero cards would claim it is gone.
      mainView.replaceChildren(h('p', { class: 'hint', text: 'Your saved board is kept as stored, but it could not be read here. Changes are blocked so nothing overwrites it.' }));
      return;
    }
    mainView.replaceChildren(activeView === 'kanban' ? renderKanban() : renderGrid());
  }

  viewToggleBtn.addEventListener('click', () => {
    activeView = activeView === 'kanban' ? 'grid' : 'kanban';
    viewToggleBtn.textContent = activeView === 'kanban' ? 'Switch to Database Grid' : 'Switch to Kanban Board';
    render();
  });

  exportBtn.addEventListener('click', () => {
    if (!manager.retryLoad()) {
      notify?.(manager.storageError ?? 'Saved board could not be read; nothing was exported.');
      render();
      return;
    }
    const md = manager.exportMarkdownTable();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = h('a', { href: url, download: `local-board-${Date.now()}.md` }) as HTMLAnchorElement;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    notify?.('Exported your local board table (.md). Nothing was sent to AppFlowy.');
  });

  addCardBtn.addEventListener('click', () => {
    const title = prompt('Card Title:');
    if (!title || !title.trim()) return;
    const desc = prompt('Description (optional):') || '';
    const tagsInput = prompt('Tags (comma-separated):') || '';
    const tags = tagsInput.split(',').map(t => t.trim()).filter(Boolean);
    const priorityInput = (prompt('Priority (low, medium, high, urgent; blank = medium):') || '').trim().toLowerCase();
    if (priorityInput && !['low', 'medium', 'high', 'urgent'].includes(priorityInput)) {
      notify?.('Priority must be low, medium, high or urgent (or blank for medium); card was not added.');
      return;
    }

    // No invented due date: due stays empty until the user sets one.
    // Priority is what the user typed, or the labelled blank default.
    try {
      manager.addCard({
        title: title.trim(),
        description: desc.trim(),
        status: 'todo',
        priority: (priorityInput || 'medium') as TaskPriority,
        tags,
      });
    } catch (e) {
      render();
      notify?.(e instanceof Error ? e.message : 'Card could not be saved; it was not kept.');
      return;
    }
    render();
    notify?.(manager.storageState === 'session-only'
      ? 'Card added for this session only — board storage is unavailable, so it is not saved.'
      : 'Card added to your local board.');
  });

  render();
  manager.subscribe(render);

  container.append(header, storageWarning, mainView);
  return container;
}

const EXAMPLE_CARDS: readonly Omit<AppFlowyCard, 'createdAt' | 'updatedAt'>[] = [
  { id: 'card-1', title: 'Architect offline-first studio pipeline', description: 'Ensure all media processing stays private and local on device.', status: 'done', priority: 'urgent', tags: ['architecture', 'security'], dueDate: '2026-11-15' },
  { id: 'card-2', title: 'Integrate Cap screen recording engine', description: 'Embed WebM/MP4 recording studio directly in AnF.', status: 'in_progress', priority: 'high', tags: ['cap', 'video'], dueDate: '2026-11-18' },
  { id: 'card-3', title: 'Configure Cal.com appointment scheduler', description: 'Design visual calendar and slot generator desk.', status: 'todo', priority: 'medium', tags: ['calcom', 'scheduling'], dueDate: '2026-11-20' },
];

/** True when a card's content exactly matches an example card older
 * builds seeded. This does NOT prove it is untouched: timestamps
 * were relative at seed time and are ignored here, so a card edited
 * or moved and then returned to its original fields also matches.
 * Provenance is ambiguous — use this only to label the card, never
 * to delete or drop it from persisted data. */
export function matchesExampleCard(c: AppFlowyCard): boolean {
  return EXAMPLE_CARDS.some((e) => e.id === c?.id
    && e.title === c.title
    && e.description === c.description
    && e.status === c.status
    && e.priority === c.priority
    && e.dueDate === c.dueDate
    && Array.isArray(c.tags)
    && e.tags.length === c.tags.length
    && e.tags.every((t, i) => t === c.tags[i]));
}

/** @deprecated Misleading name: a match does not prove untouched. Use matchesExampleCard; label only, never delete on it. */
export const isUntouchedExampleCard = matchesExampleCard;
