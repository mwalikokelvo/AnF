package com.coucou.workspace;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

/**
 * Exact-alarm targets: the wake ring itself and the escalation-climb backup.
 * Both carry the alarm session, so an alarm left over from a replaced plan
 * cannot ring or climb the new one.
 */
public final class WakeReceiver extends BroadcastReceiver {
  private static final int MAX_RING_RETRIES = 3;

  @Override public void onReceive(Context context, Intent intent) {
    if (intent == null) return;
    String action = intent.getAction();
    if (!WakeScheduler.ACTION_FIRE.equals(action)
        && !WakeScheduler.ACTION_CLIMB.equals(action)) return;
    SharedPreferences store = WakeScheduler.prefs(context);
    if (!store.getBoolean("active", false)) return;
    long session = intent.getLongExtra(WakeScheduler.EXTRA_SESSION, 0);
    if (session != 0 && session != store.getLong("sessionId", 0)) return;
    if (WakeScheduler.ACTION_CLIMB.equals(action)) {
      if (!store.getBoolean("ringing", false)) return;
      Intent service = new Intent(context, WakeService.class)
          .setAction(WakeService.ACTION_CLIMB)
          .putExtra(WakeScheduler.EXTRA_SESSION, store.getLong("sessionId", 0))
          .putExtra(WakeScheduler.EXTRA_STAGE_ENDS_AT,
              intent.getLongExtra(WakeScheduler.EXTRA_STAGE_ENDS_AT, 0));
      try {
        context.startForegroundService(service);
      } catch (RuntimeException e) {
        // The in-process timer is the primary climb path; if the service is
        // gone and cannot be started, the fallback notification at least
        // keeps the wake visible with working actions.
        if (!WakeService.isRunning()) WakeService.postFallbackNotification(context, true);
      }
      return;
    }
    if (store.getBoolean("ringing", false) && WakeService.isRunning()) {
      return; // duplicate delivery of an alarm that is already ringing
    }
    startRinging(context);
  }

  static void startRinging(Context context) {
    SharedPreferences store = WakeScheduler.prefs(context);
    if (!store.getBoolean("active", false)) return;
    long session = store.getLong("sessionId", 0);
    // Boot + unlock + resume + status can all ask for the same missed ring
    // within seconds; a scheduled retry already covers it.
    if (store.getInt("ringRetryCount", 0) > 0
        && System.currentTimeMillis() < store.getLong("ringRetryAt", 0) + 10_000L) {
      return;
    }
    Intent service = new Intent(context, WakeService.class)
        .setAction(WakeService.ACTION_RING)
        .putExtra(WakeScheduler.EXTRA_SESSION, session);
    try {
      context.startForegroundService(service);
    } catch (RuntimeException e) {
      // Foreground-service start can be refused from some background entry
      // points. An exact alarm clock is an exempt entry point, so re-fire
      // through AlarmManager seconds later — but only a bounded number of
      // times, never an endless silent retry loop. After that, post the
      // urgent full-screen notification instead of dropping the wake.
      int retries = store.getInt("ringRetryCount", 0) + 1;
      store.edit().putInt("ringRetryCount", retries)
          .putLong("ringRetryAt", System.currentTimeMillis()).commit();
      if (retries <= MAX_RING_RETRIES
          && WakeScheduler.scheduleFireAt(context,
              System.currentTimeMillis() + 10_000L, session, false)) {
        return;
      }
      WakeService.postFallbackNotification(context);
    }
  }
}
