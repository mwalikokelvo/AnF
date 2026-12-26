package com.coucou.workspace;

import android.app.AlarmManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * AlarmManager registrations do not survive reboot, clock/timezone changes,
 * app updates or exact-alarm permission revocation, so the persisted wake
 * plan is re-registered on each of those — including LOCKED_BOOT_COMPLETED,
 * so a file-encrypted phone that reboots overnight can ring before first
 * unlock (scheduling state is in device-protected storage). A wake missed
 * while the phone was off rings on boot if it is recent, and an alarm that
 * was already ringing resumes (see WakeScheduler.reschedulePersisted).
 * All of these are protected system broadcasts; other apps cannot send them.
 */
public final class WakeBootReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    if (intent == null) return;
    String action = intent.getAction();
    if (Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action)
        || Intent.ACTION_BOOT_COMPLETED.equals(action)
        || Intent.ACTION_USER_UNLOCKED.equals(action)
        || Intent.ACTION_TIME_CHANGED.equals(action)
        || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
        || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
        || AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(action)) {
      WakeScheduler.reschedulePersisted(context, action);
    }
  }
}
