/**
 * Simple local shopping / to-do list for Kevo.
 * Persists to localStorage in the desktop app, with in-memory fallback for headless/tests.
 */

const STORAGE_KEY = 'anf-kevo-shopping-list';

let memoryList: string[] = [];
let storageWriteFailed = false;

function getStoredList(): string[] {
  if (storageWriteFailed) return memoryList;
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch {}
  return memoryList;
}

function setStoredList(list: string[]): void {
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

export function addToShoppingList(item: string): string {
  const clean = String(item || '').trim();
  if (!clean) return 'What should I add to your shopping list, sir?';
  const list = getStoredList();
  if (list.some((i) => i.toLowerCase() === clean.toLowerCase())) {
    return `${clean} is already on your shopping list, sir.`;
  }
  const next = [...list, clean];
  setStoredList(next);
  return `Added ${clean} to your shopping list. You now have ${next.length} ${next.length === 1 ? 'item' : 'items'}, sir.`;
}

export function listShoppingList(): string {
  const list = getStoredList();
  if (!list.length) return 'Your shopping list is empty, sir.';
  return `Your shopping list has ${list.length} ${list.length === 1 ? 'item' : 'items'}: ${list.join(', ')}.`;
}

export function getShoppingListCount(): number {
  return getStoredList().length;
}



export function clearShoppingList(): string {
  const list = getStoredList();
  const count = list.length;
  setStoredList([]);
  return `Cleared ${count} ${count === 1 ? 'item' : 'items'} from your shopping list, sir.`;
}

export function removeFromShoppingList(item: string): string {
  const clean = String(item || '').trim();
  if (!clean) return 'Which item should I remove, sir?';
  const list = getStoredList();
  const idx = list.findIndex((i) => i.toLowerCase() === clean.toLowerCase());
  if (idx === -1) return `${clean} was not on your shopping list, sir.`;
  const next = [...list];
  next.splice(idx, 1);
  setStoredList(next);
  return `Removed ${clean} from your shopping list. ${next.length} ${next.length === 1 ? 'item' : 'items'} left, sir.`;
}

/**
 * The items in one spoken add, split on commas: "milk, eggs and bread" gives milk, eggs, bread.
 * Without a comma the words stay one item, so "mac and cheese" or "salt and pepper" is not split.
 */
export function splitShoppingItems(text: string): string[] {
  const clean = String(text || '').trim();
  if (!clean.includes(',')) return clean ? [clean] : [];
  const parts = clean.split(/\s*,\s*/);
  const last = parts.pop() || '';
  parts.push(...last.replace(/^(?:and|&)\s+/i, '').split(/\s+(?:and|&)\s+/i));
  return parts.map((p) => p.replace(/^(?:and|&)\s+/i, '').trim()).filter(Boolean);
}

function joinSpoken(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Adds every item in one spoken add ("milk, eggs and bread") and answers in one line. */
export function addItemsToShoppingList(text: string): string {
  const items = splitShoppingItems(text);
  if (items.length < 2) return addToShoppingList(items[0] || '');
  const added: string[] = [];
  const already: string[] = [];
  for (const item of items) {
    const before = getStoredList().length;
    addToShoppingList(item);
    (getStoredList().length > before ? added : already).push(item);
  }
  const count = getStoredList().length;
  const total = `You now have ${count} ${count === 1 ? 'item' : 'items'}, sir.`;
  if (!added.length) return `${joinSpoken(already)} ${already.length === 1 ? 'is' : 'are'} already on your shopping list, sir.`;
  const skipped = already.length ? ` ${joinSpoken(already)} ${already.length === 1 ? 'was' : 'were'} already on it.` : '';
  return `Added ${joinSpoken(added)} to your shopping list.${skipped} ${total}`;
}
