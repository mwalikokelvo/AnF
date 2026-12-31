// Soft-login pairing: one field at a time (device, address, code) with
// progress, for the existing Wi-Fi pairing. This validates and guides;
// it does NOT connect, store, or log the code — the real connect stays
// in Android Settings / Start sharing, and the code is cleared on finish.
export type PairingStep = 'device' | 'address' | 'code' | 'done';
export interface PairingState { step: PairingStep; device: string; address: string; error: string; }
export const PAIRING_STEPS: PairingStep[] = ['device', 'address', 'code', 'done'];
export function pairingProgress(step: PairingStep): number {
  return Math.max(0, PAIRING_STEPS.indexOf(step)) / (PAIRING_STEPS.length - 1);
}
export function validateDevice(v: string): string {
  const s = v.trim();
  if (!s) return 'Name the device first — for example, Phone.';
  if (s.length > 60) return 'Keep the device name under 60 characters.';
  return '';
}
export function validateAddress(v: string): string {
  const s = v.trim();
  if (!s) return 'Enter the address shown by Start sharing.';
  if (s.length > 200 || /\s/.test(s)) return 'That address has spaces or is too long — copy it exactly.';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && !/^https?:\/\//i.test(s)) return 'Only http/https addresses are accepted here.';
  return '';
}
export function validateCode(v: string): string {
  const s = v.replace(/[\s-]/g, '');
  if (s.length < 6) return 'Pairing codes are at least 6 characters — check for a missed character.';
  if (s.length > 512) return 'That is too long for a pairing code.';
  return '';
}
/** Group a code for reading aloud; never persist the result. */
export function groupCode(v: string): string {
  return v.replace(/[\s-]/g, '').replace(/(.{4})/g, '$1 ').trim();
}
export function advancePairing(state: PairingState, value: string): PairingState {
  if (state.step === 'device') {
    const error = validateDevice(value);
    return error ? { ...state, error } : { step: 'address', device: value.trim(), address: state.address, error: '' };
  }
  if (state.step === 'address') {
    const error = validateAddress(value);
    return error ? { ...state, error } : { ...state, step: 'code', address: value.trim(), error: '' };
  }
  if (state.step === 'code') {
    const error = validateCode(value);
    // Code is deliberately not copied into state.
    return error ? { ...state, error } : { ...state, step: 'done', error: '' };
  }
  return state;
}
export function pairingSummary(state: PairingState): string {
  return `Pair ${state.device || 'the device'} at ${state.address || '(no address)'}: on Android open Settings → Connect to Windows and enter the code shown by Start sharing. The code was not stored here.`;
}
