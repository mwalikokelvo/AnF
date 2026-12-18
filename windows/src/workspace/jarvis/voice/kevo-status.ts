/**
 * "How are you" / "status" for Kevo. Local, friendly reply.
 */

import { bareRequest } from './kevo-fun';

export function isStatusRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:how are you|how're you|how's it going|status|how are you doing|are you there)$/.test(said);
}

export function statusReply(): string {
  // Answering proves presence, not health: no measurement, no "running well".
  return 'I am here and ready to help, sir. Say system status for the measured memory and processor.';
}
