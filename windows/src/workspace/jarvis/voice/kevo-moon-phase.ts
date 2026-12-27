// Approximate phase from one observed new-moon instant and the mean lunation.
// NASA: https://science.nasa.gov/svs/100-lunar-days-parts-i-and-ii-3/
// USNO (UTC): https://aa.usno.navy.mil/calculated/moon/phases?date=2026-12-09&format=p&nump=12
// The real orbit varies: this is a near-phase estimate, never an ephemeris.
const NEW_MOON = Date.UTC(2026, 11, 9, 0, 52);
const LUNATION_MS = 29.5306 * 86_400_000;
const PHASES = ['new moon', 'waxing crescent', 'first quarter', 'waxing gibbous',
  'full moon', 'waning gibbous', 'last quarter', 'waning crescent'] as const;

export function estimateMoonPhase(now: number): typeof PHASES[number] | null {
  if (!Number.isFinite(now) || now < Date.UTC(2020, 0, 1) || now >= Date.UTC(2041, 0, 1)) return null;
  const age = ((now - NEW_MOON) % LUNATION_MS + LUNATION_MS) % LUNATION_MS;
  return PHASES[Math.round(age / LUNATION_MS * PHASES.length) % PHASES.length];
}

export function answerMoonPhase(text: string, now: () => number) {
  const question = text.toLowerCase().trim().replace(/[.!?]+$/, '').trim();
  if (!/^(?:please\s+)?(?:what(?:'s| is) the (?:current )?moon phase|what phase is the moon in|tell me the (?:current )?moon phase)(?: (?:today|now))?$/.test(question)) return null;
  const phase = estimateMoonPhase(now());
  return phase
    ? { speechReply: `By the local clock, the Moon is approximately in its ${phase} phase. This is an estimate, not an exact observation.`, status: 'success' as const, verified: false }
    : { speechReply: 'I cannot estimate the Moon phase from this device date.', status: 'failure' as const, verified: false };
}
