/**
 * Local moon phase for Kevo. "what is the moon phase", "current moon phase".
 * Approximate calculation; no network.
 */

const PHASES = [
  'new',
  'waxing crescent',
  'first quarter',
  'waxing gibbous',
  'full',
  'waning gibbous',
  'last quarter',
  'waning crescent',
];

function moonPhaseIndex(date: Date): number {
  const knownNew = Date.UTC(2000, 0, 6, 18, 14);
  const days = (date.getTime() - knownNew) / 86400000;
  const lunations = days / 29.530588;
  const phase = (lunations % 1) * 8;
  return Math.floor(((phase % 8) + 8) % 8);
}

export function answerMoonPhase(lower: string, now: () => Date = () => new Date()): { speechReply: string; status: string; verified: boolean } | null {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  if (!/^(?:what(?:'s| is) the |whats the )?(?:current )?moon phase(?: now| today)?$/.test(said) && !/^(?:current )?moon phase$/.test(said)) {
    return null;
  }
  const idx = moonPhaseIndex(now());
  return {
    speechReply: `The moon is ${PHASES[idx]}.`,
    status: 'success',
    verified: true,
  };
}
