package com.coucou.workspace;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * AlarmManager registrations do not survive reboot, clock changes or app
 * updates, so the persisted wake plan is re-registered on each of those.
 * A wake missed while the phone was off rings on boot if it is recent
 * (see WakeScheduler.reschedulePersisted).
 */
public final class WakeBootReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    if (intent == null) return;
    String action = intent.getAction();
    if (Intent.ACTION_BOOT_COMPLETED.equals(action)
        || Intent.ACTION_TIME_CHANGED.equals(action)
        || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
        || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
      WakeScheduler.reschedulePersisted(context);
    }
  }
}
