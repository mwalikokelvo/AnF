package com.coucou.workspace;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Persists one wake alarm and owns its AlarmManager registration.
 *
 * Exactness is honest: on Android 12+ the alarm is only claimed as set when
 * SCHEDULE_EXACT_ALARM is actually granted (canScheduleExactAlarms). Without
 * it nothing is scheduled and the caller is told to open the system Settings
 * screen (ACTION_REQUEST_SCHEDULE_EXACT_ALARM) — never a silent inexact alarm
 * dressed up as exact. USE_EXACT_ALARM is deliberately not declared: it is
 * auto-granted and reserved by policy for alarm-clock/calendar apps; the
 * user-granted SCHEDULE_EXACT_ALARM flow is the honest route here.
 *
 * The alarm itself uses setAlarmClock, so it shows as the next alarm clock,
 * is exempt from Doze deferral, and fires WakeReceiver at the exact time.
 */
public final class WakeScheduler {
  private WakeScheduler() {}

  static final String PREFS = "anf-wake";
  static final String ACTION_FIRE = "com.coucou.workspace.WAKE_FIRE";
  private static final int REQUEST_FIRE = 7101;
  private static final int REQUEST_SHOW = 7102;
  /** A wake missed while the phone was off still rings if it is this recent. */
  private static final long MISSED_RING_WINDOW_MS = 4L * 60 * 60 * 1000;

  static SharedPreferences prefs(Context context) {
    return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
  }

  public static boolean canScheduleExact(Context context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
    AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    return alarms != null && alarms.canScheduleExactAlarms();
  }

  public static boolean canUseFullScreenIntent(Context context) {
    if (Build.VERSION.SDK_INT < 34) return true;
    NotificationManager notifications =
        (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    return notifications != null && notifications.canUseFullScreenIntent();
  }

  public static void openExactAlarmSettings(Context context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
    Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
        Uri.parse("package:" + context.getPackageName()));
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    context.startActivity(intent);
  }

  public static void openFullScreenSettings(Context context) {
    if (Build.VERSION.SDK_INT < 34) return;
    Intent intent = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
        Uri.parse("package:" + context.getPackageName()));
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    context.startActivity(intent);
  }

  private static PendingIntent fireIntent(Context context) {
    Intent intent = new Intent(context, WakeReceiver.class).setAction(ACTION_FIRE);
    return PendingIntent.getBroadcast(context, REQUEST_FIRE, intent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  private static PendingIntent showIntent(Context context) {
    Intent intent = new Intent(context, WakeActivity.class)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    return PendingIntent.getActivity(context, REQUEST_SHOW, intent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  /**
   * Validate, persist and schedule. Returns a status JSON object; on any
   * refusal "scheduled" is false and "error" says plainly why.
   */
  public static JSONObject set(Context context, JSONObject input) {
    JSONObject out = new JSONObject();
    try {
      long wakeAt = input.optLong("wakeAt", 0);
      long now = System.currentTimeMillis();
      if (wakeAt <= now) {
        return refuse(out, "Wake time must be in the future. Nothing was scheduled.");
      }
      if (wakeAt > now + 366L * 24 * 60 * 60 * 1000) {
        return refuse(out, "Wake time is more than a year away. Nothing was scheduled.");
      }
      long commitmentAt = input.optLong("firstCommitmentAt", 0);
      int prep = input.has("prepMinutes") ? input.optInt("prepMinutes", -1) : -1;
      int travel = input.has("travelMinutes") ? input.optInt("travelMinutes", -1) : -1;
      int buffer = input.optInt("bufferMinutes", 0);
      if (prep > 24 * 60 || travel > 24 * 60 || buffer < 0 || buffer > 24 * 60) {
        return refuse(out, "Prep, travel and buffer must each be between 0 and 1440 minutes.");
      }
      String briefing = input.optString("briefing", "").trim();
      if (briefing.length() > 600) briefing = briefing.substring(0, 600);
      WakeLadder.Plan plan = WakeLadder.planWake(wakeAt,
          commitmentAt > 0 ? commitmentAt : WakeLadder.MISSING_TIME,
          prep, travel, buffer, 10);
      if ("invalid".equals(plan.state)) return refuse(out, plan.summary);
      if (!canScheduleExact(context)) {
        out.put("scheduled", false);
        out.put("needsExactAlarmPermission", true);
        out.put("error", "Exact alarms are not allowed for AnF yet, so no wake alarm was "
            + "scheduled. Allow \"Alarms & reminders\" for AnF in Settings, then set it again.");
        return out;
      }
      prefs(context).edit()
          .putBoolean("active", true)
          .putBoolean("ringing", false)
          .putLong("wakeAt", wakeAt)
          .putLong("firstCommitmentAt", commitmentAt)
          .putInt("prepMinutes", prep)
          .putInt("travelMinutes", travel)
          .putInt("bufferMinutes", buffer)
          .putString("briefing", briefing)
          .putString("summary", plan.summary)
          .putString("stage", WakeLadder.GENTLE)
          .putInt("snoozes", 0)
          .apply();
      scheduleAt(context, wakeAt);
      out.put("scheduled", true);
      out.put("message", "Wake alarm set. " + plan.summary);
      return status(context, out);
    } catch (JSONException e) {
      return refuseQuiet(out, "Wake request could not be read. Nothing was scheduled.");
    }
  }

  /** Register the exact alarm clock for a persisted wake (also used on boot). */
  static void scheduleAt(Context context, long wakeAt) {
    AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    if (alarms == null) return;
    alarms.setAlarmClock(new AlarmManager.AlarmClockInfo(wakeAt, showIntent(context)),
        fireIntent(context));
  }

  static void cancelAlarm(Context context) {
    AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    if (alarms != null) alarms.cancel(fireIntent(context));
  }

  public static JSONObject cancel(Context context) {
    cancelAlarm(context);
    prefs(context).edit().putBoolean("active", false).putBoolean("ringing", false)
        .putString("stage", WakeLadder.DONE).apply();
    try {
      Intent stop = new Intent(context, WakeService.class).setAction(WakeService.ACTION_STOP);
      context.startService(stop);
    } catch (IllegalStateException ignored) {
      // App in background: the persisted state above already stops any
      // future ring, and a running service stops itself on its next stage.
    }
    JSONObject out = new JSONObject();
    try {
      out.put("scheduled", false);
      out.put("message", "Wake alarm cancelled.");
    } catch (JSONException ignored) {}
    return status(context, out);
  }

  /**
   * Re-register the persisted alarm after boot / time change / app update.
   * A wake that passed while the phone was off rings now if it is recent;
   * an old one is cleared instead of ringing hours late without explanation.
   */
  public static void reschedulePersisted(Context context) {
    SharedPreferences store = prefs(context);
    if (!store.getBoolean("active", false)) return;
    long wakeAt = store.getLong("wakeAt", 0);
    long now = System.currentTimeMillis();
    if (wakeAt > now) {
      if (canScheduleExact(context)) scheduleAt(context, wakeAt);
      // Without exact-alarm permission the persisted plan stays visible in
      // status (needsExactAlarmPermission) instead of pretending to be set.
      return;
    }
    if (wakeAt > 0 && now - wakeAt <= MISSED_RING_WINDOW_MS
        && !WakeLadder.DONE.equals(store.getString("stage", WakeLadder.GENTLE))) {
      WakeReceiver.startRinging(context);
      return;
    }
    store.edit().putBoolean("active", false).putBoolean("ringing", false)
        .putString("stage", WakeLadder.DONE).apply();
  }

  public static JSONObject status(Context context) {
    return status(context, new JSONObject());
  }

  static JSONObject status(Context context, JSONObject out) {
    SharedPreferences store = prefs(context);
    try {
      boolean active = store.getBoolean("active", false);
      long wakeAt = store.getLong("wakeAt", 0);
      long commitmentAt = store.getLong("firstCommitmentAt", 0);
      int prep = store.getInt("prepMinutes", -1);
      int travel = store.getInt("travelMinutes", -1);
      int buffer = store.getInt("bufferMinutes", 0);
      WakeLadder.Plan plan = WakeLadder.planWake(
          wakeAt > 0 ? wakeAt : WakeLadder.MISSING_TIME,
          commitmentAt > 0 ? commitmentAt : WakeLadder.MISSING_TIME,
          prep, travel, buffer, 10);
      out.put("active", active);
      out.put("ringing", store.getBoolean("ringing", false));
      out.put("wakeAt", wakeAt);
      out.put("firstCommitmentAt", commitmentAt);
      out.put("prepMinutes", prep);
      out.put("travelMinutes", travel);
      out.put("bufferMinutes", buffer);
      out.put("briefing", store.getString("briefing", ""));
      out.put("stage", store.getString("stage", WakeLadder.DONE));
      out.put("snoozes", store.getInt("snoozes", 0));
      out.put("maxSnoozes", WakeLadder.DEFAULT_MAX_SNOOZES);
      out.put("planState", plan.state);
      out.put("leaveBy", plan.leaveBy == null ? 0 : plan.leaveBy);
      out.put("latestWake", plan.latestWake == null ? 0 : plan.latestWake);
      out.put("slackMinutes", plan.slackMinutes == null ? JSONObject.NULL : plan.slackMinutes);
      out.put("summary", plan.summary);
      out.put("canScheduleExact", canScheduleExact(context));
      out.put("needsExactAlarmPermission", active && !canScheduleExact(context));
      out.put("canUseFullScreenIntent", canUseFullScreenIntent(context));
      if (!out.has("scheduled")) out.put("scheduled", active && canScheduleExact(context));
    } catch (JSONException ignored) {}
    return out;
  }

  private static JSONObject refuse(JSONObject out, String error) throws JSONException {
    out.put("scheduled", false);
    out.put("error", error);
    return out;
  }

  private static JSONObject refuseQuiet(JSONObject out, String error) {
    try { return refuse(out, error); } catch (JSONException ignored) { return out; }
  }
}
