package com.coucou.workspace;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** Exact-alarm target: hands straight to the foreground WakeService. */
public final class WakeReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    if (intent == null || !WakeScheduler.ACTION_FIRE.equals(intent.getAction())) return;
    startRinging(context);
  }

  static void startRinging(Context context) {
    Intent service = new Intent(context, WakeService.class)
        .setAction(WakeService.ACTION_RING);
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(service);
      } else {
        context.startService(service);
      }
    } catch (RuntimeException e) {
      // Foreground-service start can be refused from some background entry
      // points (e.g. a missed wake re-armed at boot). An exact alarm clock
      // is an exempt entry point, so re-fire through AlarmManager seconds
      // later instead of dropping the wake on the floor.
      if (WakeScheduler.canScheduleExact(context)) {
        WakeScheduler.scheduleAt(context, System.currentTimeMillis() + 10_000L);
      }
    }
  }
}
