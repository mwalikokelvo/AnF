/**
 * Offline password generator for Kevo.
 * Generates a random password of requested length using a safe character set.
 * Zero external dependencies.
 */

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';

export interface PasswordResult {
  password: string;
  length: number;
  speech: string;
}

/** "generate a password", "make a password of 12 characters", "create a 16 character password". */
export function isPasswordRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:generate|create|make) (?:a |an )?(?:random )?password(?: of \d+ characters?)?$/.test(said)
    || /^(?:generate|create|make) (?:a |an )?\d+[- ]character password$/.test(said);
}

export function parsePasswordLength(lower: string): number {
  const said = lower.replace(/[.!?]+$/, '').trim();
  const m = /(\d+)/.exec(said);
  const n = m ? parseInt(m[1], 10) : 12;
  return Math.min(64, Math.max(8, n));
}

/** Unbiased index in [0, n) from the platform CSPRNG (rejection sampling); never Math.random. */
export function secureIndex(n: number): number {
  const limit = 0x100000000 - (0x100000000 % n);
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % n;
}

/** `random` is a test hook returning [0, 1); production uses `secureIndex`. */
export function generatePassword(length = 12, random?: () => number): PasswordResult {
  const len = Math.min(64, Math.max(8, length));
  let password = '';
  for (let i = 0; i < len; i++) {
    password += CHARS[random ? Math.floor(random() * CHARS.length) : secureIndex(CHARS.length)];
  }
  return {
    password,
    length: len,
    speech: `I generated a ${len}-character password: ${password}.`,
  };
}
