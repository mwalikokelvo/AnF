package com.coucou.workspace;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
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
 * permits the notification's full-screen intent. Two honest choices only:
 * "I'm awake" stops the ladder; "Snooze" is capped by WakeLadder and the
 * service says plainly when a snooze is refused.
 */
public final class WakeActivity extends Activity {
  private TextView detail;

  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true);
      setTurnScreenOn(true);
    } else {
      getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
          | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
          | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setGravity(Gravity.CENTER);
    root.setPadding(64, 64, 64, 64);
    root.setBackgroundColor(Color.rgb(16, 25, 35));

    TextView title = new TextView(this);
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

    Button awake = new Button(this);
    awake.setText("I'm awake");
    awake.setTextSize(20);
    awake.setOnClickListener(v -> {
      sendToService(WakeService.ACTION_RESPONDED);
      finish();
    });
    root.addView(awake, matchWrap());

    Button snooze = new Button(this);
    snooze.setText("Snooze " + WakeLadder.SNOOZE_MINUTES + " minutes");
    snooze.setTextSize(17);
    snooze.setOnClickListener(v -> {
      sendToService(WakeService.ACTION_SNOOZE);
      finish();
    });
    LinearLayout.LayoutParams snoozeParams = matchWrap();
    snoozeParams.topMargin = 24;
    root.addView(snooze, snoozeParams);

    setContentView(root);
    refresh();
  }

  @Override protected void onResume() {
    super.onResume();
    refresh();
  }

  private LinearLayout.LayoutParams matchWrap() {
    return new LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
  }

  private void sendToService(String action) {
    Intent intent = new Intent(this, WakeService.class).setAction(action);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      startForegroundService(intent);
    } else {
      startService(intent);
    }
  }

  private void refresh() {
    SharedPreferences store = WakeScheduler.prefs(this);
    long wakeAt = store.getLong("wakeAt", 0);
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
    StringBuilder text = new StringBuilder();
    text.append("Stage: ").append(stage == null ? WakeLadder.GENTLE : stage).append('\n');
    if (wakeAt > 0) text.append("Wake: ").append(time.format(new Date(wakeAt))).append('\n');
    if (plan.leaveBy != null) {
      text.append("Leave by: ").append(time.format(new Date(plan.leaveBy))).append('\n');
    }
    if (commitmentAt > 0) {
      text.append("First commitment: ").append(time.format(new Date(commitmentAt))).append('\n');
    }
    text.append(plan.summary).append('\n');
    text.append("Snoozes used: ").append(snoozes).append(" of ")
        .append(WakeLadder.DEFAULT_MAX_SNOOZES)
        .append(". Past the cap, and at the loud stage, snooze is refused and the alarm climbs.");
    detail.setText(text.toString());
  }
}
