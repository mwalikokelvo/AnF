/**
 * Kevo to-do list: simple local task list for voice commands.
 * Same persistence shape as the shipped shopping list
 * (`kevo-shopping.ts`): localStorage in the desktop app, in-memory
 * fallback for headless/tests. The dashboard's tasks are checkboxes
 * inside vault drafts, not a list store, so there is no shared
 * persistent to-do store to reuse — this is the gap the voice list
 * fills. (The `grok/kevo-shopping-todo-pomodoro` version referenced
 * bare `localStorage` and shipped vitest tests; this is rewritten on
 * the repo's `node:test` runner with the shopping module's guards.)
 */

export interface TodoItem {
  id: string;
  task: string;
  done: boolean;
  createdAt: number;
  completedAt?: number;
}

const STORAGE_KEY = 'anf-kevo-todo-list';

let memoryList: TodoItem[] = [];
let storageWriteFailed = false;

function isTodoItem(value: unknown): value is TodoItem {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'string'
    && typeof item.task === 'string'
    && typeof item.done === 'boolean'
    && typeof item.createdAt === 'number';
}

/**
 * The stored list plus, when it could not actually be read, an honest
 * problem label. The plain helpers below swallow storage/JSON/shape
 * errors and fall back to memory (usually empty), which is fine for a
 * voice reply but must never let a brief call a corrupt store an empty
 * day — callers that report coverage use this and name the problem.
 * A missing key and headless memory are a genuinely empty store, and
 * after a failed write memory IS the current list, so neither is a
 * problem.
 */
function readStoredList(): { list: TodoItem[]; problem?: string } {
  if (storageWriteFailed) return { list: memoryList };
  let saved: string | null = null;
  try {
    if (typeof localStorage !== 'undefined') saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    return { list: memoryList, problem: 'Kevo to-do list (storage unreadable)' };
  }
  if (!saved) return { list: memoryList };
  let parsed: unknown;
  try { parsed = JSON.parse(saved); } catch { parsed = null; }
  if (Array.isArray(parsed) && parsed.every(isTodoItem)) return { list: parsed };
  return { list: memoryList, problem: 'Kevo to-do list (stored list corrupt)' };
}

function getStoredList(): TodoItem[] {
  return readStoredList().list;
}

function setStoredList(list: TodoItem[]): void {
  memoryList = list;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      storageWriteFailed = false;
    }
  } catch {
    storageWriteFailed = true;
  }
}

export function getTodoItems(includeDone = false): TodoItem[] {
  const items = getStoredList();
  return includeDone ? [...items] : items.filter((t) => !t.done);
}

/** getTodoItems, but a store that could not be read says so (see readStoredList). */
export function getTodoItemsWithHealth(includeDone = false): { items: TodoItem[]; problem?: string } {
  const { list, problem } = readStoredList();
  return { items: includeDone ? [...list] : list.filter((t) => !t.done), problem };
}

export function formatTodos(): string {
  const open = getTodoItems(false);
  if (open.length === 0) return 'You have no open to-do items, sir.';
  const lines = open.map((t, idx) => `${idx + 1}. ${t.task}`);
  return `You have ${open.length} open task${open.length === 1 ? '' : 's'}: ${lines.join('; ')}.`;
}

export function addTodo(task: string): string {
  const clean = String(task || '').trim();
  if (!clean) return 'What task should I add, sir?';
  const items = getStoredList();
  if (items.some((t) => !t.done && t.task.toLowerCase() === clean.toLowerCase())) {
    return `${clean} is already on your to-do list, sir.`;
  }
  const item: TodoItem = {
    id: `${Date.now().toString(36)}${Math.floor(Math.random() * 100000).toString(36)}`,
    task: clean,
    done: false,
    createdAt: Date.now(),
  };
  setStoredList([...items, item]);
  const open = getTodoItems(false).length;
  const kept = storageWriteFailed ? ' Storage write failed, so it is kept in memory only and may not survive a restart.' : '';
  return `Added ${clean} to your to-do list. You now have ${open} open task${open === 1 ? '' : 's'}, sir.${kept}`;
}

export function listTodos(): string {
  return formatTodos();
}

function findOpenTodo(query: string): TodoItem | undefined {
  const clean = query.trim();
  if (!clean) return undefined;
  const open = getTodoItems(false);
  const numbered = /^(?:task\s+)?(\d+)$/i.exec(clean);
  if (numbered) {
    return open[parseInt(numbered[1], 10) - 1];
  }
  return open.find((t) => t.id === clean || t.task.toLowerCase() === clean.toLowerCase());
}

export function completeTodo(taskOrId: string): string {
  const item = findOpenTodo(taskOrId);
  if (!item) return `I could not find that open task, sir.`;
  const items = getStoredList();
  const target = items.find((t) => t.id === item.id);
  if (!target) return `I could not find that open task, sir.`;
  target.done = true;
  target.completedAt = Date.now();
  setStoredList(items);
  const open = getTodoItems(false).length;
  return `Marked ${target.task} complete, sir. ${open} open task${open === 1 ? '' : 's'} left.`;
}

export function clearCompletedTodos(): string {
  const items = getStoredList();
  const remaining = items.filter((t) => !t.done);
  const removed = items.length - remaining.length;
  setStoredList(remaining);
  if (removed === 0) return 'You have no completed tasks to clear, sir.';
  return `Cleared ${removed} completed task${removed === 1 ? '' : 's'}, sir.`;
}

export function clearTodoList(): string {
  const items = getStoredList();
  const count = items.length;
  setStoredList([]);
  return `Cleared ${count} task${count === 1 ? '' : 's'} from your to-do list, sir.`;
}

export function countOpenTodos(): number {
  return getTodoItems(false).length;
}

export function spokenTodoCount(): string {
  const count = countOpenTodos();
  if (count === 0) return 'You have no to-dos.';
  if (count === 1) return 'You have 1 to-do.';
  return `You have ${count} to-dos.`;
}
