// BYOM endpoint honesty: classify where a bring-your-own-model endpoint
// really sends data, before anything is sent. No request is made here.
export interface ByomLabel { scope: 'loopback' | 'private-network' | 'public' | 'invalid'; label: string; leavesDevice: boolean; warning: string; }
export function classifyEndpoint(raw: string): ByomLabel {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return { scope: 'invalid', label: 'Not a valid URL', leavesDevice: false, warning: 'Fix the URL — nothing was sent.' }; }
  const host = u.hostname.toLowerCase();
  const loopback = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.localhost');
  const priv = /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host.endsWith('.local');
  if (loopback) return { scope: 'loopback', label: `On this device (${host}) — data does not leave`, leavesDevice: false, warning: u.protocol === 'http:' ? 'Plain http on loopback is normal for local servers.' : '' };
  if (priv) return { scope: 'private-network', label: `Your local network (${host}) — leaves this device, stays on your LAN if the address is really yours`, leavesDevice: true, warning: u.protocol === 'http:' ? 'Plain http: anyone on the network could read it.' : '' };
  return { scope: 'public', label: `Public internet (${host}) — prompts leave this device to that provider`, leavesDevice: true,
    warning: u.protocol !== 'https:' ? 'Not https — refused by good clients; do not send keys or private text.' : 'Check the provider\'s retention/training terms before sending private work.' };
}
/** Rough context chip: characters → estimated tokens (chars/4), labelled an estimate. */
export function contextChip(text: string): string {
  const chars = text.length;
  return `${chars.toLocaleString()} chars ≈ ${Math.ceil(chars / 4).toLocaleString()} tokens (estimate)`;
}
