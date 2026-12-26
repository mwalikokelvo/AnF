package com.coucou.workspace;

/** Plain-JVM check of the Java wake ladder port. Run: javac WakeLadder.java WakeLadderCheck.java, then java com.coucou.workspace.WakeLadderCheck */
public class WakeLadderCheck {
  static void ok(boolean value, String what) { if (!value) throw new AssertionError(what); }
  static void eq(Object actual, Object expected, String what) {
    if (actual == null ? expected != null : !actual.equals(expected))
      throw new AssertionError(what + ": expected " + expected + " but got " + actual);
  }

  public static void main(String[] args) {
    long min = 60_000L;
    // 08:00 commitment; wake 06:30, prep 45, travel 30 (mirrors the shared-core test).
    long commitment = 1_798_099_200_000L; // fixed epoch ms, only differences matter
    long wake = commitment - 90 * min;

    WakeLadder.Plan plan = WakeLadder.planWake(wake, commitment, 45, 30, 0, 10);
    eq(plan.state, "ok", "plan state");
    eq(plan.leaveBy, commitment - 30 * min, "leave-by");
    eq(plan.latestWake, commitment - 75 * min, "latest wake");
    eq(plan.slackMinutes, 15L, "slack");
    ok(plan.missing.isEmpty(), "missing not empty");

    eq(WakeLadder.planWake(wake, commitment, 45, 30, 10, 10).state, "tight", "tight state");
    WakeLadder.Plan late = WakeLadder.planWake(wake + 20 * min, commitment, 45, 30, 10, 10);
    eq(late.state, "late", "late state");
    eq(late.slackMinutes, -15L, "late slack");
    ok(late.summary.contains("15 minutes past"), "late summary");

    WakeLadder.Plan unknown = WakeLadder.planWake(wake, commitment,
        WakeLadder.MISSING_MINUTES, WakeLadder.MISSING_MINUTES, 0, 10);
    eq(unknown.state, "unknown", "unknown state");
    ok(unknown.leaveBy == null && unknown.latestWake == null, "invented leave-by");
    eq(unknown.missing.toString(), "[prep minutes, travel minutes]", "missing names");
    ok(unknown.summary.contains("No leave-by time invented"), "unknown summary");

    WakeLadder.Plan invalid = WakeLadder.planWake(wake, commitment, 10, 10, -5, 10);
    eq(invalid.state, "invalid", "invalid state");
    ok(invalid.leaveBy == null, "invalid leave-by");

    // Escalation: climbs gentle -> briefing -> firm -> loud-repeat, then repeats.
    eq(WakeLadder.nextStage("gentle", false, 0, 2, false).stage, "briefing", "gentle climbs");
    eq(WakeLadder.nextStage("briefing", false, 0, 2, false).stage, "firm", "briefing climbs");
    eq(WakeLadder.nextStage("firm", false, 0, 2, false).stage, "loud-repeat", "firm climbs");
    WakeLadder.Escalation repeat = WakeLadder.nextStage("loud-repeat", false, 0, 2, false);
    eq(repeat.stage, "loud-repeat", "loud repeats");
    eq(repeat.nextInMinutes, 5, "loud delay");
    ok(repeat.reason.contains("does not end in silence"), "loud reason");
    eq(WakeLadder.stageDelayMinutes("gentle"), 3, "gentle delay");
    eq(WakeLadder.stageDelayMinutes("briefing"), 4, "briefing delay");
    eq(WakeLadder.stageDelayMinutes("firm"), 3, "firm delay");

    // A real response stops the ladder from any stage.
    for (String stage : new String[]{"gentle", "briefing", "firm", "loud-repeat"}) {
      WakeLadder.Escalation out = WakeLadder.nextStage(stage, true, 0, 2, false);
      eq(out.stage, "done", "responded stops at " + stage);
      ok(out.nextInMinutes == null, "done has a next delay");
    }

    // Snoozes up to the cap, then the ladder climbs instead.
    WakeLadder.Escalation first = WakeLadder.nextStage("gentle", false, 0, 2, true);
    eq(first.stage, "gentle", "snooze keeps stage");
    eq(first.nextInMinutes, 9, "snooze delay");
    ok(!first.snoozeRefused, "first snooze refused");
    WakeLadder.Escalation capped = WakeLadder.nextStage("gentle", false, 2, 2, true);
    eq(capped.stage, "briefing", "cap climbs");
    ok(capped.snoozeRefused, "cap not refused");
    WakeLadder.Escalation loudSnooze = WakeLadder.nextStage("loud-repeat", false, 0, 2, true);
    eq(loudSnooze.stage, "loud-repeat", "loud snooze keeps ringing");
    ok(loudSnooze.snoozeRefused, "loud snooze not refused");

    // Done is terminal; a snooze spoken as the response still snoozes.
    eq(WakeLadder.nextStage("done", false, 0, 2, false).stage, "done", "done terminal");
    WakeLadder.Escalation spoken = WakeLadder.nextStage("gentle", true, 0, 2, true);
    eq(spoken.stage, "gentle", "spoken snooze stage");
    eq(spoken.nextInMinutes, 9, "spoken snooze delay");

    // Unknown stage is treated as gentle, never crashes or goes silent.
    WakeLadder.Escalation bogus = WakeLadder.nextStage("bogus", false, 0, 2, false);
    eq(bogus.stage, "briefing", "unknown stage climbs from gentle");
    ok(bogus.nextInMinutes != null && bogus.nextInMinutes > 0, "unknown stage silent");

    // Resume after process/phone death: time at a stage counts, deadlines
    // that passed while nothing could ring climb, loud repeats from now.
    long t0 = commitment;
    WakeLadder.Resume midStage = WakeLadder.resumeStage("gentle", t0 + 3 * min, t0 + min);
    eq(midStage.stage, "gentle", "resume mid-stage keeps stage");
    eq(midStage.stageEndsAt, t0 + 3 * min, "resume mid-stage keeps deadline");
    WakeLadder.Resume overdue = WakeLadder.resumeStage("gentle", t0 + 3 * min, t0 + 8 * min);
    eq(overdue.stage, "firm", "resume overdue climbs past briefing");
    eq(overdue.stageEndsAt, t0 + 10 * min, "resume overdue deadline");
    WakeLadder.Resume loud = WakeLadder.resumeStage("firm", t0 + 3 * min, t0 + 90 * min);
    eq(loud.stage, "loud-repeat", "resume long-dead reaches loud");
    eq(loud.stageEndsAt, t0 + 95 * min, "resume loud repeats from now");
    WakeLadder.Resume fresh = WakeLadder.resumeStage("bogus", 0, t0);
    eq(fresh.stage, "gentle", "resume unknown stage is gentle");
    eq(fresh.stageEndsAt, t0 + 3 * min, "resume unknown deadline");

    ok(WakeLadder.snoozeAllowed("gentle", 0), "snooze allowed gentle");
    ok(!WakeLadder.snoozeAllowed("gentle", 2), "snooze allowed at cap");
    ok(!WakeLadder.snoozeAllowed("loud-repeat", 0), "snooze allowed at loud");
    ok(!WakeLadder.snoozeAllowed("done", 0), "snooze allowed when done");

    // Session-bound cancel: an old screen showing session A cannot cancel
    // replacement session B; only the displayed current session may cancel.
    ok(WakeLadder.cancelAllowed(200, 200), "cancel current session refused");
    ok(!WakeLadder.cancelAllowed(200, 100), "stale screen cancelled replacement");
    ok(!WakeLadder.cancelAllowed(200, 0), "unbound cancel allowed");

    // Migration: locked reboot never touches credential-protected legacy
    // state; an authoritative destination is adopted, not overwritten.
    eq(WakeLadder.migrationAction(false, false, true, false),
        WakeLadder.MIGRATION_SKIP_LOCKED, "locked migration not skipped");
    eq(WakeLadder.migrationAction(true, true, true, false),
        WakeLadder.MIGRATION_DONE, "migrated plan re-migrated");
    eq(WakeLadder.migrationAction(true, false, false, false),
        WakeLadder.MIGRATION_DONE, "empty legacy migrated");
    eq(WakeLadder.migrationAction(true, false, true, true),
        WakeLadder.MIGRATION_ADOPT_DESTINATION, "new destination overwritten by legacy");
    eq(WakeLadder.migrationAction(true, false, true, false),
        WakeLadder.MIGRATION_COPY, "legacy plan not copied");
    // Old plan without ringAt rings at wakeAt; snoozed legacy ringAt is kept.
    eq(WakeLadder.migrationRingAt(0, wake), wake, "old plan ringAt not wakeAt");
    eq(WakeLadder.migrationRingAt(wake + 9 * min, wake), wake + 9 * min,
        "snoozed legacy ringAt lost");
    // Legacy is cleared only when every durable step succeeded; a failed or
    // interrupted commit at any point preserves the original record.
    ok(WakeLadder.legacyClearAllowed(true, true, true, true),
        "verified migration cannot clear legacy");
    ok(!WakeLadder.legacyClearAllowed(false, true, true, true),
        "legacy cleared after failed copy commit");
    ok(!WakeLadder.legacyClearAllowed(true, false, true, true),
        "legacy cleared without verification");
    ok(!WakeLadder.legacyClearAllowed(true, true, false, true),
        "legacy cleared after failed briefing commit");
    ok(!WakeLadder.legacyClearAllowed(true, true, true, false),
        "legacy cleared after failed migrated-flag commit");

    // Private briefing speech: installed local voice only, never network.
    ok(WakeLadder.localVoiceUsable(false, false, false), "local voice refused");
    ok(!WakeLadder.localVoiceUsable(true, false, false), "network voice allowed");
    ok(!WakeLadder.localVoiceUsable(false, true, false), "uninstalled voice allowed");
    ok(!WakeLadder.localVoiceUsable(false, false, true),
        "network-synthesis voice allowed");

    System.out.println("Wake ladder passed: plan back-timing, missing-input honesty, escalation, snooze cap, responded stop, session-bound cancel, migration safety, local-only voice.");
  }
}
