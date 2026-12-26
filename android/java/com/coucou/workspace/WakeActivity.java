package com.coucou.workspace;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.text.DateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Full-screen wake surface shown over the lock screen where the platform
 * permits the notification's full-screen intent. While ringing it offers
 * exactly two honest choices: "I'm awake" stops the ladder; "Snooze" is
 * capped by WakeLadder, hidden when it would be refused, and the screen
 * stays up with the refusal explained instead of vanishing. Opened before
 * the alarm rings (the alarm-clock "show" intent), it is a plain alarm
 * summary with Close/Cancel — never awake/snooze buttons that would act on
 * an alarm that has not rung. The screen re-reads persisted state every
 * second, so stage changes, snooze counts and a response tapped on the
 * notification are reflected without reopening it.
 */
public final class WakeActivity extends Activity {
  private final Handler handler = new Handler(Looper.getMainLooper());
  private TextView title;
  private TextView detail;
  private Button awakeButton;
  private Button snoozeButton;
  private Button cancelButton;
  private Button closeButton;
  private long sessionId;
  private boolean ringing;
  private boolean wasRinging;
  private String notice = "";

  private final Runnable ticker = new Runnable() {
    @Override public void run() {
      refresh();
      handler.postDelayed(this, 1000);
    }
  };

  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true);
      setTurnScreenOn(true);
    } else {
      getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
          | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
    }
    sessionId = getIntent() == null ? 0
        : getIntent().getLongExtra(WakeScheduler.EXTRA_SESSION, 0);

    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setGravity(Gravity.CENTER);
    root.setPadding(64, 64, 64, 64);
    root.setBackgroundColor(Color.rgb(16, 25, 35));

    title = new TextView(this);
    title.setText("Time to wake up");
    title.setTextColor(Color.rgb(237, 244, 243));
    title.setTextSize(34);
    title.setGravity(Gravity.CENTER);
    root.addView(title, matchWrap());

    detail = new TextView(this);
    detail.setTextColor(Color.rgb(171, 192, 199));
    detail.setTextSize(17);
    detail.setGravity(Gravity.CENTER);
    detail.setPadding(0, 32, 0, 48);
    root.addView(detail, matchWrap());

    awakeButton = new Button(this);
    awakeButton.setText("I'm awake");
    awakeButton.setTextSize(20);
    awakeButton.setOnClickListener(v -> {
      if (!sessionIsCurrent()) { refresh(); return; }
      if (sendToService(WakeService.ACTION_RESPONDED)) finish();
      else refresh();
    });
    root.addView(awakeButton, matchWrap());

    snoozeButton = new Button(this);
    snoozeButton.setText("Snooze " + WakeLadder.SNOOZE_MINUTES + " minutes");
    snoozeButton.setTextSize(17);
    snoozeButton.setOnClickListener(v -> {
      if (!sessionIsCurrent()) { refresh(); return; }
      SharedPreferences store = WakeScheduler.prefs(this);
      String stage = store.getString("stage", WakeLadder.GENTLE);
      int snoozes = store.getInt("snoozes", 0);
      if (!WakeLadder.snoozeAllowed(stage, snoozes)) {
        // Refused snoozes climb the ladder; stay on screen and say why
        // instead of finishing into a locked phone with no wake surface.
        notice = WakeLadder.LOUD_REPEAT.equals(stage)
            ? "No snooze at the loud stage; it repeats until you respond."
            : "Snooze cap reached; the alarm climbs instead of snoozing again.";
        sendToService(WakeService.ACTION_SNOOZE);
        refresh();
        return;
      }
      // Stay on screen if the snooze could not be delivered: finishing
      // would hide the reason while the alarm keeps ringing.
      if (sendToService(WakeService.ACTION_SNOOZE)) finish();
      else refresh();
    });
    LinearLayout.LayoutParams snoozeParams = matchWrap();
    snoozeParams.topMargin = 24;
    root.addView(snoozeButton, snoozeParams);

    cancelButton = new Button(this);
    cancelButton.setText("Cancel wake alarm");
    cancelButton.setTextSize(17);
    cancelButton.setOnClickListener(v -> {
      // Bound to the displayed session: a stale screen from a replaced
      // alarm can never cancel its replacement.
      if (WakeScheduler.cancelIfSession(this, sessionId)) {
        finish();
      } else {
        notice = "This wake screen is out of date, or the cancel could not "
            + "be saved. Nothing was cancelled.";
        refresh();
      }
    });
    LinearLayout.LayoutParams cancelParams = matchWrap();
    cancelParams.topMargin = 24;
    root.addView(cancelButton, cancelParams);

    closeButton = new Button(this);
    closeButton.setText("Close");
    closeButton.setTextSize(17);
    closeButton.setOnClickListener(v -> finish());
    LinearLayout.LayoutParams closeParams = matchWrap();
    closeParams.topMargin = 24;
    root.addView(closeButton, closeParams);

    setContentView(root);
    refresh();
  }

  @Override protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    if (intent != null) {
      sessionId = intent.getLongExtra(WakeScheduler.EXTRA_SESSION, sessionId);
    }
    notice = "";
    refresh();
  }

  @Override protected void onResume() {
    super.onResume();
    handler.removeCallbacks(ticker);
    handler.post(ticker);
  }

  @Override protected void onPause() {
    handler.removeCallbacks(ticker);
    super.onPause();
  }

  @Override public void onBackPressed() {
    if (ringing) {
      notice = "Tap I'm awake or Snooze to answer the alarm.";
      refresh();
      return;
    }
    super.onBackPressed();
  }

  private LinearLayout.LayoutParams matchWrap() {
    return new LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
  }

  private boolean sessionIsCurrent() {
    return sessionId != 0 && sessionId == WakeScheduler.sessionId(this);
  }

  /** Returns true only when the action was actually delivered/acted on. */
  private boolean sendToService(String action) {
    long session = sessionId;
    Intent intent = new Intent(this, WakeService.class).setAction(action)
        .putExtra(WakeScheduler.EXTRA_SESSION, session);
    try {
      startForegroundService(intent);
      return true;
    } catch (RuntimeException e) {
      // The service could not be started from here. Ending the alarm must
      // still work from the wake screen; a snooze that cannot be delivered
      // leaves the alarm ringing, which the notice states plainly.
      if (WakeService.ACTION_RESPONDED.equals(action)) {
        if (WakeScheduler.markResponded(this, session)) {
          stopService(new Intent(this, WakeService.class));
          WakeScheduler.restorePersistedVolume(this);
          return true;
        }
        notice = "Could not stop the alarm from here; it keeps ringing.";
      } else {
        notice = "Snooze could not be delivered; the alarm keeps ringing.";
      }
      return false;
    }
  }

  private void refresh() {
    SharedPreferences store = WakeScheduler.prefs(this);
    boolean active = store.getBoolean("active", false);
    ringing = active && store.getBoolean("ringing", false);
    if (wasRinging && !ringing) {
      // Answered or snoozed from the notification: the wake screen's job
      // is done, do not linger over the lock screen as a summary.
      finish();
      return;
    }
    wasRinging = ringing;
    long currentSession = store.getLong("sessionId", 0);
    if (sessionId != 0 && sessionId != currentSession) {
      // This screen belongs to a replaced/cancelled alarm.
      finish();
      return;
    }
    if (sessionId == 0) sessionId = currentSession;
    long wakeAt = store.getLong("wakeAt", 0);
    long ringAt = store.getLong("ringAt", wakeAt);
    long commitmentAt = store.getLong("firstCommitmentAt", 0);
    int prep = store.getInt("prepMinutes", -1);
    int travel = store.getInt("travelMinutes", -1);
    int buffer = store.getInt("bufferMinutes", 0);
    int snoozes = store.getInt("snoozes", 0);
    String stage = store.getString("stage", WakeLadder.GENTLE);
    WakeLadder.Plan plan = WakeLadder.planWake(
        wakeAt > 0 ? wakeAt : WakeLadder.MISSING_TIME,
        commitmentAt > 0 ? commitmentAt : WakeLadder.MISSING_TIME,
        prep, travel, buffer, 10);
    DateFormat time = DateFormat.getTimeInstance(DateFormat.SHORT, Locale.getDefault());
    DateFormat dayTime = DateFormat.getDateTimeInstance(
        DateFormat.SHORT, DateFormat.SHORT, Locale.getDefault());

    if (ringing) {
      getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      title.setText(WakeLadder.LOUD_REPEAT.equals(stage)
          ? "Wake up" : "Time to wake up");
    } else {
      getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      title.setText(active ? "Wake alarm set" : "No wake alarm");
    }
    awakeButton.setVisibility(ringing ? View.VISIBLE : View.GONE);
    snoozeButton.setVisibility(
        ringing && WakeLadder.snoozeAllowed(stage, snoozes) ? View.VISIBLE : View.GONE);
    cancelButton.setVisibility(active && !ringing ? View.VISIBLE : View.GONE);
    closeButton.setVisibility(ringing ? View.GONE : View.VISIBLE);

    StringBuilder text = new StringBuilder();
    if (!notice.isEmpty()) text.append(notice).append("\n\n");
    if (!active) {
      text.append("No wake alarm is set.");
    } else {
      if (ringing) text.append("Stage: ").append(stage).append('\n');
      if (wakeAt > 0) {
        text.append(ringing ? "Wake: " : "Wake: ")
            .append(dayTime.format(new Date(wakeAt))).append('\n');
      }
      if (ringAt != wakeAt && ringAt > 0) {
        text.append(ringing ? "Snoozed ring: " : "Snoozed until: ")
            .append(time.format(new Date(ringAt))).append('\n');
      }
      if (plan.leaveBy != null) {
        text.append("Leave by: ").append(time.format(new Date(plan.leaveBy))).append('\n');
      }
      if (commitmentAt > 0) {
        text.append("First commitment: ")
            .append(dayTime.format(new Date(commitmentAt))).append('\n');
      }
      text.append(plan.summary).append('\n');
      text.append("Snoozes used: ").append(snoozes).append(" of ")
          .append(WakeLadder.DEFAULT_MAX_SNOOZES).append('.');
      if (ringing && !WakeLadder.snoozeAllowed(stage, snoozes)) {
        text.append(WakeLadder.LOUD_REPEAT.equals(stage)
            ? " No snooze at the loud stage."
            : " Snooze cap reached; the alarm climbs instead.");
      }
    }
    detail.setText(text.toString());
  }
}
