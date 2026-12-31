/**
 * Spoken shopping list count: "how many items on my shopping list".
 * Uses existing getShoppingListCount. Local only, read-only.
 */

import { getShoppingListCount } from "./kevo-shopping";

export function isShoppingCountRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim();
  return /^(?:how many items on my shopping list|how many things to buy|shopping list count|what'?s on my shopping list count)$/.test(said);
}

export function shoppingCountReply(count: number): string {
  if (count === 0) return 'Your shopping list is empty.';
  return `You have ${count} item${count === 1 ? '' : 's'} on your shopping list.`;
}
