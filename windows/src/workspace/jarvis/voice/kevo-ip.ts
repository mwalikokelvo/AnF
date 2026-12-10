/**
 * Public IP lookup for Kevo using ipify (free, no key).
 * Always has a timeout. Only the request is sent.
 */

import { onlineGet, type LookupFetch } from './kevo-online';

export interface IpResult {
  ip: string;
  speech: string;
}

/** "what is my IP", "what is my public IP address", "show my IP". */
export function isIpRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:what(?:'s| is) my (?:public )?(?:ip|ip address)|show (?:me )?my (?:public )?ip|what is my ip)$/.test(said);
}

export async function fetchPublicIp(fetchFn?: LookupFetch, timeoutMs = 3000): Promise<string> {
  const res = await onlineGet('https://api.ipify.org?format=json', 'the IP service', fetchFn, undefined, timeoutMs);
  if (!res.ok) throw new Error(`the IP service answered ${res.status}.`);
  const ip = String(((await res.json()) as { ip?: unknown }).ip ?? '').trim();
  if (!ip || !/^\d+\.\d+\.\d+\.\d+$/.test(ip)) throw new Error('the IP service sent no valid IP.');
  return ip;
}

export async function getPublicIp(fetchFn?: LookupFetch): Promise<IpResult> {
  const ip = await fetchPublicIp(fetchFn);
  return { ip, speech: `Your public IP address is ${ip}.` };
}
