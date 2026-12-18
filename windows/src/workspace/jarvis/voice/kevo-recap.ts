/**
 * Conversation recap for Kevo: "what did I just ask", "recap our chat", "summarize what we said".
 * Local only, from the recent turn history. No network.
 */

import { getJarvisHistory, redactPriceTurns, type JarvisTurn } from './jarvis-memory';
import { bareRequest } from './kevo-fun';

/** Detects a request for a short spoken summary of the last few turns. */
export function isRecapRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:what did i just ask|what did i ask|recap(?: our (?:chat|conversation))?|summarize(?: what we (?:said|talked about))?|what were we talking about|conversation recap)$/.test(
    said
  );
}

/** Builds a short spoken summary of the most recent user and assistant turns. */
export function formatRecap(turns: JarvisTurn[] = getJarvisHistory(8)): string {
  if (!turns.length) return 'We have not said anything yet, sir.';
  // A loop tool reads this into the model prompt: never a price, even an old stored one.
  const recent = redactPriceTurns(turns).slice(-6);
  const lines = recent.map((t) => {
    const who = t.role === 'user' ? 'You' : 'I';
    const text = t.text.replace(/\s+/g, ' ').trim().replace(/[.]+$/, '');
    const short = text.length > 120 ? text.slice(0, 110).replace(/\s+\S*$/, '') + '…' : text;
    return `${who}: ${short}`;
  });
  return `Here is the recent conversation: ${lines.map((l, i) => (i < lines.length - 1 && !/[.!?…]$/.test(l) ? l + '.' : l)).join(' ')}.`;
}
