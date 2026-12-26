package com.coucou.workspace;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.speech.tts.TextToSpeech;
import android.widget.Toast;
import java.text.DateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Foreground service that rings one wake alarm through the ladder:
 * gentle (soft tone) -> briefing (spoken summary) -> firm -> loud-repeat.
 * The loud stage repeats until the user responds; snoozes are capped by
 * WakeLadder and past the cap the ladder climbs instead of snoozing.
 *
 * Foreground-service type is specialUse (declared in the manifest with its
 * subtype property): alarm escalation is not media playback, and claiming
 * mediaPlayback for it would be untrue. The notification carries a
 * full-screen intent to WakeActivity where the platform permits it
 * (USE_FULL_SCREEN_INTENT; on Android 14+ the user may need to allow it,
 * which wakeStatus reports honestly instead of promising a full screen).
 */
public final class WakeService extends Service {
  static final String ACTION_RING = "com.coucou.workspace.WAKE_RING";
  static final String ACTION_RESPONDED = "com.coucou.workspace.WAKE_RESPONDED";
  static final String ACTION_SNOOZE = "com.coucou.workspace.WAKE_SNOOZE";
  static final String ACTION_STOP = "com.coucou.workspace.WAKE_STOP";
  private static final String CHANNEL = "anf-wake";
  private static final int NOTIFICATION_ID = 7103;

  private final Handler handler = new Handler(Looper.getMainLooper());
  private Ringtone ringtone;
  private TextToSpeech speech;
  private boolean speechReady;
  private boolean briefingPending;
  private PowerManager.WakeLock wakeLock;
  private int originalAlarmVolume = -1;
  private String stage = WakeLadder.GENTLE;

  @Override public IBinder onBind(Intent intent) { return null; }

  @Override public void onCreate() {
    super.onCreate();
    createChannel();
    speech = new TextToSpeech(this, status -> {
      speechReady = status == TextToSpeech.SUCCESS;
      if (speechReady) {
        speech.setAudioAttributes(new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        if (briefingPending && WakeLadder.BRIEFING.equals(stage)) speakBriefing();
      }
    });
  }

  @Override public int onStartCommand(Intent intent, int flags, int startId) {
    String action = intent == null ? ACTION_RING : intent.getAction();
    // startForegroundService contract: go foreground immediately, then decide.
    goForeground(notification(stage));
    if (ACTION_STOP.equals(action)) {
      finishRinging();
      stopSelf();
      return START_NOT_STICKY;
    }
    if (ACTION_RESPONDED.equals(action)) {
      responded();
      return START_NOT_STICKY;
    }
    if (ACTION_SNOOZE.equals(action)) {
      snooze();
      return START_STICKY;
    }
    SharedPreferences store = WakeScheduler.prefs(this);
    if (!store.getBoolean("active", false)) {
      finishRinging();
      stopSelf();
      return START_NOT_STICKY;
    }
    String persisted = store.getString("stage", WakeLadder.GENTLE);
    beginStage(WakeLadder.isStage(persisted) ? persisted : WakeLadder.GENTLE);
    return START_STICKY;
  }

  private void beginStage(String nextStage) {
    stage = nextStage;
    handler.removeCallbacksAndMessages(null);
    WakeScheduler.prefs(this).edit()
        .putBoolean("ringing", true).putString("stage", stage).apply();
    goForeground(notification(stage));
    acquireWakeLock();
    if (WakeLadder.BRIEFING.equals(stage)) {
      stopTone();
      restoreVolume();
      vibrate(new long[]{0, 250, 250, 250});
      if (speechReady) speakBriefing(); else briefingPending = true;
    } else {
      briefingPending = false;
      if (speech != null) speech.stop();
      double fraction = WakeLadder.GENTLE.equals(stage) ? 0.3
          : WakeLadder.FIRM.equals(stage) ? 0.7 : 1.0;
      setAlarmVolume(fraction);
      playTone();
      vibrate(WakeLadder.LOUD_REPEAT.equals(stage)
          ? new long[]{0, 700, 300, 700, 300, 700}
          : new long[]{0, 400, 400, 400});
    }
    int delayMinutes = WakeLadder.stageDelayMinutes(stage);
    handler.postDelayed(this::climb, delayMinutes * 60_000L);
  }

  private void climb() {
    SharedPreferences store = WakeScheduler.prefs(this);
    WakeLadder.Escalation next = WakeLadder.nextStage(stage, false,
        store.getInt("snoozes", 0), WakeLadder.DEFAULT_MAX_SNOOZES, false);
    if (WakeLadder.DONE.equals(next.stage)) {
      responded();
      return;
    }
    beginStage(next.stage);
  }

  private void snooze() {
    SharedPreferences store = WakeScheduler.prefs(this);
    if (!store.getBoolean("active", false)) { finishRinging(); stopSelf(); return; }
    int snoozes = store.getInt("snoozes", 0);
    WakeLadder.Escalation decision = WakeLadder.nextStage(stage, false, snoozes,
        WakeLadder.DEFAULT_MAX_SNOOZES, true);
    if (decision.snoozeRefused) {
      Toast.makeText(this, decision.reason, Toast.LENGTH_LONG).show();
      beginStage(decision.stage);
      return;
    }
    long againAt = System.currentTimeMillis() + WakeLadder.SNOOZE_MINUTES * 60_000L;
    store.edit().putInt("snoozes", snoozes + 1).putLong("wakeAt", againAt)
        .putBoolean("ringing", false).putString("stage", decision.stage).apply();
    if (WakeScheduler.canScheduleExact(this)) {
      WakeScheduler.scheduleAt(this, againAt);
      Toast.makeText(this, decision.reason, Toast.LENGTH_LONG).show();
    } else {
      // Permission was revoked mid-morning: say so and keep ringing rather
      // than snoozing into silence.
      Toast.makeText(this, "Exact alarms are no longer allowed for AnF, so the wake "
          + "alarm cannot snooze. It keeps ringing until you respond.",
          Toast.LENGTH_LONG).show();
      beginStage(decision.stage);
      return;
    }
    finishRinging();
    stopSelf();
  }

  private void responded() {
    WakeScheduler.cancelAlarm(this);
    WakeScheduler.prefs(this).edit().putBoolean("active", false)
        .putBoolean("ringing", false).putString("stage", WakeLadder.DONE).apply();
    finishRinging();
    stopSelf();
  }

  private void finishRinging() {
    handler.removeCallbacksAndMessages(null);
    briefingPending = false;
    stopTone();
    if (speech != null) speech.stop();
    Vibrator vibrator = vibrator();
    if (vibrator != null) vibrator.cancel();
    restoreVolume();
    if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
    stopForeground(STOP_FOREGROUND_REMOVE);
    NotificationManager notifications =
        (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    if (notifications != null) notifications.cancel(NOTIFICATION_ID);
  }

  @Override public void onDestroy() {
    finishRinging();
    if (speech != null) { speech.shutdown(); speech = null; }
    super.onDestroy();
  }

  private void speakBriefing() {
    briefingPending = false;
    SharedPreferences store = WakeScheduler.prefs(this);
    StringBuilder text = new StringBuilder("Good morning. Time to wake up. ");
    String briefing = store.getString("briefing", "");
    if (briefing != null && !briefing.trim().isEmpty()) text.append(briefing.trim()).append(' ');
    long wakeAt = store.getLong("wakeAt", 0);
    long commitmentAt = store.getLong("firstCommitmentAt", 0);
    int prep = store.getInt("prepMinutes", -1);
    int travel = store.getInt("travelMinutes", -1);
    int buffer = store.getInt("bufferMinutes", 0);
    WakeLadder.Plan plan = WakeLadder.planWake(
        wakeAt > 0 ? wakeAt : WakeLadder.MISSING_TIME,
        commitmentAt > 0 ? commitmentAt : WakeLadder.MISSING_TIME,
        prep, travel, buffer, 10);
    text.append(plan.summary).append(' ');
    DateFormat time = DateFormat.getTimeInstance(DateFormat.SHORT, Locale.getDefault());
    if (plan.leaveBy != null) {
      text.append("Leave by ").append(time.format(new Date(plan.leaveBy))).append(". ");
    }
    if (commitmentAt > 0) {
      text.append("First commitment at ")
          .append(time.format(new Date(commitmentAt))).append('.');
    }
    Bundle params = new Bundle();
    params.putString(TextToSpeech.Engine.KEY_PARAM_STREAM,
        String.valueOf(AudioManager.STREAM_ALARM));
    if (speech.speak(text.toString(), TextToSpeech.QUEUE_FLUSH, params, "anf-wake-briefing")
        == TextToSpeech.ERROR) {
      // No voice data: fall back to tone at this stage instead of silence.
      setAlarmVolume(0.5);
      playTone();
    }
  }

  private void playTone() {
    stopTone();
    Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
    if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
    if (uri == null) return;
    ringtone = RingtoneManager.getRingtone(this, uri);
    if (ringtone == null) return;
    ringtone.setAudioAttributes(new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) ringtone.setLooping(true);
    ringtone.play();
  }

  private void stopTone() {
    if (ringtone != null) {
      if (ringtone.isPlaying()) ringtone.stop();
      ringtone = null;
    }
  }

  private void setAlarmVolume(double fraction) {
    AudioManager audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
    if (audio == null) return;
    if (originalAlarmVolume < 0) {
      originalAlarmVolume = audio.getStreamVolume(AudioManager.STREAM_ALARM);
    }
    int max = audio.getStreamMaxVolume(AudioManager.STREAM_ALARM);
    int target = Math.max(1, (int) Math.round(max * fraction));
    audio.setStreamVolume(AudioManager.STREAM_ALARM, target, 0);
  }

  private void restoreVolume() {
    if (originalAlarmVolume < 0) return;
    AudioManager audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
    if (audio != null) {
      audio.setStreamVolume(AudioManager.STREAM_ALARM, originalAlarmVolume, 0);
    }
    originalAlarmVolume = -1;
  }

  private Vibrator vibrator() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      VibratorManager manager = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
      return manager == null ? null : manager.getDefaultVibrator();
    }
    return (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
  }

  private void vibrate(long[] pattern) {
    Vibrator vibrator = vibrator();
    if (vibrator == null || !vibrator.hasVibrator()) return;
    vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1));
  }

  private void acquireWakeLock() {
    if (wakeLock == null) {
      PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
      if (power == null) return;
      wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AnF:wake");
      wakeLock.setReferenceCounted(false);
    }
    // Long enough for a full ladder climb; refreshed at every stage.
    wakeLock.acquire(30L * 60 * 1000);
  }

  private void createChannel() {
    NotificationChannel channel = new NotificationChannel(CHANNEL, "Wake alarm",
        NotificationManager.IMPORTANCE_HIGH);
    channel.setDescription("Wake alarm escalation until you respond.");
    channel.enableVibration(true);
    NotificationManager notifications =
        (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    if (notifications != null) notifications.createNotificationChannel(channel);
  }

  private void goForeground(Notification notification) {
    if (Build.VERSION.SDK_INT >= 34) {
      startForeground(NOTIFICATION_ID, notification,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
    } else {
      startForeground(NOTIFICATION_ID, notification);
    }
  }

  private PendingIntent serviceAction(String action, int request) {
    Intent intent = new Intent(this, WakeService.class).setAction(action);
    return PendingIntent.getService(this, request, intent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  private Notification notification(String forStage) {
    SharedPreferences store = WakeScheduler.prefs(this);
    String summary = store.getString("summary", "");
    String title;
    String body;
    switch (forStage) {
      case WakeLadder.BRIEFING:
        title = "Wake briefing";
        body = "Your morning summary is being read aloud.";
        break;
      case WakeLadder.FIRM:
        title = "Time to get up";
        body = "No response yet, so the wake alarm is firmer now.";
        break;
      case WakeLadder.LOUD_REPEAT:
        title = "Wake up — alarm repeating";
        body = "This repeats until you tap I'm awake. No snooze at this stage.";
        break;
      default:
        title = "Time to wake up";
        body = "Gentle wake alarm. It gets firmer if there is no response.";
        break;
    }
    if (summary != null && !summary.isEmpty()) body = body + " " + summary;
    Intent open = new Intent(this, WakeActivity.class)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    PendingIntent fullScreen = PendingIntent.getActivity(this, 7104, open,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder builder = new Notification.Builder(this, CHANNEL)
        .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(new Notification.BigTextStyle().bigText(body))
        .setCategory(Notification.CATEGORY_ALARM)
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setAutoCancel(false)
        .setContentIntent(fullScreen)
        .setFullScreenIntent(fullScreen, true)
        .addAction(android.R.drawable.ic_lock_idle_alarm, "I'm awake",
            serviceAction(ACTION_RESPONDED, 7105))
        .addAction(android.R.drawable.ic_lock_idle_alarm,
            "Snooze " + WakeLadder.SNOOZE_MINUTES + " min",
            serviceAction(ACTION_SNOOZE, 7106));
    return builder.build();
  }
}
