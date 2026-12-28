package com.coucou.workspace;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.UserManager;
import android.provider.Settings;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Persists one wake alarm and owns its AlarmManager registrations.
 *
 * Exactness is honest: on Android 12+ the alarm is only claimed as set when
 * SCHEDULE_EXACT_ALARM is actually granted (canScheduleExactAlarms) and the
 * registration call itself succeeded. Without the grant nothing new is
 * scheduled and the caller is told to open the system Settings screen
 * (ACTION_REQUEST_SCHEDULE_EXACT_ALARM) — never a silent inexact alarm
 * dressed up as exact. USE_EXACT_ALARM is deliberately not declared: it is
 * auto-granted and reserved by policy for alarm-clock/calendar apps; the
 * user-granted SCHEDULE_EXACT_ALARM flow is the honest route here.
 * Revoking the permission deletes registered exact alarms, so the grant
 * broadcast, boot/clock/package receivers, app resume and every status read
 * re-register a future persisted alarm instead of trusting a stale flag.
 *
 * Scheduling state lives in device-protected storage so a Direct Boot
 * (locked, file-encrypted) reboot can re-arm and ring before first unlock.
 * The optional spoken briefing line is user text, so it stays in
 * credential-protected storage and is simply absent before first unlock.
 *
 * wakeAt is the planned wake the user chose; ringAt is when the alarm next
 * actually rings (the same, until a snooze moves ringAt). A session id is
 * bumped on every set/cancel/responded so a stale notification, wake screen
 * or escalation timer from a replaced alarm can never act on the new one.
 */
public final class WakeScheduler {
  private WakeScheduler() {}

  static final String PREFS = "anf-wake";
  private static final String PRIVATE_PREFS = "anf-wake-private";
  static final String ACTION_FIRE = "com.coucou.workspace.WAKE_FIRE";
  static final String ACTION_CLIMB = "com.coucou.workspace.WAKE_CLIMB";
  static final String EXTRA_SESSION = "wakeSession";
  static final String EXTRA_STAGE_ENDS_AT = "wakeStageEndsAt";
  static final String CHANNEL = "anf-wake";
  private static final int REQUEST_FIRE = 7101;
  private static final int REQUEST_SHOW = 7102;
  private static final int REQUEST_CLIMB = 7107;
  /** A wake missed while the phone was off still rings if it is this recent. */
  private static final long MISSED_RING_WINDOW_MS = 4L * 60 * 60 * 1000;

  // ---------------------------------------------------------------- storage

  static boolean userUnlocked(Context context) {
    UserManager users = (UserManager) context.getSystemService(Context.USER_SERVICE);
    return users == null || users.isUserUnlocked();
  }

  private static final java.util.Set<String> KNOWN_KEYS = new java.util.HashSet<>(
      java.util.Arrays.asList("active", "ringing", "sessionId", "wakeAt", "ringAt",
          "registeredRingAt", "firstCommitmentAt", "prepMinutes", "travelMinutes",
          "bufferMinutes", "summary", "stage", "stageEndsAt", "snoozes",
          "ringRetryCount", "ringRetryAt", "wakeLocal", "commitmentLocal",
          "originalAlarmVolume", "lastSetAlarmVolume", "migrated"));

  private static boolean putTyped(SharedPreferences.Editor editor, String key, Object value) {
    if (value instanceof Boolean) editor.putBoolean(key, (Boolean) value);
    else if (value instanceof Long) editor.putLong(key, (Long) value);
    else if (value instanceof Integer) editor.putInt(key, (Integer) value);
    else if (value instanceof String) editor.putString(key, (String) value);
    else return false;
    return true;
  }

  /**
   * Device-protected scheduling state; migrates the pre-Direct-Boot
   * credential-protected copy once. Migration is complete only after
   * the destination copy has committed AND been read back verified, the
   * private briefing line has committed, and the migrated flag itself has
   * committed. Keep the credential-protected original as recovery data;
   * the marker prevents it reviving an already migrated or replaced plan
   * even if a failed write leaves the marker visible in memory. ringAt is
   * initialised from the actual legacy value (a snoozed ring survives; old plans without ringAt ring at
   * wakeAt). Before first unlock nothing here touches credential storage.
   */
  static synchronized SharedPreferences prefs(Context context) {
    SharedPreferences store = context.createDeviceProtectedStorageContext()
        .getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    if (!userUnlocked(context)) return store;
    SharedPreferences legacy = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    java.util.Map<String, ?> legacyAll = legacy.getAll();
    if (store.getBoolean("migrated", false)) {
      // A cached marker is not proof of a durable commit. In particular a
      // failed marker write may still be visible in memory. Never clear
      // legacy on this path; the marker prevents it resurrecting anything.
      return store;
    }
    long legacySession = legacyAll.get("sessionId") instanceof Long
        ? (Long) legacyAll.get("sessionId") : 0;
    long legacyWakeAt = legacyAll.get("wakeAt") instanceof Long
        ? (Long) legacyAll.get("wakeAt") : 0;
    long legacyRingAt = legacyAll.get("ringAt") instanceof Long
        ? (Long) legacyAll.get("ringAt") : 0;
    long expectedRingAt = WakeLadder.migrationRingAt(legacyRingAt, legacyWakeAt);
    boolean destinationAuthoritative = store.contains("active")
        && (store.getLong("sessionId", 0) != legacySession
            || store.getBoolean("active", false)
                != Boolean.TRUE.equals(legacyAll.get("active"))
            || store.getLong("wakeAt", 0) != legacyWakeAt
            || store.getLong("ringAt", store.getLong("wakeAt", 0)) != expectedRingAt
            || store.getBoolean("ringing", false)
                != Boolean.TRUE.equals(legacyAll.get("ringing"))
            || store.getInt("snoozes", 0)
                != (legacyAll.get("snoozes") instanceof Integer
                    ? (Integer) legacyAll.get("snoozes") : 0));
    String action = WakeLadder.migrationAction(true, false,
        !legacyAll.isEmpty(), destinationAuthoritative);
    if (WakeLadder.MIGRATION_DONE.equals(action)) {
      store.edit().putBoolean("migrated", true).commit();
      return store;
    }
    Object legacyBriefing = legacyAll.get("briefing");
    if (legacyBriefing != null && !(legacyBriefing instanceof String)) {
      return store; // corrupt private line: preserve legacy, retry later
    }
    boolean copyCommitted = true;
    boolean copyVerified = true;
    if (WakeLadder.MIGRATION_COPY.equals(action)) {
      SharedPreferences.Editor copy = store.edit();
      for (java.util.Map.Entry<String, ?> entry : legacyAll.entrySet()) {
        if ("briefing".equals(entry.getKey()) || "migrated".equals(entry.getKey())) {
          continue;
        }
        if (!putTyped(copy, entry.getKey(), entry.getValue())
            && KNOWN_KEYS.contains(entry.getKey())) {
          return store; // known key with a corrupt type: preserve legacy
        }
      }
      copy.putLong("ringAt", expectedRingAt);
      copyCommitted = copy.commit();
      if (copyCommitted) {
        java.util.Map<String, ?> written = store.getAll();
        for (java.util.Map.Entry<String, ?> entry : legacyAll.entrySet()) {
          if ("briefing".equals(entry.getKey()) || "migrated".equals(entry.getKey())) {
            continue;
          }
          if (KNOWN_KEYS.contains(entry.getKey())
              && !entry.getValue().equals(written.get(entry.getKey()))) {
            copyVerified = false;
          }
        }
        if (!Long.valueOf(expectedRingAt).equals(written.get("ringAt"))) {
          copyVerified = false;
        }
      }
    }
    if (!copyCommitted || !copyVerified) return store;
    // A different authoritative plan owns its own private line, including
    // an intentionally empty line. Do not copy or clear it from legacy.
    boolean copying = WakeLadder.MIGRATION_COPY.equals(action);
    boolean briefingCommitted = !copying || legacySession == 0
        || !Boolean.TRUE.equals(legacyAll.get("active"))
        || (legacyBriefing instanceof String
        ? storeBriefing(context, legacySession, (String) legacyBriefing)
        : clearBriefing(context, legacySession));
    if (!briefingCommitted) return store;
    boolean migratedFlagCommitted = store.edit().putBoolean("migrated", true).commit();
    if (!migratedFlagCommitted) {
      // commit(false) can still mutate the cached map. Remove that marker so
      // a later read can retry; retain the original even if removal fails.
      store.edit().remove("migrated").commit();
    }
    return store;
  }

  /** Credential-protected storage, or null before first unlock. */
  private static SharedPreferences privatePrefs(Context context) {
    if (!userUnlocked(context)) return null;
    return context.getSharedPreferences(PRIVATE_PREFS, Context.MODE_PRIVATE);
  }

  static String briefingText(Context context) {
    return briefingText(context, null);
  }

  static synchronized String briefingText(Context context, Long expectedSession) {
    SharedPreferences store = privatePrefs(context);
    if (store == null) return "";
    SharedPreferences plan = context.createDeviceProtectedStorageContext()
        .getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    java.util.Map<String, ?> current = plan.getAll();
    java.util.Map<String, ?> privateLine = store.getAll();
    Object session = current.get("sessionId");
    // The plan and credential-protected text are separate commits. An
    // interrupted replacement must not speak a previous plan's line. An
    // untagged line has no provable owner, so use the tone fallback.
    if (!Boolean.TRUE.equals(current.get("active")) || !(session instanceof Long)
        || (Long) session == 0 || (expectedSession != null && !session.equals(expectedSession))
        || !session.equals(privateLine.get("briefingSession"))) return "";
    Object briefing = privateLine.get("briefing");
    return briefing instanceof String ? (String) briefing : "";
  }

  // All session-changing scheduler entry points and migration share the
  // class monitor. Recheck the immutable owner before writing private data.
  private static boolean ownsBriefing(Context context, long session) {
    SharedPreferences plan = context.createDeviceProtectedStorageContext()
        .getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    java.util.Map<String, ?> current = plan.getAll();
    return session != 0 && Boolean.TRUE.equals(current.get("active"))
        && Long.valueOf(session).equals(current.get("sessionId"));
  }

  private static synchronized boolean storeBriefing(Context context, long session, String briefing) {
    SharedPreferences store = privatePrefs(context);
    return store != null && ownsBriefing(context, session) && store.edit().putString("briefing", briefing)
        .putLong("briefingSession", session).commit();
  }

  private static synchronized boolean clearBriefing(Context context, long session) {
    SharedPreferences store = privatePrefs(context);
    return store != null && ownsBriefing(context, session) && store.edit().remove("briefing")
        .remove("briefingSession").commit();
  }

  /** Snapshot/restore for commit-failure rollback of the scheduling store. */
  static java.util.Map<String, ?> snapshot(SharedPreferences store) {
    return new java.util.HashMap<>(store.getAll());
  }

  static void restoreSnapshot(SharedPreferences store,
                              java.util.Map<String, ?> snapshot) {
    SharedPreferences.Editor editor = store.edit().clear();
    for (java.util.Map.Entry<String, ?> entry : snapshot.entrySet()) {
      putTyped(editor, entry.getKey(), entry.getValue());
    }
    editor.commit();
  }

  static long sessionId(Context context) {
    return prefs(context).getLong("sessionId", 0);
  }

  private static long nextSession(SharedPreferences store) {
    long previous = store.getLong("sessionId", 0);
    long now = System.currentTimeMillis();
    return Math.max(previous + 1, now);
  }

  // ------------------------------------------------------------- permissions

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

  static void ensureNotificationChannel(Context context) {
    NotificationManager notifications =
        (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    if (notifications == null) return;
    NotificationChannel channel = new NotificationChannel(CHANNEL, "Wake alarm",
        NotificationManager.IMPORTANCE_HIGH);
    channel.setDescription("Wake alarm escalation until you respond.");
    channel.enableVibration(true);
    notifications.createNotificationChannel(channel);
  }

  public static boolean notificationsEnabled(Context context) {
    NotificationManager notifications =
        (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    if (notifications == null || !notifications.areNotificationsEnabled()) return false;
    NotificationChannel channel = notifications.getNotificationChannel(CHANNEL);
    return channel == null
        || channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
  }

  public static boolean batteryOptimizationIgnored(Context context) {
    PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
    return power != null && power.isIgnoringBatteryOptimizations(context.getPackageName());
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

  public static void openNotificationSettings(Context context) {
    Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
        .putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    context.startActivity(intent);
  }

  public static void openBatterySettings(Context context) {
    Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    context.startActivity(intent);
  }

  // -------------------------------------------------------------- alarm intents

  private static PendingIntent fireIntent(Context context, long session) {
    Intent intent = new Intent(context, WakeReceiver.class).setAction(ACTION_FIRE)
        .putExtra(EXTRA_SESSION, session);
    return PendingIntent.getBroadcast(context, REQUEST_FIRE, intent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  private static PendingIntent climbIntent(Context context, long session, long stageEndsAt) {
    Intent intent = new Intent(context, WakeReceiver.class).setAction(ACTION_CLIMB)
        .putExtra(EXTRA_SESSION, session).putExtra(EXTRA_STAGE_ENDS_AT, stageEndsAt);
    return PendingIntent.getBroadcast(context, REQUEST_CLIMB, intent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  private static PendingIntent showIntent(Context context, long session) {
    Intent intent = new Intent(context, WakeActivity.class)
        .putExtra(EXTRA_SESSION, session)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    return PendingIntent.getActivity(context, REQUEST_SHOW, intent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  /**
   * Register the exact alarm clock. Returns false instead of throwing when
   * the permission was revoked between the check and the call.
   */
  static boolean scheduleFireAt(Context context, long when, long session,
                                boolean markRegistered) {
    AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    if (alarms == null || !canScheduleExact(context)) {
      if (markRegistered) {
        prefs(context).edit().putLong("registeredRingAt", 0).commit();
      }
      return false;
    }
    try {
      alarms.setAlarmClock(new AlarmManager.AlarmClockInfo(when, showIntent(context, session)),
          fireIntent(context, session));
    } catch (RuntimeException e) {
      if (markRegistered) {
        prefs(context).edit().putLong("registeredRingAt", 0).commit();
      }
      return false;
    }
    if (markRegistered) {
      prefs(context).edit().putLong("registeredRingAt", when).commit();
    }
    return true;
  }

  static boolean scheduleAt(Context context, long ringAt) {
    return scheduleFireAt(context, ringAt, sessionId(context), true);
  }

  /** Exact backup for the in-process escalation timer, in case the process dies. */
  static boolean scheduleClimbAt(Context context, long stageEndsAt, long session) {
    AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    if (alarms == null || !canScheduleExact(context)) return false;
    try {
      alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, stageEndsAt,
          climbIntent(context, session, stageEndsAt));
      return true;
    } catch (RuntimeException e) {
      return false;
    }
  }

  static void cancelClimbAlarm(Context context) {
    AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    if (alarms != null) alarms.cancel(climbIntent(context, sessionId(context), 0));
  }

  static void cancelAlarm(Context context) {
    AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    if (alarms != null) {
      alarms.cancel(fireIntent(context, sessionId(context)));
      alarms.cancel(climbIntent(context, sessionId(context), 0));
    }
  }

  // ------------------------------------------------------------------- volume

  /**
   * The pre-alarm alarm-stream volume is persisted (committed, not applied)
   * before the first mutation, so a sticky-service restart or process death
   * mid-ring can never capture the already-lowered volume as "original".
   */
  static void setAlarmVolumeFraction(Context context, double fraction) {
    AudioManager audio = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
    if (audio == null) return;
    SharedPreferences store = prefs(context);
    try {
      if (store.getInt("originalAlarmVolume", -1) < 0) {
        store.edit().putInt("originalAlarmVolume",
            audio.getStreamVolume(AudioManager.STREAM_ALARM)).commit();
      }
      int max = audio.getStreamMaxVolume(AudioManager.STREAM_ALARM);
      if (max <= 0) return;
      int target = Math.max(1, Math.min(max, (int) Math.round(max * fraction)));
      audio.setStreamVolume(AudioManager.STREAM_ALARM, target, 0);
      store.edit().putInt("lastSetAlarmVolume", target).commit();
    } catch (RuntimeException ignored) {
      // Some devices refuse volume changes in Do Not Disturb; ringing continues.
    }
  }

  static void restorePersistedVolume(Context context) {
    SharedPreferences store = prefs(context);
    int original = store.getInt("originalAlarmVolume", -1);
    int lastSet = store.getInt("lastSetAlarmVolume", -1);
    if (original < 0) return;
    AudioManager audio = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
    if (audio == null) return; // keep the persisted original for a later retry
    // Clear first: restoration must happen at most once, whoever gets here.
    store.edit().putInt("originalAlarmVolume", -1)
        .putInt("lastSetAlarmVolume", -1).commit();
    try {
      int current = audio.getStreamVolume(AudioManager.STREAM_ALARM);
      // A volume the user changed by hand while ringing is theirs to keep.
      if (lastSet < 0 || current == lastSet || current == original) {
        audio.setStreamVolume(AudioManager.STREAM_ALARM, original, 0);
      }
    } catch (RuntimeException e) {
      // Refused (e.g. Do Not Disturb): re-persist so status/resume retries
      // instead of leaving the alarm stream at the ringing level forever.
      store.edit().putInt("originalAlarmVolume", original)
          .putInt("lastSetAlarmVolume", lastSet).commit();
    }
  }

  // ---------------------------------------------------------------------- set

  private static Long integralField(JSONObject input, String name) {
    if (!input.has(name) || input.isNull(name)) return null;
    Object value = input.opt(name);
    if (!(value instanceof Number)) return Long.MIN_VALUE;
    double number = ((Number) value).doubleValue();
    if (number != Math.floor(number) || Math.abs(number) > 9.0e15) return Long.MIN_VALUE;
    return (long) number;
  }

  private static String localFields(long epochMs) {
    SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.US);
    format.setTimeZone(TimeZone.getDefault());
    return format.format(new java.util.Date(epochMs));
  }

  private static long reinterpretLocal(String fields) {
    if (fields == null || fields.length() != 16) return 0;
    try {
      int year = Integer.parseInt(fields.substring(0, 4));
      int month = Integer.parseInt(fields.substring(5, 7));
      int day = Integer.parseInt(fields.substring(8, 10));
      int hour = Integer.parseInt(fields.substring(11, 13));
      int minute = Integer.parseInt(fields.substring(14, 16));
      Calendar calendar = Calendar.getInstance(TimeZone.getDefault());
      calendar.set(Calendar.YEAR, year);
      calendar.set(Calendar.MONTH, month - 1);
      calendar.set(Calendar.DAY_OF_MONTH, day);
      calendar.set(Calendar.HOUR_OF_DAY, hour);
      calendar.set(Calendar.MINUTE, minute);
      calendar.set(Calendar.SECOND, 0);
      calendar.set(Calendar.MILLISECOND, 0);
      return calendar.getTimeInMillis();
    } catch (RuntimeException e) {
      return 0;
    }
  }

  private static String capBriefing(String briefing) {
    String trimmed = briefing.trim();
    if (trimmed.length() <= 600) return trimmed;
    int end = 600;
    if (Character.isHighSurrogate(trimmed.charAt(end - 1))) end--;
    return trimmed.substring(0, end);
  }

  /**
   * Validate, persist and schedule. A refusal changes nothing: an alarm that
   * is already scheduled or ringing keeps doing so. Only a fully valid,
   * permitted request replaces it — stopping the old ringing service first.
   */
  public static synchronized JSONObject set(Context context, JSONObject input) {
    JSONObject out = new JSONObject();
    try {
      Long wakeField = integralField(input, "wakeAt");
      Long commitmentField = integralField(input, "firstCommitmentAt");
      Long prepField = integralField(input, "prepMinutes");
      Long travelField = integralField(input, "travelMinutes");
      Long bufferField = integralField(input, "bufferMinutes");
      if (wakeField == null || wakeField == Long.MIN_VALUE
          || commitmentField != null && commitmentField == Long.MIN_VALUE
          || prepField != null && prepField == Long.MIN_VALUE
          || travelField != null && travelField == Long.MIN_VALUE
          || bufferField != null && bufferField == Long.MIN_VALUE) {
        return refuse(context, out,
            "Wake request has a missing or non-whole number. Existing alarm unchanged.");
      }
      long wakeAt = wakeField;
      long now = System.currentTimeMillis();
      if (wakeAt <= now) {
        return refuse(context, out,
            "Wake time must be in the future. Existing alarm unchanged.");
      }
      if (wakeAt > now + 366L * 24 * 60 * 60 * 1000) {
        return refuse(context, out,
            "Wake time is more than a year away. Existing alarm unchanged.");
      }
      long commitmentAt = commitmentField == null ? 0 : commitmentField;
      if (commitmentAt != 0 && commitmentAt <= wakeAt) {
        return refuse(context, out,
            "First commitment must be after the wake time. Existing alarm unchanged.");
      }
      if (prepField != null && (prepField < 0 || prepField > 24 * 60)
          || travelField != null && (travelField < 0 || travelField > 24 * 60)
          || bufferField != null && (bufferField < 0 || bufferField > 24 * 60)) {
        return refuse(context, out, "Prep, travel and buffer must each be whole "
            + "minutes between 0 and 1440. Existing alarm unchanged.");
      }
      int prep = prepField == null ? -1 : prepField.intValue();
      int travel = travelField == null ? -1 : travelField.intValue();
      int buffer = bufferField == null ? 0 : bufferField.intValue();
      Object briefingValue = input.opt("briefing");
      if (briefingValue != null && !(briefingValue instanceof String)) {
        return refuse(context, out,
            "Spoken briefing must be text. Existing alarm unchanged.");
      }
      String briefing = capBriefing(briefingValue == null ? "" : (String) briefingValue);
      WakeLadder.Plan plan = WakeLadder.planWake(wakeAt,
          commitmentAt > 0 ? commitmentAt : WakeLadder.MISSING_TIME,
          prep, travel, buffer, 10);
      if ("invalid".equals(plan.state)) return refuse(context, out, plan.summary);
      if (!canScheduleExact(context)) {
        out.put("needsExactAlarmPermission", true);
        return refuse(context, out, "Exact alarms are not allowed for AnF yet, so no new "
            + "wake alarm was scheduled. Allow \"Alarms & reminders\" for AnF in "
            + "Settings, then set it again. Existing alarm unchanged.");
      }
      ensureNotificationChannel(context);
      SharedPreferences store = prefs(context);
      long session = nextSession(store);
      java.util.Map<String, ?> previous = snapshot(store);
      boolean committed = store.edit()
          .putLong("sessionId", session)
          .putBoolean("active", true)
          .putBoolean("ringing", false)
          .putLong("wakeAt", wakeAt)
          .putLong("ringAt", wakeAt)
          .putLong("registeredRingAt", 0)
          .putLong("firstCommitmentAt", commitmentAt)
          .putInt("prepMinutes", prep)
          .putInt("travelMinutes", travel)
          .putInt("bufferMinutes", buffer)
          .putString("summary", plan.summary)
          .putString("stage", WakeLadder.GENTLE)
          .putLong("stageEndsAt", 0)
          .putInt("snoozes", 0)
          .putInt("ringRetryCount", 0)
          .putString("wakeLocal", localFields(wakeAt))
          .putString("commitmentLocal", commitmentAt > 0 ? localFields(commitmentAt) : "")
          .putBoolean("migrated", true)
          .commit();
      if (!committed) {
        // Nothing was retired yet: restore the previous plan in memory to
        // match disk, so the existing alarm keeps ringing/scheduled.
        restoreSnapshot(store, previous);
        return refuse(context, out, "Wake plan could not be saved on this phone, "
            + "so no new alarm was set. Existing alarm unchanged.");
      }
      // Retire the old alarm now the new plan is durable: its tone, timers
      // and notification actions cannot outlive the replacement (the bumped
      // session already invalidates any stale action still in flight).
      cancelAlarm(context);
      context.stopService(new Intent(context, WakeService.class));
      WakeService.stopVibration(context);
      restorePersistedVolume(context);
      if (!storeBriefing(context, session, briefing)) {
        // Never let a previous alarm's private line attach to this one.
        clearBriefing(context, session);
      }
      if (!scheduleFireAt(context, wakeAt, session, true)) {
        out.put("needsExactAlarmPermission", true);
        return refuse(context, out, "Wake plan saved but NOT scheduled: exact alarms "
            + "stopped being allowed for AnF. Allow them in Settings and it will "
            + "be re-registered.");
      }
      out.put("message", "Wake alarm set. " + plan.summary);
      return status(context, out);
    } catch (JSONException e) {
      return refuseQuiet(context, out,
          "Wake request could not be read. Existing alarm unchanged.");
    }
  }

  /**
   * Cancel only the session the caller is displaying. A stale wake screen
   * or card from a replaced alarm gets false and the replacement keeps its
   * registration. Returns false too when the cancel cannot be committed
   * durably (previous state restored, alarm re-registered to match).
   */
  static synchronized boolean cancelIfSession(Context context, long displayedSession) {
    SharedPreferences store = prefs(context);
    if (!WakeLadder.cancelAllowed(store.getLong("sessionId", 0), displayedSession)) {
      return false;
    }
    java.util.Map<String, ?> previous = snapshot(store);
    cancelAlarm(context);
    boolean committed = store.edit()
        .putLong("sessionId", nextSession(store))
        .putBoolean("active", false)
        .putBoolean("ringing", false)
        .putString("stage", WakeLadder.DONE)
        .putLong("stageEndsAt", 0)
        .putLong("registeredRingAt", 0)
        .putInt("ringRetryCount", 0)
        .putBoolean("migrated", true)
        .commit();
    if (!committed) {
      restoreSnapshot(store, previous);
      reschedulePersisted(context, "cancel-rollback");
      return false;
    }
    context.stopService(new Intent(context, WakeService.class));
    WakeService.stopVibration(context);
    restorePersistedVolume(context);
    return true;
  }

  public static JSONObject cancel(Context context, long displayedSession) {
    JSONObject out = new JSONObject();
    if (!cancelIfSession(context, displayedSession)) {
      try {
        out.put("error", "Wake alarm changed since this screen was shown, or "
            + "the cancel could not be saved. Nothing was cancelled; "
            + "check the current status and try again.");
      } catch (JSONException ignored) {}
      return status(context, out);
    }
    try {
      out.put("message", "Wake alarm cancelled.");
    } catch (JSONException ignored) {}
    return status(context, out);
  }

  /**
   * Terminal response from the wake screen if the service cannot be reached.
   * Only the ringing session that is actually active may end the alarm.
   */
  static synchronized boolean markResponded(Context context, long session) {
    SharedPreferences store = prefs(context);
    if (!store.getBoolean("active", false) || !store.getBoolean("ringing", false)) {
      return false;
    }
    if (session != 0 && session != store.getLong("sessionId", 0)) return false;
    java.util.Map<String, ?> previous = snapshot(store);
    cancelAlarm(context);
    boolean committed = store.edit()
        .putLong("sessionId", nextSession(store))
        .putBoolean("active", false)
        .putBoolean("ringing", false)
        .putString("stage", WakeLadder.DONE)
        .putLong("stageEndsAt", 0)
        .putLong("registeredRingAt", 0)
        .putInt("ringRetryCount", 0)
        .putBoolean("migrated", true)
        .commit();
    if (!committed) {
      // Fail safe toward ringing: restored state re-rings rather than a
      // cancelled-on-disk-never alarm silently vanishing or resurrecting.
      restoreSnapshot(store, previous);
      return false;
    }
    WakeService.stopVibration(context);
    restorePersistedVolume(context);
    return true;
  }

  // ------------------------------------------------------------------ reschedule

  public static void reschedulePersisted(Context context) {
    reschedulePersisted(context, "");
  }

  /**
   * Re-register the persisted alarm after boot (locked or unlocked), clock or
   * timezone change, app update, exact-alarm grant, or app resume. A wake
   * that passed while the phone was off rings now if it is recent; an old
   * one is cleared instead of ringing hours late without explanation. An
   * alarm that was already ringing when the phone died resumes ringing.
   */
  public static void reschedulePersisted(Context context, String reason) {
    SharedPreferences store = prefs(context);
    if (!store.getBoolean("active", false)) {
      WakeService.stopVibration(context);
      restorePersistedVolume(context);
      return;
    }
    long now = System.currentTimeMillis();
    if (Intent.ACTION_TIMEZONE_CHANGED.equals(reason)
        && !store.getBoolean("ringing", false)
        && store.getLong("ringAt", 0) == store.getLong("wakeAt", 0)) {
      // The user chose a wall-clock wake time; keep that local time after
      // travel instead of silently shifting it by the timezone difference.
      // A snooze is a duration, so a snoozed ringAt is never reinterpreted.
      long wakeAt = reinterpretLocal(store.getString("wakeLocal", ""));
      long commitmentAt = reinterpretLocal(store.getString("commitmentLocal", ""));
      if (commitmentAt == 0 && store.getLong("firstCommitmentAt", 0) > 0 && wakeAt > 0) {
        commitmentAt = store.getLong("firstCommitmentAt", 0)
            + (wakeAt - store.getLong("wakeAt", 0));
      }
      if (wakeAt > 0) {
        WakeLadder.Plan plan = WakeLadder.planWake(wakeAt,
            commitmentAt > 0 ? commitmentAt : WakeLadder.MISSING_TIME,
            store.getInt("prepMinutes", -1), store.getInt("travelMinutes", -1),
            store.getInt("bufferMinutes", 0), 10);
        store.edit().putLong("wakeAt", wakeAt).putLong("ringAt", wakeAt)
            .putLong("firstCommitmentAt", commitmentAt)
            .putLong("registeredRingAt", 0).putString("summary", plan.summary).commit();
      }
    }
    if (store.getBoolean("ringing", false)) {
      if (WakeLadder.DONE.equals(store.getString("stage", WakeLadder.GENTLE))) {
        expire(context, store);
      } else if (!WakeService.isRunning()) {
        WakeReceiver.startRinging(context);
      }
      return;
    }
    long ringAt = store.getLong("ringAt", store.getLong("wakeAt", 0));
    if (ringAt > now) {
      if (canScheduleExact(context)) {
        scheduleFireAt(context, ringAt, store.getLong("sessionId", 0), true);
      } else {
        store.edit().putLong("registeredRingAt", 0).commit();
      }
      return;
    }
    if (ringAt > 0 && now - ringAt <= MISSED_RING_WINDOW_MS
        && !WakeLadder.DONE.equals(store.getString("stage", WakeLadder.GENTLE))) {
      WakeReceiver.startRinging(context);
      return;
    }
    expire(context, store);
  }

  private static synchronized void expire(Context context, SharedPreferences store) {
    cancelAlarm(context);
    store.edit()
        .putLong("sessionId", nextSession(store))
        .putBoolean("active", false)
        .putBoolean("ringing", false)
        .putString("stage", WakeLadder.DONE)
        .putLong("stageEndsAt", 0)
        .putLong("registeredRingAt", 0)
        .putInt("ringRetryCount", 0)
        .putBoolean("migrated", true)
        .commit();
    context.stopService(new Intent(context, WakeService.class));
    WakeService.stopVibration(context);
    restorePersistedVolume(context);
  }

  // --------------------------------------------------------------------- status

  public static JSONObject status(Context context) {
    return status(context, new JSONObject());
  }

  public static JSONObject errorStatus(Context context, String error) {
    JSONObject out = new JSONObject();
    try {
      out.put("error", error);
    } catch (JSONException ignored) {}
    return status(context, out);
  }

  static JSONObject status(Context context, JSONObject out) {
    // A status read is also a repair point: a future alarm whose registration
    // was deleted (permission revoke/re-grant, force-stop) is re-registered
    // here rather than reported as scheduled on faith.
    SharedPreferences store = prefs(context);
    long now = System.currentTimeMillis();
    if (!store.getBoolean("ringing", false)
        && store.getInt("originalAlarmVolume", -1) >= 0) {
      restorePersistedVolume(context);
      store = prefs(context);
    }
    if (store.getBoolean("active", false) && !store.getBoolean("ringing", false)) {
      long ringAt = store.getLong("ringAt", store.getLong("wakeAt", 0));
      if (ringAt > now && canScheduleExact(context)) {
        scheduleFireAt(context, ringAt, store.getLong("sessionId", 0), true);
      } else if (ringAt > 0 && ringAt <= now
          && now - ringAt <= MISSED_RING_WINDOW_MS
          && !WakeLadder.DONE.equals(store.getString("stage", WakeLadder.GENTLE))) {
        WakeReceiver.startRinging(context);
      }
    }
    store = prefs(context);
    try {
      boolean active = store.getBoolean("active", false);
      boolean ringing = store.getBoolean("ringing", false);
      long wakeAt = store.getLong("wakeAt", 0);
      long ringAt = store.getLong("ringAt", wakeAt);
      long commitmentAt = store.getLong("firstCommitmentAt", 0);
      int prep = store.getInt("prepMinutes", -1);
      int travel = store.getInt("travelMinutes", -1);
      int buffer = store.getInt("bufferMinutes", 0);
      WakeLadder.Plan plan = WakeLadder.planWake(
          wakeAt > 0 ? wakeAt : WakeLadder.MISSING_TIME,
          commitmentAt > 0 ? commitmentAt : WakeLadder.MISSING_TIME,
          prep, travel, buffer, 10);
      boolean exact = canScheduleExact(context);
      boolean scheduled = active && !ringing && ringAt > now && exact
          && store.getLong("registeredRingAt", 0) == ringAt;
      out.put("sessionId", store.getLong("sessionId", 0));
      out.put("active", active);
      out.put("ringing", ringing);
      out.put("scheduled", scheduled);
      out.put("missed", active && !ringing && ringAt > 0 && ringAt <= now);
      out.put("snoozed", active && ringAt != wakeAt);
      out.put("wakeAt", wakeAt);
      out.put("ringAt", ringAt);
      out.put("firstCommitmentAt", commitmentAt);
      out.put("prepMinutes", prep);
      out.put("travelMinutes", travel);
      out.put("bufferMinutes", buffer);
      out.put("briefing", briefingText(context));
      out.put("stage", store.getString("stage", WakeLadder.DONE));
      out.put("snoozes", store.getInt("snoozes", 0));
      out.put("maxSnoozes", WakeLadder.DEFAULT_MAX_SNOOZES);
      out.put("planState", plan.state);
      out.put("leaveBy", plan.leaveBy == null ? 0 : plan.leaveBy);
      out.put("latestWake", plan.latestWake == null ? 0 : plan.latestWake);
      out.put("slackMinutes", plan.slackMinutes == null ? JSONObject.NULL : plan.slackMinutes);
      out.put("summary", plan.summary);
      out.put("canScheduleExact", exact);
      out.put("needsExactAlarmPermission", active && !exact);
      out.put("canUseFullScreenIntent", canUseFullScreenIntent(context));
      out.put("notificationsEnabled", notificationsEnabled(context));
      out.put("needsNotificationPermission", !notificationsEnabled(context));
      out.put("batteryOptimizationIgnored", batteryOptimizationIgnored(context));
    } catch (JSONException ignored) {}
    return out;
  }

  private static JSONObject refuse(Context context, JSONObject out, String error)
      throws JSONException {
    out.put("error", error);
    return status(context, out);
  }

  private static JSONObject refuseQuiet(Context context, JSONObject out, String error) {
    try {
      return refuse(context, out, error);
    } catch (JSONException ignored) {
      return out;
    }
  }
}
