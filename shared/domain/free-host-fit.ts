// Free-host fit checker: "free VPS" videos quote headline specs
// (RAM, CPUs, disk) and hide the four numbers that decide whether a
// free tier can actually host something always-on: a card gate, a
// max-run cap, an idle pause, and CPU throttling under load. This
// module scores a candidate against the job the user actually has —
// always-on host, burst sandbox, or small always-on service — from
// figures checked against the provider's own docs, and says plainly
// when a "lifetime free VPS" is really a workbench. Local only:
// AnF signs up for nothing and calls no provider.

export type HostJob = 'always-on' | 'burst' | 'small-service';

export interface FreeHostCandidate {
  id: string;
  name: string;
  /** Headline specs as advertised. */
  vcpus: number;
  ramGb: number;
  diskGb: number;
  /** A payment card must be added before first use. */
  cardRequired: boolean;
  /** Longest single run in minutes; null = no cap found in docs. */
  maxRunMinutes: number | null;
  /** Idle minutes before auto-pause; null = can stay awake. */
  idlePauseMinutes: number | null;
  /** Sustained CPU is throttled below the headline vCPUs. */
  cpuThrottled: boolean;
  /** Date the figures were checked against provider docs. */
  checkedAt: string;
  note: string;
}

/** Candidates checked against provider docs, Dec 2026. Re-check before acting: free tiers shrink. */
export const FREE_HOST_CANDIDATES: FreeHostCandidate[] = [
  { id: 'instabox-free', name: 'InstaBox Free',
    vcpus: 4, ramGb: 8, diskGb: 20,
    cardRequired: true, maxRunMinutes: 480, idlePauseMinutes: 30,
    cpuThrottled: true, checkedAt: '2026-12-26',
    note: 'Real specs, root and SSH — but a card is required for new free accounts (since Dec 23, 2026), a run caps at 2 hours growing to 8, idle pause is fixed at 30 minutes, and sustained CPU is held to about one vCPU. A burst workbench, not an always-on host.' },
  { id: 'oracle-always-free', name: 'Oracle Always Free (ARM)',
    vcpus: 2, ramGb: 12, diskGb: 200,
    cardRequired: true, maxRunMinutes: null, idlePauseMinutes: null,
    cpuThrottled: false, checkedAt: '2026-12-21',
    note: 'The real always-on free VM when signup succeeds; idle reclaim if barely used for a week. Signup itself is the wall for many people.' },
  { id: 'render-free', name: 'Render Free web service',
    vcpus: 0.1, ramGb: 0.5, diskGb: 0,
    cardRequired: false, maxRunMinutes: null, idlePauseMinutes: 15,
    cpuThrottled: true, checkedAt: '2026-12-21',
    note: 'Not a VPS: a small web service that sleeps when idle and wakes slowly. Fine for a demo page, not a host.' },
];

export interface FitVerdict {
  candidate: FreeHostCandidate;
  job: HostJob;
  fits: boolean;
  headline: string;
  blockers: string[];
  warnings: string[];
}

export function evaluateFit(candidate: FreeHostCandidate, job: HostJob): FitVerdict {
  const blockers: string[] = [];
  if (job === 'always-on') {
    if (candidate.maxRunMinutes !== null) {
      blockers.push(`runs cap at ${candidate.maxRunMinutes} minutes, then cooldown — it cannot stay up`);
    }
    if (candidate.idlePauseMinutes !== null) {
      blockers.push(`auto-pauses after ${candidate.idlePauseMinutes} idle minutes`);
    }
    if (candidate.ramGb < 2) blockers.push(`only ${candidate.ramGb} GB RAM for a heavy host`);
  }
  if (job === 'burst' && candidate.ramGb < 2) {
    blockers.push(`only ${candidate.ramGb} GB RAM — too small for model or build bursts`);
  }
  if (job === 'small-service' && candidate.maxRunMinutes !== null) {
    blockers.push(`runs cap at ${candidate.maxRunMinutes} minutes — a service would keep dying`);
  }
  const warnings: string[] = [];
  if (candidate.cardRequired) warnings.push('a payment card must be added before first use');
  if (candidate.cpuThrottled) warnings.push('sustained CPU is throttled below the headline vCPUs');
  if (job === 'small-service' && candidate.idlePauseMinutes !== null) {
    warnings.push(`sleeps after ${candidate.idlePauseMinutes} idle minutes and wakes slowly`);
  }
  const fits = blockers.length === 0;
  const headline = fits
    ? `${candidate.name}: fits ${job} on checked figures (${candidate.checkedAt}).`
    : `${candidate.name}: does not fit ${job} — ${blockers[0]}.`;
  return { candidate, job, fits, headline, blockers, warnings };
}

export function renderFreeHostText(job: HostJob): string {
  const lines = [
    `FREE-HOST FIT — job: ${job}`,
    'Headline specs are advertising; card gate, run cap, idle pause and CPU throttling decide.',
    '',
  ];
  for (const c of FREE_HOST_CANDIDATES) {
    const v = evaluateFit(c, job);
    lines.push(`${v.fits ? '[fits]' : '[no]  '} ${c.name} — ${c.vcpus} vCPU, ${c.ramGb} GB RAM, ${c.diskGb} GB disk` +
      `${c.cardRequired ? ', card required' : ', no card'}` +
      `${c.maxRunMinutes !== null ? `, max run ${c.maxRunMinutes} min` : ''}` +
      `${c.idlePauseMinutes !== null ? `, idle pause ${c.idlePauseMinutes} min` : ''}` +
      `${c.cpuThrottled ? ', CPU throttled under load' : ''} (checked ${c.checkedAt})`);
    for (const b of v.blockers) lines.push(`       blocker: ${b}`);
    for (const w of v.warnings) lines.push(`       warning: ${w}`);
    lines.push(`       ${c.note}`);
  }
  lines.push('', 'Figures checked against provider docs on the dates shown; free tiers shrink — re-check before signing up. AnF signs up for nothing.');
  return lines.join('\n');
}
