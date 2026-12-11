/**
 * "Repeat that" / "say that again" for Kevo. Speaks the last assistant turn again.
 * Local only.
 */

import { getJarvisHistory } from './jarvis-memory';
import { bareRequest } from './kevo-fun';

export function isRepeatRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:repeat that|say that again|say it again|what did you say|repeat|again)$/.test(said);
}

export function lastAssistantReply(): string {
  const turns = getJarvisHistory(10);
  const last = [...turns].reverse().find((t) => t.role === 'assistant' && t.text.trim());
  return last ? last.text : 'I have not said anything yet, sir.';
}
