// Focus-session receipt: real totals only.
// A receipt is computed from actual session events. No streaks, scores, or
// productivity claims are invented; with no sessions the receipt says so.
// Engine only until wired into a panel; device UNVERIFIED.

export interface FocusSession {
  startedAt: number; // epoch ms
  endedAt: number | null; // null while running
  interruptions: number;
}

export interface FocusReceipt {
  sessions: number;
  focusedMinutes: number;
  interruptions: number;
  longestMinutes: number;
  empty: boolean;
  label: string;
}

export function focusReceipt(sessions: FocusSession[], now: number): FocusReceipt {
  const valid = sessions.filter(
    (s) =>
      Number.isFinite(s.startedAt) &&
      s.startedAt <= now &&
      (s.endedAt === null || (Number.isFinite(s.endedAt) && s.endedAt >= s.startedAt)) &&
      Number.isFinite(s.interruptions),
  );
  if (valid.length === 0) {
    return {
      sessions: 0,
      focusedMinutes: 0,
      interruptions: 0,
      longestMinutes: 0,
      empty: true,
      label: 'No focus sessions recorded yet.',
    };
  }
  let longestMs = 0;
  let interruptions = 0;
  // Union intervals so overlapping sessions never double-count time.
  // Every end is capped at now: future time is never reported as focused.
  const intervals = valid
    .map((s) => [s.startedAt, Math.min(s.endedAt === null ? now : s.endedAt, now)] as const)
    .sort((a, b) => a[0] - b[0]);
  let totalMs = 0;
  let curStart = intervals[0][0];
  let curEnd = intervals[0][1];
  for (const [start, end] of intervals.slice(1)) {
    if (start <= curEnd) {
      curEnd = Math.max(curEnd, end);
    } else {
      totalMs += curEnd - curStart;
      curStart = start;
      curEnd = end;
    }
  }
  totalMs += curEnd - curStart;
  for (const s of valid) {
    const end = Math.min(s.endedAt === null ? now : s.endedAt, now);
    longestMs = Math.max(longestMs, Math.max(0, end - s.startedAt));
    interruptions += Math.max(0, Math.floor(s.interruptions) || 0);
  }
  const focusedMinutes = Math.floor(totalMs / 60000);
  return {
    sessions: valid.length,
    focusedMinutes,
    interruptions,
    longestMinutes: Math.floor(longestMs / 60000),
    empty: false,
    label: `${valid.length} session(s), ${focusedMinutes} focused minute(s), ${interruptions} interruption(s).`,
  };
}
