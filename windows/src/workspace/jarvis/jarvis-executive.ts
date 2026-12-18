/**
 * Kevo Executive Orchestrator
 * Generates comprehensive morning briefings from verified workspace telemetry and agents.
 * Speaks the briefing via TTS (ducking music when active).
 * "What would you like me to handle first, sir?" — Cindy Zhu video
 *
 * Phase 7 Step 7.1: Pack voices & real team
 * Completely eliminates fabricated business metrics ($30,000 MRR, 2,459 subscribers, $475 ad spend).
 * Team cards and briefing chunks reflect real local workspace capabilities:
 * - Knowledge & Vault: note count, recent edits, index status.
 * - Reading Queue: pending articles/books, reading progress, estimated remaining time.
 * - Schedule & Reminders: reminders due today, daily briefing schedule.
 * - System & Audio: audio engine status, volume, memory footprint.
 * External business telemetry is only rendered if genuinely configured and not demo.
 */

export interface AgentBriefingChunk {
  agentName: string;
  greeting: string;
  details: string[];
  recommendation: string;
  verified?: boolean;
}

export interface ExecutiveBriefing {
  timestamp: number;
  date: string;
  greeting: string;           // Top-level Kevo greeting
  chunks: AgentBriefingChunk[];
  fullText: string;           // Complete spoken text for TTS
  summary: string;            // One-liner summary for UI
}

export interface BriefingOptions {
  includeVault?: boolean;
  includeReading?: boolean;
  includeSchedule?: boolean;
  includeSystem?: boolean;
  includeRevenue?: boolean;
  includeAds?: boolean;
  includeSupport?: boolean;
  includeDeveloper?: boolean;
  includeContent?: boolean;
  includeDemo?: boolean;       // Defaults to false: no made-up numbers in production
  realDataOnly?: boolean;      // Phase 7.4: When true, forces strictly verified local workspace data only
  voiceEnabled?: boolean;
}

const REAL_DATA_KEY = 'kevo_briefing_real_workspace_data_only';
let inMemoryRealDataOnly = false;

/** Returns whether Kevo executive briefings are restricted to verified real workspace data only */
export function isRealWorkspaceDataOnly(): boolean {
  if (typeof localStorage !== 'undefined') {
    try {
      const val = localStorage.getItem(REAL_DATA_KEY);
      if (val !== null) return val === 'true';
    } catch {}
  }
  return inMemoryRealDataOnly;
}

/** Configures whether Kevo executive briefings are restricted to verified real workspace data only */
export function setRealWorkspaceDataOnly(enabled: boolean): void {
  inMemoryRealDataOnly = enabled;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(REAL_DATA_KEY, String(enabled));
    } catch {}
  }
}

export interface WorkspaceBriefingData {
  // Local workspace capabilities (real, verified)
  vault?: { totalNotes: number; recentNotes7d?: number; status?: string };
  reading?: { pendingItems: number; inProgress?: number; estimatedMinutesRemaining?: number };
  /**
   * `undefined` means nobody checked; `null` means checked and there is
   * none (or, for the daily briefing, the read failed). The two must never
   * be spoken the same way: an absent next reminder used to come out as
   * "No immediate alarms pending" when no caller had looked at alarms.
   */
  schedule?: {
    remindersToday: number;
    nextReminderTime?: string | null;
    nextAlarmTime?: string | null;
    dailyBriefingScheduled?: boolean | null;
    dailyBriefingTime?: string;
  };
  system?: { audioEngineStatus?: string; activeTrack?: string; volume?: number; memoryUsedMb?: number; cpuLoadPct?: number };

  // External telemetry (rendered only if provided and not demo, unless includeDemo is explicitly true)
  revenue?: { mrr: number; newCustomers7d: number; activeSubscribers: number; isDemo?: boolean };
  ads?: { totalSpend: number; roas: number; activeCampaigns: number; isDemo?: boolean };
  support?: { greeting: string; summary: { open: number; autoResolved: number; satisfactionScore: number }; recommendation: string; isDemo?: boolean };
  developer?: { greeting: string; health: { buildStatus: string; testsPassing: number; testsTotal: number }; recommendation: string; isDemo?: boolean };
  content?: { greeting: string; metrics: { videosPostedThisWeek: number; organicReachEstimate: number }; recommendation: string; isDemo?: boolean };
}

/** "7:00 AM today", "7:00 AM tomorrow", "7:00 AM on December 21" — an alarm's day is the point. */
function whenLabel(at: number, now: number): string {
  const day = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const time = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const days = Math.round((day(at) - day(now)) / 86_400_000);
  if (days === 0) return `${time} today`;
  if (days === 1) return `${time} tomorrow`;
  return `${time} on ${new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`;
}

/**
 * The schedule part of a briefing, measured from the reminders actually
 * read — alarms included (a reminder whose message starts with "Alarm: ",
 * see kevo-alarm.ts) and the daily briefing from the same read, so there is
 * no second read to fail quietly into "not scheduled". `null` in means the
 * read failed or was stale: no schedule at all, never a measured zero.
 */
export function scheduleBriefingData(
  reminders: Array<{ message: string; trigger_at: number; fired?: boolean; recurring?: string }> | null,
  now = Date.now(),
): WorkspaceBriefingData['schedule'] {
  if (reminders == null) return undefined;
  const open = reminders.filter((r) => !r.fired);
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const end = new Date(now); end.setHours(23, 59, 59, 999);
  const next = (list: typeof open) => {
    const at = list.filter((r) => r.trigger_at >= now).sort((a, b) => a.trigger_at - b.trigger_at)[0]?.trigger_at;
    return at == null ? null : whenLabel(at, now);
  };
  const briefing = open.find((r) => r.recurring === 'daily' && r.message.toLowerCase().includes('briefing'));
  return {
    remindersToday: open.filter((r) => r.trigger_at >= start.getTime() && r.trigger_at <= end.getTime()).length,
    nextReminderTime: next(open.filter((r) => !r.message.startsWith('Alarm: '))),
    nextAlarmTime: next(open.filter((r) => r.message.startsWith('Alarm: '))),
    dailyBriefingScheduled: !!briefing,
    dailyBriefingTime: briefing?.message.match(/\(([^)]+)\)/)?.[1],
  };
}

function formatTime(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDate(): string {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
}

/**
 * Build the full spoken text from agent chunks.
 * Designed to sound natural and professional when spoken by TTS.
 */
function buildFullText(greeting: string, chunks: AgentBriefingChunk[]): string {
  const parts = [greeting, ''];
  if (chunks.length === 0) {
    parts.push('Nothing was measured for this briefing.');
  } else {
    for (const chunk of chunks) {
      parts.push(chunk.greeting);
      parts.push(...chunk.details);
      parts.push(chunk.recommendation);
      parts.push('');
    }
  }
  parts.push('What would you like me to handle first, sir?');
  return parts.filter(Boolean).join(' ');
}

/**
 * Build a concise summary line for HUD and Command Desk cards.
 */
function buildSummary(chunks: AgentBriefingChunk[]): string {
  const parts: string[] = [];
  for (const chunk of chunks) {
    if (chunk.agentName.includes('Vault')) {
      const m = chunk.greeting.match(/(\d+)\s+notes?/i);
      parts.push(`Vault: ${m ? m[1] : (chunk.verified ? '0' : 'not available')}`);
    } else if (chunk.agentName.includes('Reading')) {
      const m = chunk.greeting.match(/(\d+)\s+items?/i);
      parts.push(`Reading: ${m ? m[1] : (chunk.verified ? '0' : 'not available')}`);
    } else if (chunk.agentName.includes('Schedule')) {
      const m = chunk.greeting.match(/(\d+)\s+reminders?/i);
      parts.push(`Reminders: ${m ? m[1] : (chunk.verified ? '0' : 'not available')}`);
    } else if (chunk.agentName.includes('System')) {
      // Only what the chunk measured: a track playing is "playing", never
      // an unmeasured "OK" because no status word was found.
      const m = chunk.greeting.match(/^Audio engine is (.+)\.$/);
      const mem = `${chunk.greeting} ${chunk.details.join(' ')}`.match(/System memory used: (\d+) MB/);
      const cpu = `${chunk.greeting} ${chunk.details.join(' ')}`.match(/Processor use: (\d+)%/);
      parts.push(`System: ${!chunk.verified ? 'not available' : m ? m[1]
        : chunk.greeting.startsWith('Now playing:') ? 'playing'
        : mem ? `${mem[1]} MB used` : cpu ? `processor ${cpu[1]}%` : 'not available'}`);
    } else if (chunk.agentName === 'Revenue') {
      const m = chunk.greeting.match(/MRR at (\$[0-9,]+)/i);
      parts.push(m ? `MRR ${m[1]}` : 'Revenue');
    } else if (chunk.agentName === 'Developer') {
      // The build's own status, failing included — never a tick by default.
      const m = chunk.details.join(' ').match(/Build status: ([^.]+)\./);
      parts.push(`Build: ${m ? m[1] : 'not available'}`);
    } else {
      parts.push(chunk.agentName);
    }
  }
  // The summary says what the full text says: nothing measured, not "all clear".
  return parts.length > 0 ? parts.join(' · ') : 'Nothing was measured for this briefing';
}

export class JarvisExecutive {
  private lastBriefing: ExecutiveBriefing | null = null;
  private onSpeak: ((text: string) => Promise<void>) | null = null;
  private onMusicDuck: ((duck: boolean) => void) | null = null;

  /**
   * @param onSpeak - TTS callback. If null, briefing text is returned but not spoken.
   * @param onMusicDuck - Called with true to lower music volume, false to restore.
   */
  constructor(
    onSpeak?: (text: string) => Promise<void>,
    onMusicDuck?: (duck: boolean) => void,
  ) {
    this.onSpeak = onSpeak ?? null;
    this.onMusicDuck = onMusicDuck ?? null;
  }

  /**
   * Generate an executive briefing from verified workspace data.
   * Eliminates fabricated demo metrics.
   */
  async generateBriefing(
    options?: BriefingOptions,
    agentData?: WorkspaceBriefingData,
  ): Promise<ExecutiveBriefing> {
    const realDataOnly = options?.realDataOnly ?? false;
    const opts: Required<BriefingOptions> = {
      includeVault: options?.includeVault ?? true,
      includeReading: options?.includeReading ?? true,
      includeSchedule: options?.includeSchedule ?? true,
      includeSystem: options?.includeSystem ?? true,
      includeRevenue: realDataOnly ? false : (options?.includeRevenue ?? true),
      includeAds: realDataOnly ? false : (options?.includeAds ?? true),
      includeSupport: realDataOnly ? false : (options?.includeSupport ?? true),
      includeDeveloper: realDataOnly ? false : (options?.includeDeveloper ?? true),
      includeContent: realDataOnly ? false : (options?.includeContent ?? true),
      includeDemo: realDataOnly ? false : (options?.includeDemo ?? false),
      realDataOnly,
      voiceEnabled: options?.voiceEnabled ?? false,
    };

    const greeting = `${formatTime()}, sir. Kevo online. Today is ${formatDate()}.`;
    const chunks: AgentBriefingChunk[] = [];

    // 1. Knowledge & Vault Chunk (Verified Local Workspace Capability)
    if (opts.includeVault) {
      const v = agentData?.vault;
      if (v?.totalNotes != null) {
        const totalNotes = v.totalNotes;
        const recent = v?.recentNotes7d;
        const status = v?.status;
        chunks.push({
          agentName: 'Knowledge (Vault)',
          // A count is all that was measured: not "indexed", no index
          // ready, no knowledge base current.
          greeting: `Vault: ${totalNotes} note${totalNotes === 1 ? '' : 's'}.`,
          details: [
            ...(recent != null
              ? [`${recent} note${recent === 1 ? '' : 's'} modified in the last 7 days.`]
              : []),
            ...(status ? [`Vault health: ${status}.`] : []),
          ],
          recommendation: totalNotes === 0
            ? 'Start by creating or importing your first knowledge note.'
            : 'Ask me to search your notes when you need one.',
          verified: true,
        });
      } else {
        chunks.push({
          agentName: 'Knowledge (Vault)',
          greeting: 'Vault status: not available.',
          details: ['Notes could not be counted.'],
          recommendation: 'Start by creating or importing your first knowledge note.',
          verified: false,
        });
      }
    }

    // 2. Reading Queue Chunk (Verified Local Workspace Capability)
    if (opts.includeReading && agentData?.reading?.pendingItems == null) {
      chunks.push({
        agentName: 'Reading Queue',
        greeting: 'Reading queue: not available.',
        details: ['Reading queue not available.'],
        recommendation: 'Add new articles or books to build your queue.',
        verified: false,
      });
    } else if (opts.includeReading) {
      const q = agentData?.reading;
      const pending = q?.pendingItems ?? 0;
      const inProgress = q?.inProgress ?? 0;
      const estMins = q?.estimatedMinutesRemaining;
      chunks.push({
        agentName: 'Reading Queue',
        greeting: pending > 0
          ? `Reading queue: ${pending} item${pending === 1 ? '' : 's'} waiting.`
          : 'Reading queue: No pending items.',
        details: [
          inProgress > 0
            ? `${inProgress} item${inProgress === 1 ? '' : 's'} currently in progress.`
            : (pending > 0 ? 'Articles and books queued for offline reading.' : 'All reading queues are clear.'),
          ...(estMins != null
            ? [`Estimated reading time: ${estMins} minute${estMins === 1 ? '' : 's'}.`]
            : []),
        ],
        recommendation: pending > 0
          ? 'Say read my queue when you want one read out.'
          : 'Add new articles or books to build your queue.',
        verified: true,
      });
    }

    // 3. Schedule & Reminders Chunk (Verified Local Workspace Capability)
    if (opts.includeSchedule && agentData?.schedule?.remindersToday == null) {
      chunks.push({
        agentName: 'Schedule',
        greeting: 'Schedule: not available.',
        details: ['Reminders not available.'],
        recommendation: 'Ask me to remind you about something and I will keep it here.',
        verified: false,
      });
    } else if (opts.includeSchedule) {
      const s = agentData?.schedule;
      const remindersToday = s?.remindersToday ?? 0;
      const nextTime = s?.nextReminderTime;
      const nextAlarm = s?.nextAlarmTime;
      const briefingScheduled = s?.dailyBriefingScheduled;
      const briefingTime = s?.dailyBriefingTime;
      chunks.push({
        agentName: 'Schedule',
        greeting: remindersToday > 0
          ? `Schedule: ${remindersToday} reminder${remindersToday === 1 ? '' : 's'} scheduled for today.`
          : 'Schedule: No reminders scheduled for today.',
        details: [
          nextTime === undefined ? 'Upcoming reminders: not checked.'
            : nextTime ? `Next reminder at ${nextTime}.` : 'No upcoming reminders.',
          nextAlarm === undefined ? 'Alarms: not checked.'
            : nextAlarm ? `Next alarm at ${nextAlarm}.` : 'No alarms pending.',
          briefingScheduled == null ? 'Daily briefing schedule: not available.'
            : briefingScheduled
              ? `Daily briefing active for ${briefingTime || 'morning'}.`
              : 'Daily briefing is not scheduled.',
        ],
        recommendation: remindersToday > 0
          ? 'Stay on track with today’s commitments.'
          : 'Ask me to remind you about something and I will keep it here.',
        // Verified only when every line above was actually measured.
        verified: nextTime !== undefined && nextAlarm !== undefined && briefingScheduled != null,
      });
    }

    // 4. System & Audio Chunk — whatever was really measured, and only that.
    // Audio used to gate the whole chunk and arrive as an invented "idle",
    // so unmeasured audio was spoken as "No audio is playing" under a
    // Verified badge, and measured memory would have been dropped with it.
    if (opts.includeSystem) {
      const sys = agentData?.system;
      // Guarded here too, not only at the connector: an unknown status word
      // or a NaN reading handed straight in is unmeasured, never Verified.
      const audioStatus = ['idle', 'playing', 'processing'].includes(sys?.audioEngineStatus ?? '')
        ? sys?.audioEngineStatus : undefined;
      const activeTrack = sys?.activeTrack;
      const reading = (v: number | undefined, max: number) =>
        typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined;
      const vol = reading(sys?.volume, 1);
      const mem = reading(sys?.memoryUsedMb, Number.MAX_SAFE_INTEGER);
      const cpu = reading(sys?.cpuLoadPct, 100);
      const measured = Boolean(audioStatus || activeTrack)
        || mem != null || cpu != null || vol != null;
      if (measured) {
        const greeting = activeTrack
          ? `Now playing: ${activeTrack}.`
          : audioStatus ? `Audio engine is ${audioStatus}.`
          : mem != null ? `System memory used: ${Math.round(mem)} MB.`
          : cpu != null ? `Processor use: ${Math.round(cpu)}%.`
          : `Playback volume: ${Math.round((vol ?? 0) * 100)}%.`;
        chunks.push({
          agentName: 'System & Audio',
          greeting,
          details: [
            // Unmeasured audio is named, never "idle" or "no audio".
            ...(!audioStatus && !activeTrack ? ['Audio status: not available.'] : []),
            ...(vol != null ? [`Playback volume: ${Math.round(vol * 100)}%.`] : []),
            // Real readings, measured natively, or said to be unavailable.
            mem != null ? `System memory used: ${Math.round(mem)} MB.` : 'System memory: not available.',
            ...(cpu != null ? [`Processor use: ${Math.round(cpu)}%.`] : []),
          ].filter((d) => d !== greeting), // the card leads with it; do not speak it twice
          recommendation: activeTrack || audioStatus === 'playing'
            ? 'Background audio active.'
            : audioStatus === 'idle' ? 'No audio is playing.'
            : audioStatus === 'processing' ? 'Audio processing is under way.'
            : audioStatus ? 'Audio status as reported.'
            : 'Audio status was not measured.',
          // Something above was actually measured; the rest says so plainly.
          verified: true,
        });
      } else {
        chunks.push({
          agentName: 'System & Audio',
          greeting: 'System status: not available.',
          details: ['Telemetry data not available.'],
          recommendation: 'Say system status and I will measure what I can.',
          verified: false,
        });
      }
    }

    // 5. External Business Telemetry: Revenue (NO fabricated metrics)
    if (opts.includeRevenue && agentData?.revenue) {
      const r = agentData.revenue;
      if (!r.isDemo || opts.includeDemo) {
        const mrrDisplay = `$${(r.mrr / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
        chunks.push({
          agentName: 'Revenue',
          greeting: `Revenue update${r.isDemo ? ' (demo)' : ''}: MRR at ${mrrDisplay}.`,
          details: [
            `${r.newCustomers7d.toLocaleString()} new customers in the last 7 days.`,
            `${r.activeSubscribers.toLocaleString()} active subscribers total.`,
          ],
          recommendation: r.newCustomers7d > 0
            ? 'Customer acquisition is active.'
            : 'Review conversion funnel.',
        });
      }
    }

    // 6. External Business Telemetry: Ads (NO fabricated metrics)
    if (opts.includeAds && agentData?.ads) {
      const a = agentData.ads;
      if (!a.isDemo || opts.includeDemo) {
        const spend = `$${(a.totalSpend / 100).toFixed(2)}`;
        chunks.push({
          agentName: 'Ads',
          greeting: `Ad performance${a.isDemo ? ' (demo)' : ''}: ${spend} spend recorded.`,
          details: [
            `Return on ad spend: ${a.roas.toFixed(1)}x.`,
            `${a.activeCampaigns} active campaign(s) running.`,
          ],
          recommendation: a.roas >= 2
            ? 'ROAS above target. Scale winning campaigns.'
            : 'Monitor ad performance.',
        });
      }
    }

    // 7. Support Telemetry (NO fabricated metrics)
    if (opts.includeSupport && agentData?.support) {
      const s = agentData.support;
      if (!s.isDemo || opts.includeDemo) {
        chunks.push({
          agentName: 'Support',
          greeting: s.greeting,
          details: [
            `${s.summary.open} conversation(s) require attention.`,
            `Satisfaction rating: ${s.summary.satisfactionScore}/5.`,
          ],
          recommendation: s.recommendation,
        });
      }
    }

    // 8. Developer Telemetry (NO fabricated metrics)
    if (opts.includeDeveloper && agentData?.developer) {
      const d = agentData.developer;
      if (!d.isDemo || opts.includeDemo) {
        chunks.push({
          agentName: 'Developer',
          greeting: d.greeting,
          details: [
            `Build status: ${d.health.buildStatus}. ${d.health.testsPassing}/${d.health.testsTotal} tests passing.`,
          ],
          recommendation: d.recommendation,
        });
      }
    }

    // 9. Growth & Content Telemetry (NO fabricated metrics)
    if (opts.includeContent && agentData?.content) {
      const c = agentData.content;
      if (!c.isDemo || opts.includeDemo) {
        chunks.push({
          agentName: 'Growth & Content',
          greeting: c.greeting,
          details: [
            `Weekly reach: ${c.metrics.organicReachEstimate.toLocaleString()}.`,
          ],
          recommendation: c.recommendation,
        });
      }
    }

    const fullText = buildFullText(greeting, chunks);
    const summary = buildSummary(chunks);

    this.lastBriefing = {
      timestamp: Date.now(),
      date: formatDate(),
      greeting,
      chunks,
      fullText,
      summary,
    };

    return this.lastBriefing;
  }

  getLastBriefing(): ExecutiveBriefing | null {
    return this.lastBriefing;
  }

  /**
   * Speak the briefing using TTS. Ducks music while speaking.
   * shortcut: real ducking requires AudioContext GainNode wiring; we use a callback flag here.
   */
  async executeVoiceBriefing(briefing?: ExecutiveBriefing): Promise<void> {
    const b = briefing ?? this.lastBriefing;
    if (!b) throw new Error('No briefing generated yet. Call generateBriefing() first.');
    if (!this.onSpeak) return; // No TTS provider wired
    this.onMusicDuck?.(true);
    try {
      await this.onSpeak(b.fullText);
    } finally {
      this.onMusicDuck?.(false);
    }
  }

  /** Render a compact summary card for the command desk. */
  renderSummaryCard(briefing?: ExecutiveBriefing): HTMLElement {
    const b = briefing ?? this.lastBriefing;
    if (typeof document === 'undefined') {
      const summaryText = b
        ? b.chunks.map(c => `<div class="jarvis-chunk"><strong>${c.agentName}</strong>${c.verified ? ' <span>✓ Verified Local Data</span>' : ''}<p>${c.greeting}</p><p>${c.recommendation}</p></div>`).join('')
        : '<p class="jarvis-dim">No briefing yet. Choose “Morning briefing” to write one.</p>';
      return {
        className: 'jarvis-briefing-card',
        innerHTML: `<div class="jarvis-briefing-card">${summaryText}</div>`,
      } as unknown as HTMLElement;
    }
    const card = document.createElement('div');
    card.className = 'jarvis-briefing-card';
    if (!b) {
      card.innerHTML = '<p class="jarvis-dim">No briefing yet. Choose “Morning briefing” to write one.</p>';
      return card;
    }
    const heading = document.createElement('h3');
    heading.textContent = '📋 Executive Briefing';
    heading.style.cssText = 'margin:0 0 8px;font-size:13px;color:#0af;';
    card.appendChild(heading);

    const dateEl = document.createElement('p');
    dateEl.textContent = b.date;
    dateEl.style.cssText = 'margin:0 0 10px;font-size:11px;opacity:0.6;';
    card.appendChild(dateEl);

    for (const chunk of b.chunks) {
      const section = document.createElement('div');
      section.style.cssText = 'margin-bottom:8px;padding:6px 8px;background:rgba(0,170,255,0.06);border-left:2px solid #0af;border-radius:0 3px 3px 0;';
      const headerRow = document.createElement('div');
      headerRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;';

      const agentName = document.createElement('strong');
      agentName.textContent = chunk.agentName;
      agentName.style.cssText = 'font-size:11px;color:#7de8ff;';
      headerRow.appendChild(agentName);

      if (chunk.verified) {
        const badge = document.createElement('span');
        badge.textContent = '✓ Verified Local Data';
        badge.style.cssText = 'font-size:9px;padding:1px 5px;background:rgba(0,255,170,0.15);color:#00ffaa;border-radius:3px;font-weight:600;';
        headerRow.appendChild(badge);
      }

      const greetingText = document.createElement('p');
      greetingText.textContent = chunk.greeting;
      greetingText.style.cssText = 'margin:2px 0 0;font-size:11px;color:#d0ecff;';

      const rec = document.createElement('p');
      rec.textContent = chunk.recommendation;
      rec.style.cssText = 'margin:3px 0 0;font-size:11px;opacity:0.8;';
      section.append(headerRow, greetingText, rec);
      card.appendChild(section);
    }
    return card;
  }
}
