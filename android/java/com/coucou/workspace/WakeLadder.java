package com.coucou.workspace;

import java.util.ArrayList;
import java.util.List;

/**
 * Pure Java port of shared/domain/wake-ladder.ts (merged in #485).
 * No Android imports, no clock of its own: callers pass epoch milliseconds in.
 * Back-times a morning from supplied facts only (never invents leave-by) and
 * escalates gentle -> briefing -> firm -> loud-repeat until a real response.
 * Snoozes are capped; past the cap, and at the loud stage, the ladder climbs
 * or repeats instead of going silent.
 */
public final class WakeLadder {
  private WakeLadder() {}

  public static final String GENTLE = "gentle";
  public static final String BRIEFING = "briefing";
  public static final String FIRM = "firm";
  public static final String LOUD_REPEAT = "loud-repeat";
  public static final String DONE = "done";
  public static final int DEFAULT_MAX_SNOOZES = 2;
  public static final int SNOOZE_MINUTES = 9;
  private static final long MINUTE_MS = 60_000L;
  private static final String[] STAGE_ORDER = {GENTLE, BRIEFING, FIRM, LOUD_REPEAT};

  /** Sentinel for "input not supplied" in the long/int plan inputs. */
  public static final long MISSING_TIME = Long.MIN_VALUE;
  public static final int MISSING_MINUTES = Integer.MIN_VALUE;

  public static final class Plan {
    public final String state; // ok | tight | late | unknown | invalid
    public final Long leaveBy;
    public final Long latestWake;
    public final Long slackMinutes;
    public final List<String> missing;
    public final String summary;

    Plan(String state, Long leaveBy, Long latestWake, Long slackMinutes,
         List<String> missing, String summary) {
      this.state = state;
      this.leaveBy = leaveBy;
      this.latestWake = latestWake;
      this.slackMinutes = slackMinutes;
      this.missing = missing;
      this.summary = summary;
    }
  }

  /**
   * @param wakeAt planned wake, epoch ms (MISSING_TIME when absent)
   * @param firstCommitmentAt first commitment, epoch ms (MISSING_TIME when absent)
   * @param prepMinutes minutes to get ready (MISSING_MINUTES when absent)
   * @param travelMinutes minutes of travel (MISSING_MINUTES when absent)
   * @param bufferMinutes safety margin, 0 when none
   * @param tightSlackMinutes slack at or below this counts as tight (default 10)
   */
  public static Plan planWake(long wakeAt, long firstCommitmentAt, int prepMinutes,
                              int travelMinutes, int bufferMinutes, int tightSlackMinutes) {
    List<String> missing = new ArrayList<>();
    if (wakeAt == MISSING_TIME) missing.add("wake time");
    if (firstCommitmentAt == MISSING_TIME) missing.add("first commitment");
    if (prepMinutes < 0) missing.add("prep minutes");
    if (travelMinutes < 0) missing.add("travel minutes");
    if (bufferMinutes < 0 || tightSlackMinutes < 0) {
      return new Plan("invalid", null, null, null, missing,
          "Wake plan is invalid: buffer and tight-slack minutes must be zero or more.");
    }
    if (!missing.isEmpty()) {
      return new Plan("unknown", null, null, null, missing,
          "Wake plan incomplete: missing " + join(missing) + ". No leave-by time invented.");
    }
    long leaveBy = firstCommitmentAt - (long) (travelMinutes + bufferMinutes) * MINUTE_MS;
    long latestWake = leaveBy - (long) prepMinutes * MINUTE_MS;
    double slackExact = (latestWake - wakeAt) / (double) MINUTE_MS;
    long slackMinutes = Math.round(slackExact);
    String state = slackExact < 0 ? "late" : slackExact <= tightSlackMinutes ? "tight" : "ok";
    String summary;
    if ("late".equals(state)) {
      summary = "Planned wake is " + Math.max(1, -slackMinutes)
          + " minutes past the latest wake that fits prep and travel.";
    } else if ("tight".equals(state)) {
      summary = "Wake plan is tight: " + slackMinutes
          + " minutes of slack before prep and travel.";
    } else {
      summary = "Wake plan fits with " + slackMinutes + " minutes of slack.";
    }
    return new Plan(state, leaveBy, latestWake, slackMinutes, missing, summary);
  }

  public static final class Escalation {
    public final String stage;
    /** Minutes to wait at the returned stage before escalating; null when done. */
    public final Integer nextInMinutes;
    public final boolean snoozeRefused;
    public final String reason;

    Escalation(String stage, Integer nextInMinutes, boolean snoozeRefused, String reason) {
      this.stage = stage;
      this.nextInMinutes = nextInMinutes;
      this.snoozeRefused = snoozeRefused;
      this.reason = reason;
    }
  }

  /** Minutes a stage rings before the ladder climbs; loud-repeat repeats. */
  public static int stageDelayMinutes(String stage) {
    if (GENTLE.equals(stage)) return 3;
    if (BRIEFING.equals(stage)) return 4;
    if (FIRM.equals(stage)) return 3;
    return 5; // loud-repeat (and anything unknown treated as the loud end)
  }

  public static final class Resume {
    public final String stage;
    public final long stageEndsAt;
    Resume(String stage, long stageEndsAt) {
      this.stage = stage;
      this.stageEndsAt = stageEndsAt;
    }
  }

  /**
   * Where a ringing ladder should resume after the process or phone died.
   * Time already spent at a stage counts: a stage whose deadline passed
   * while nothing could ring climbs instead of restarting its full delay,
   * and the loud stage repeats from now rather than ending in silence.
   */
  public static Resume resumeStage(String stage, long stageEndsAt, long now) {
    String current = isStage(stage) ? stage : GENTLE;
    if (stageEndsAt <= 0) {
      return new Resume(current, now + stageDelayMinutes(current) * MINUTE_MS);
    }
    if (now < stageEndsAt) return new Resume(current, stageEndsAt);
    long endsAt = stageEndsAt;
    while (now >= endsAt && !LOUD_REPEAT.equals(current)) {
      int index = 0;
      for (int i = 0; i < STAGE_ORDER.length; i++) {
        if (STAGE_ORDER[i].equals(current)) index = i;
      }
      current = STAGE_ORDER[Math.min(index + 1, STAGE_ORDER.length - 1)];
      endsAt += stageDelayMinutes(current) * MINUTE_MS;
    }
    if (LOUD_REPEAT.equals(current) && now >= endsAt) {
      endsAt = now + stageDelayMinutes(LOUD_REPEAT) * MINUTE_MS;
    }
    return new Resume(current, endsAt);
  }

  /**
   * A cancel may only act on the alarm session the cancelling surface is
   * actually displaying. An old wake screen or card left over from a
   * replaced alarm (session A) must never cancel its replacement (B).
   */
  public static boolean cancelAllowed(long currentSession, long displayedSession) {
    return displayedSession != 0 && displayedSession == currentSession;
  }

  // Migration of the pre-Direct-Boot credential-protected plan into
  // device-protected storage. The legacy record is the only copy until the
  // destination copy is committed and verified, so it is cleared last.
  public static final String MIGRATION_SKIP_LOCKED = "skip-locked";
  public static final String MIGRATION_DONE = "done";
  public static final String MIGRATION_COPY = "copy";
  public static final String MIGRATION_ADOPT_DESTINATION = "adopt-destination";

  public static String migrationAction(boolean userUnlocked, boolean alreadyMigrated,
                                       boolean legacyHasState,
                                       boolean destinationAuthoritative) {
    if (!userUnlocked) return MIGRATION_SKIP_LOCKED;
    if (alreadyMigrated) return MIGRATION_DONE;
    if (!legacyHasState) return MIGRATION_DONE;
    if (destinationAuthoritative) return MIGRATION_ADOPT_DESTINATION;
    return MIGRATION_COPY;
  }

  /** Old plans have no ringAt; a snoozed legacy ringAt must survive as-is. */
  public static long migrationRingAt(long legacyRingAt, long legacyWakeAt) {
    return legacyRingAt > 0 ? legacyRingAt : legacyWakeAt;
  }

  /**
   * The legacy record may be cleared only after the destination copy
   * committed, was read back and verified, the private briefing line was
   * stored, and the migrated flag itself committed. Any failure preserves
   * the original so the next attempt retries from intact data.
   */
  public static boolean legacyClearAllowed(boolean copyCommitted, boolean copyVerified,
                                           boolean briefingCommitted,
                                           boolean migratedFlagCommitted) {
    return copyCommitted && copyVerified && briefingCommitted && migratedFlagCommitted;
  }

  /**
   * The spoken briefing is private user text: it may only be synthesised by
   * an installed voice that needs no network. Anything else (network voice,
   * voice data not installed, network-synthesis feature) falls back to tone
   * instead of sending the briefing to a remote speech service.
   */
  public static boolean localVoiceUsable(boolean networkConnectionRequired,
                                         boolean voiceDataNotInstalled,
                                         boolean networkSynthesisFeature) {
    return !networkConnectionRequired && !voiceDataNotInstalled
        && !networkSynthesisFeature;
  }

  public static boolean snoozeAllowed(String stage, int snoozes) {
    return isStage(stage) && !LOUD_REPEAT.equals(stage)
        && Math.max(0, snoozes) < DEFAULT_MAX_SNOOZES;
  }

  public static boolean isStage(String stage) {
    for (String known : STAGE_ORDER) if (known.equals(stage)) return true;
    return false;
  }

  /**
   * One ladder step, mirroring nextWakeStage in the shared core.
   *
   * @param stage current stage; unknown values are treated as gentle
   * @param responded true only when the user actually responded (tapped awake)
   * @param snoozes snoozes already taken this morning
   * @param maxSnoozes snooze cap before the ladder climbs instead
   * @param snoozeRequested true when the user asked to snooze at this stage
   */
  public static Escalation nextStage(String stage, boolean responded, int snoozes,
                                     int maxSnoozes, boolean snoozeRequested) {
    if (DONE.equals(stage) && !snoozeRequested) {
      return new Escalation(DONE, null, false, "Wake ladder already done; it does not restart.");
    }
    if (responded && !snoozeRequested) {
      return new Escalation(DONE, null, false, "Response received; wake ladder stops.");
    }
    String current = isStage(stage) ? stage : GENTLE;
    int taken = Math.max(0, snoozes);
    int cap = maxSnoozes < 0 ? DEFAULT_MAX_SNOOZES : maxSnoozes;
    if (snoozeRequested && taken < cap && !LOUD_REPEAT.equals(current)) {
      return new Escalation(current, SNOOZE_MINUTES, false,
          "Snooze " + (taken + 1) + " of " + cap + "; same stage repeats in "
              + SNOOZE_MINUTES + " minutes.");
    }
    boolean snoozeRefused = snoozeRequested;
    int index = 0;
    for (int i = 0; i < STAGE_ORDER.length; i++) if (STAGE_ORDER[i].equals(current)) index = i;
    String next = STAGE_ORDER[Math.min(index + 1, STAGE_ORDER.length - 1)];
    String reason;
    if (snoozeRefused) {
      reason = LOUD_REPEAT.equals(current)
          ? "No snooze at the loud stage; it repeats until a response."
          : "Snooze cap reached; ladder climbs instead of snoozing again.";
    } else if (LOUD_REPEAT.equals(next) && LOUD_REPEAT.equals(current)) {
      reason = "No response yet; loud stage repeats. The alarm does not end in silence.";
    } else {
      reason = "No response at " + current + "; climbing to " + next + ".";
    }
    return new Escalation(next, stageDelayMinutes(next), snoozeRefused, reason);
  }

  private static String join(List<String> parts) {
    StringBuilder out = new StringBuilder();
    for (int i = 0; i < parts.size(); i++) {
      if (i > 0) out.append(", ");
      out.append(parts.get(i));
    }
    return out.toString();
  }
}
