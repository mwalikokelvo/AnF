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
    (s) => Number.isFinite(s.startedAt) && (s.endedAt === null || s.endedAt >= s.startedAt),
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
  let totalMs = 0;
  let longestMs = 0;
  let interruptions = 0;
  for (const s of valid) {
    const end = s.endedAt === null ? now : s.endedAt;
    const span = Math.max(0, end - s.startedAt);
    totalMs += span;
    longestMs = Math.max(longestMs, span);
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
