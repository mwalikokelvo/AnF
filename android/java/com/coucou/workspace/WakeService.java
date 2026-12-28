package com.coucou.workspace;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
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
import android.speech.tts.Voice;
import android.speech.tts.UtteranceProgressListener;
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
 *
 * Every intent carries the alarm session it belongs to. A stale action from
 * a replaced alarm, an escalation timer that fires after cancel/replace, or
 * a duplicate ring delivery can therefore never stop, snooze, restart or
 * resurrect the wrong alarm. Stage deadlines are persisted and also backed
 * by an exact climb alarm, so process death delays escalation by at most
 * the time until the deadline, never by a restarted full stage.
 */
public final class WakeService extends Service {
  static final String ACTION_RING = "com.coucou.workspace.WAKE_RING";
  static final String ACTION_CLIMB = "com.coucou.workspace.WAKE_CLIMB";
  static final String ACTION_RESPONDED = "com.coucou.workspace.WAKE_RESPONDED";
  static final String ACTION_SNOOZE = "com.coucou.workspace.WAKE_SNOOZE";
  private static final int NOTIFICATION_ID = 7103;
  private static final String BRIEFING_UTTERANCE = "anf-wake-briefing";

  private static volatile boolean running;

  static boolean isRunning() {
    return running;
  }

  private final Handler handler = new Handler(Looper.getMainLooper());
  private MediaPlayer player;
  private TextToSpeech speech;
  private boolean speechReady;
  private boolean speechFailed;
  private boolean briefingPending;
  private boolean briefingSpoken;
  private PowerManager.WakeLock wakeLock;
  private AudioFocusRequest audioFocus;
  private Runnable climbTimer;
  private Runnable briefingTimer;
  private long sessionId;
  private String stage = WakeLadder.GENTLE;
  private long stageEndsAt;
  private boolean ringingInInstance;

  @Override public IBinder onBind(Intent intent) { return null; }

  @Override public void onCreate() {
    super.onCreate();
    running = true;
    WakeScheduler.ensureNotificationChannel(this);
    try {
      speech = new TextToSpeech(this, status -> handler.post(() -> {
        if (status == TextToSpeech.SUCCESS && speech != null) {
          speechReady = true;
          speechFailed = false;
          speech.setAudioAttributes(new AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_ALARM)
              .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
          int language = speech.setLanguage(Locale.getDefault());
          if (language == TextToSpeech.LANG_MISSING_DATA
              || language == TextToSpeech.LANG_NOT_SUPPORTED
              || !selectLocalVoice()) {
            // No installed local-only voice: the private briefing line is
            // never sent to a network speech service; tone fallback instead.
            speechReady = false;
            speechFailed = true;
          }
        } else {
          speechReady = false;
          speechFailed = true;
        }
        if (briefingPending && WakeLadder.BRIEFING.equals(stage) && ringingInInstance) {
          if (speechReady) speakBriefing();
          else playBriefingFallbackTone();
        }
      }));
      speech.setOnUtteranceProgressListener(new UtteranceProgressListener() {
        @Override public void onStart(String utteranceId) {
          handler.post(() -> {
            if (BRIEFING_UTTERANCE.equals(utteranceId)) {
              briefingSpoken = true;
              briefingPending = false;
              stopTone();
            }
          });
        }
        @Override public void onDone(String utteranceId) {
          handler.post(() -> {
            if (BRIEFING_UTTERANCE.equals(utteranceId)
                && ringingInInstance && WakeLadder.BRIEFING.equals(stage)) {
              briefingPending = false;
              // The spoken summary is over; keep a soft tone for the rest of
              // the stage instead of silence the user can sleep through.
              WakeScheduler.setAlarmVolumeFraction(WakeService.this, 0.3);
              playTone();
            }
          });
        }
        @Override public void onError(String utteranceId) {
          handler.post(() -> {
            if (BRIEFING_UTTERANCE.equals(utteranceId)
                && ringingInInstance && WakeLadder.BRIEFING.equals(stage)) {
              briefingPending = false;
              speechFailed = true;
              playBriefingFallbackTone();
            }
          });
        }
      });
    } catch (RuntimeException e) {
      speech = null;
      speechReady = false;
      speechFailed = true;
    }
  }

  /**
   * Require an installed voice that synthesises on-device for the current
   * locale. The engine default may be network-backed; if no local voice
   * exists (or the engine cannot prove one), speech is marked failed and
   * the briefing stage uses the tone fallback.
   */
  private boolean selectLocalVoice() {
    if (speech == null) return false;
    java.util.Set<Voice> voices;
    try {
      voices = speech.getVoices();
    } catch (RuntimeException e) {
      return false;
    }
    if (voices == null || voices.isEmpty()) return false;
    Locale wanted = Locale.getDefault();
    Voice best = null;
    int bestScore = -1;
    for (Voice voice : voices) {
      if (voice == null || voice.getLocale() == null) continue;
      java.util.Set<String> features = voice.getFeatures();
      boolean usable = WakeLadder.localVoiceUsable(
          voice.isNetworkConnectionRequired(),
          features != null && features.contains(
              TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED),
          features != null && features.contains(
              TextToSpeech.Engine.KEY_FEATURE_NETWORK_SYNTHESIS));
      if (!usable) continue;
      if (!wanted.getLanguage().equals(voice.getLocale().getLanguage())) continue;
      int score = voice.getQuality();
      if (wanted.getCountry().equals(voice.getLocale().getCountry())) score += 1000;
      if (score > bestScore) { best = voice; bestScore = score; }
    }
    if (best == null) return false;
    try {
      if (speech.setVoice(best) == TextToSpeech.ERROR) return false;
      Voice active = speech.getVoice();
      return active != null && !active.isNetworkConnectionRequired();
    } catch (RuntimeException e) {
      return false;
    }
  }

  @Override public int onStartCommand(Intent intent, int flags, int startId) {
    String action = intent == null || intent.getAction() == null
        ? ACTION_RING : intent.getAction();
    long intentSession = intent == null ? 0
        : intent.getLongExtra(WakeScheduler.EXTRA_SESSION, 0);
    SharedPreferences store = WakeScheduler.prefs(this);
    long currentSession = store.getLong("sessionId", 0);
    boolean stale = intentSession != 0 && intentSession != currentSession;

    // startForegroundService contract: go foreground immediately, then decide.
    goForeground(notification(store.getString("stage", WakeLadder.GENTLE),
        currentSession));

    if (stale) {
      // An action from a replaced alarm must not touch the current one. If
      // this instance is ringing the current alarm, keep ringing; otherwise
      // this start existed only for the stale action, so retire it.
      if (ringingInInstance && sessionId == currentSession) return START_STICKY;
      return retireOrKeepRinging(currentSession);
    }
    if (ACTION_RESPONDED.equals(action)) {
      if (!isRingingSession(store, currentSession)) return retireOrKeepRinging(currentSession);
      adoptSession(store, currentSession);
      responded();
      return START_NOT_STICKY;
    }
    if (ACTION_SNOOZE.equals(action)) {
      if (!isRingingSession(store, currentSession)) return retireOrKeepRinging(currentSession);
      adoptSession(store, currentSession);
      return snooze() ? START_NOT_STICKY : START_STICKY;
    }
    if (!store.getBoolean("active", false)
        || WakeLadder.DONE.equals(store.getString("stage", WakeLadder.GENTLE))) {
      finishRinging();
      stopSelf();
      return START_NOT_STICKY;
    }
    long now = System.currentTimeMillis();
    String persistedStage = store.getString("stage", WakeLadder.GENTLE);
    if (!WakeLadder.isStage(persistedStage)) persistedStage = WakeLadder.GENTLE;
    if (ACTION_CLIMB.equals(action)) {
      long expectedEnds = intent.getLongExtra(WakeScheduler.EXTRA_STAGE_ENDS_AT, 0);
      if (!store.getBoolean("ringing", false)) {
        finishRinging();
        stopSelf();
        return START_NOT_STICKY;
      }
      if (ringingInInstance && sessionId == currentSession
          && stageEndsAt > now + 1000) {
        return START_STICKY; // early/duplicate backup; the timer still owns the climb
      }
      if (expectedEnds > now + 1000
          && store.getLong("stageEndsAt", 0) == expectedEnds) {
        // Backup fired early (clock change): resume the stage with its
        // remaining time instead of climbing ahead of schedule.
        WakeLadder.Resume resume = WakeLadder.resumeStage(persistedStage,
            expectedEnds, now);
        beginStage(currentSession, resume.stage, resume.stageEndsAt);
        return START_STICKY;
      }
      if (expectedEnds > 0 && store.getLong("stageEndsAt", 0) != expectedEnds
          && store.getLong("stageEndsAt", 0) > now) {
        // A newer stage already replaced the deadline this alarm was for.
        if (ringingInInstance && sessionId == currentSession) return START_STICKY;
        WakeLadder.Resume resume = WakeLadder.resumeStage(persistedStage,
            store.getLong("stageEndsAt", 0), now);
        beginStage(currentSession, resume.stage, resume.stageEndsAt);
        return START_STICKY;
      }
      climb(currentSession, store.getLong("stageEndsAt", 0));
      return START_STICKY;
    }
    // ACTION_RING: first ring, snooze ring, sticky restart, boot resume or
    // a duplicate delivery of one of those.
    long ringAt = store.getLong("ringAt", store.getLong("wakeAt", 0));
    if (!store.getBoolean("ringing", false) && ringAt > now + 60_000L) {
      // Fired far too early for the persisted plan (stale registration after
      // a clock/timezone change): re-register for the real time, do not ring.
      WakeScheduler.scheduleFireAt(this, ringAt, currentSession, true);
      finishRinging();
      stopSelf();
      return START_NOT_STICKY;
    }
    if (ringingInInstance && sessionId == currentSession
        && stage.equals(persistedStage) && stageEndsAt > now) {
      return START_STICKY; // duplicate: do not restart tone or stage timer
    }
    if (store.getBoolean("ringing", false)) {
      WakeLadder.Resume resume = WakeLadder.resumeStage(persistedStage,
          store.getLong("stageEndsAt", 0), now);
      beginStage(currentSession, resume.stage, resume.stageEndsAt);
    } else {
      beginStage(currentSession, persistedStage,
          now + WakeLadder.stageDelayMinutes(persistedStage) * 60_000L);
    }
    return START_STICKY;
  }

  /** A notification action may start a fresh instance for a ringing alarm. */
  private void adoptSession(SharedPreferences store, long currentSession) {
    if (!ringingInInstance || sessionId != currentSession) {
      sessionId = currentSession;
      String persisted = store.getString("stage", WakeLadder.GENTLE);
      stage = WakeLadder.isStage(persisted) ? persisted : WakeLadder.GENTLE;
      stageEndsAt = store.getLong("stageEndsAt", 0);
    }
  }

  private boolean isRingingSession(SharedPreferences store, long currentSession) {
    return store.getBoolean("active", false)
        && store.getBoolean("ringing", false)
        && (sessionId == 0 || sessionId == currentSession || !ringingInInstance);
  }

  private int retireOrKeepRinging(long currentSession) {
    if (ringingInInstance && sessionId == currentSession) return START_STICKY;
    SharedPreferences store = WakeScheduler.prefs(this);
    if (store.getBoolean("active", false) && store.getBoolean("ringing", false)) {
      // This instance still holds a replaced session, but the current alarm
      // is the one ringing: adopt and resume it instead of stopping it.
      String persisted = store.getString("stage", WakeLadder.GENTLE);
      if (!WakeLadder.isStage(persisted)) persisted = WakeLadder.GENTLE;
      WakeLadder.Resume resume = WakeLadder.resumeStage(persisted,
          store.getLong("stageEndsAt", 0), System.currentTimeMillis());
      beginStage(currentSession, resume.stage, resume.stageEndsAt);
      return START_STICKY;
    }
    finishRinging();
    stopSelf();
    return START_NOT_STICKY;
  }

  private void beginStage(long session, String nextStage, long endsAt) {
    SharedPreferences store = WakeScheduler.prefs(this);
    if (!store.getBoolean("active", false)
        || store.getLong("sessionId", 0) != session) {
      return; // cancelled or replaced while this start was in flight
    }
    sessionId = session;
    stage = nextStage;
    stageEndsAt = endsAt;
    ringingInInstance = true;
    // Remove only our stage timers: wiping every callback would also kill
    // a queued TTS-init result and silence the briefing stage for good.
    if (climbTimer != null) handler.removeCallbacks(climbTimer);
    if (briefingTimer != null) handler.removeCallbacks(briefingTimer);
    store.edit()
        .putBoolean("ringing", true)
        .putString("stage", stage)
        .putLong("stageEndsAt", stageEndsAt)
        .putInt("ringRetryCount", 0)
        .commit();
    goForeground(notification(stage, session));
    acquireWakeLock(stageEndsAt);
    requestAudioFocus();
    WakeScheduler.scheduleClimbAt(this, stageEndsAt, session);
    final long expectedEnds = stageEndsAt;
    final long expectedSession = session;
    climbTimer = () -> climb(expectedSession, expectedEnds);
    handler.postDelayed(climbTimer,
        Math.max(0, stageEndsAt - System.currentTimeMillis()));
    if (WakeLadder.BRIEFING.equals(stage)) {
      stopTone();
      briefingSpoken = false;
      // Briefing speech is on the alarm stream: give it an audible level
      // instead of restoring a possibly-zero original volume first.
      WakeScheduler.setAlarmVolumeFraction(this, 0.5);
      vibrate(new long[]{0, 250, 750, 250, 750});
      if (speechReady) {
        speakBriefing();
      } else if (speechFailed) {
        playBriefingFallbackTone();
      } else {
        briefingPending = true;
        // A TTS engine that never finishes initialising must not leave the
        // whole briefing stage silent.
        briefingTimer = () -> {
          if (briefingPending && ringingInInstance
              && WakeLadder.BRIEFING.equals(stage) && !briefingSpoken) {
            // Tone now, but keep the briefing pending: if TTS finishes
            // initialising late, speakBriefing stops the tone and speaks.
            playBriefingFallbackTone(true);
          }
        };
        handler.postDelayed(briefingTimer, 5000);
      }
    } else {
      briefingPending = false;
      briefingSpoken = false;
      if (speech != null) speech.stop();
      double fraction = WakeLadder.GENTLE.equals(stage) ? 0.3
          : WakeLadder.FIRM.equals(stage) ? 0.7 : 1.0;
      WakeScheduler.setAlarmVolumeFraction(this, fraction);
      playTone();
      vibrate(WakeLadder.LOUD_REPEAT.equals(stage)
          ? new long[]{0, 700, 300, 700, 700}
          : new long[]{0, 400, 600, 400, 1600});
    }
  }

  private void climb(long expectedSession, long expectedEnds) {
    SharedPreferences store = WakeScheduler.prefs(this);
    if (store.getLong("sessionId", 0) != expectedSession
        || (ringingInInstance && sessionId != expectedSession)
        || !store.getBoolean("active", false)
        || !store.getBoolean("ringing", false)) {
      return; // responded, snoozed, cancelled or replaced in the meantime
    }
    if (expectedEnds > 0 && stageEndsAt != expectedEnds) return; // newer stage owns it
    if (!ringingInInstance) adoptSession(store, expectedSession);
    WakeLadder.Escalation next = WakeLadder.nextStage(stage, false,
        store.getInt("snoozes", 0), WakeLadder.DEFAULT_MAX_SNOOZES, false);
    if (WakeLadder.DONE.equals(next.stage)) {
      responded();
      return;
    }
    beginStage(expectedSession, next.stage,
        System.currentTimeMillis() + WakeLadder.stageDelayMinutes(next.stage) * 60_000L);
  }

  /** Returns true when the alarm snoozed and this service should stop. */
  private boolean snooze() {
    SharedPreferences store = WakeScheduler.prefs(this);
    int snoozes = store.getInt("snoozes", 0);
    WakeLadder.Escalation decision = WakeLadder.nextStage(stage, false, snoozes,
        WakeLadder.DEFAULT_MAX_SNOOZES, true);
    if (decision.snoozeRefused) {
      Toast.makeText(this, decision.reason, Toast.LENGTH_LONG).show();
      beginStage(sessionId, decision.stage, System.currentTimeMillis()
          + WakeLadder.stageDelayMinutes(decision.stage) * 60_000L);
      return false;
    }
    if (!WakeScheduler.canScheduleExact(this)) {
      // Permission was revoked mid-morning: say so and keep ringing rather
      // than snoozing into silence. Nothing is mutated, so the snooze is
      // not counted and the planned wake/ring times stay truthful.
      Toast.makeText(this, "Exact alarms are no longer allowed for AnF, so the wake "
          + "alarm cannot snooze. It keeps ringing until you respond.",
          Toast.LENGTH_LONG).show();
      beginStage(sessionId, stage, System.currentTimeMillis()
          + WakeLadder.stageDelayMinutes(stage) * 60_000L);
      return false;
    }
    long previousRingAt = store.getLong("ringAt", store.getLong("wakeAt", 0));
    long previousRegistered = store.getLong("registeredRingAt", 0);
    long previousEndsAt = stageEndsAt;
    long againAt = System.currentTimeMillis() + WakeLadder.SNOOZE_MINUTES * 60_000L;
    boolean snoozeCommitted = store.edit()
        .putInt("snoozes", snoozes + 1)
        .putLong("ringAt", againAt)
        .putLong("registeredRingAt", 0)
        .putBoolean("ringing", false)
        .putString("stage", decision.stage)
        .putLong("stageEndsAt", 0)
        .commit();
    if (!snoozeCommitted || !WakeScheduler.scheduleFireAt(this, againAt, sessionId, true)) {
      // Roll the snooze back completely and keep ringing.
      store.edit()
          .putInt("snoozes", snoozes)
          .putLong("ringAt", previousRingAt)
          .putLong("registeredRingAt", previousRegistered)
          .putBoolean("ringing", true)
          .putString("stage", stage)
          .putLong("stageEndsAt", previousEndsAt)
          .commit();
      Toast.makeText(this, "The snooze could not be scheduled, so the wake alarm "
          + "keeps ringing until you respond.", Toast.LENGTH_LONG).show();
      beginStage(sessionId, stage, System.currentTimeMillis()
          + WakeLadder.stageDelayMinutes(stage) * 60_000L);
      return false;
    }
    Toast.makeText(this, decision.reason, Toast.LENGTH_LONG).show();
    WakeScheduler.cancelClimbAlarm(this);
    finishRinging();
    stopSelf();
    return true;
  }

  private void responded() {
    // Bumps the session and clears the alarm; stale actions die with it.
    if (!WakeScheduler.markResponded(this, sessionId)) {
      // Could not be saved durably: keep ringing and say so instead of
      // stopping now and resurrecting unexplained on the next boot/resume.
      Toast.makeText(this, "Could not save that you are awake, so the wake "
          + "alarm keeps ringing. Tap I'm awake again.", Toast.LENGTH_LONG).show();
      beginStage(sessionId, stage, Math.max(stageEndsAt,
          System.currentTimeMillis() + 60_000L));
      return;
    }
    finishRinging();
    stopSelf();
  }

  private void finishRinging() {
    if (climbTimer != null) handler.removeCallbacks(climbTimer);
    if (briefingTimer != null) handler.removeCallbacks(briefingTimer);
    briefingPending = false;
    briefingSpoken = false;
    ringingInInstance = false;
    stopTone();
    if (speech != null) speech.stop();
    Vibrator vibrator = vibrator();
    if (vibrator != null) vibrator.cancel();
    abandonAudioFocus();
    WakeScheduler.restorePersistedVolume(this);
    if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
    try {
      stopForeground(STOP_FOREGROUND_REMOVE);
    } catch (RuntimeException ignored) {}
    NotificationManager notifications =
        (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    if (notifications != null) notifications.cancel(NOTIFICATION_ID);
  }

  @Override public void onDestroy() {
    running = false;
    finishRinging();
    if (speech != null) { speech.shutdown(); speech = null; }
    super.onDestroy();
  }

  private void playBriefingFallbackTone() {
    playBriefingFallbackTone(false);
  }

  private void playBriefingFallbackTone(boolean keepPending) {
    if (!keepPending) briefingPending = false;
    if (!ringingInInstance || !WakeLadder.BRIEFING.equals(stage)) return;
    WakeScheduler.setAlarmVolumeFraction(this, 0.5);
    playTone();
  }

  private void speakBriefing() {
    briefingPending = true;
    briefingSpoken = false;
    if (speech == null || !speechReady) {
      playBriefingFallbackTone();
      return;
    }
    SharedPreferences store = WakeScheduler.prefs(this);
    StringBuilder text = new StringBuilder("Good morning. Time to wake up. ");
    String briefing = WakeScheduler.briefingText(this, sessionId);
    if (!briefing.trim().isEmpty()) text.append(briefing.trim()).append(' ');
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
    stopTone();
    if (speech.speak(text.toString(), TextToSpeech.QUEUE_FLUSH, params, BRIEFING_UTTERANCE)
        == TextToSpeech.ERROR) {
      briefingPending = false;
      speechFailed = true;
      playBriefingFallbackTone();
      return;
    }
    // An engine that accepts the utterance but never starts it must not
    // leave the briefing stage silent; a late start still stops the tone.
    if (briefingTimer != null) handler.removeCallbacks(briefingTimer);
    briefingTimer = () -> {
      if (briefingPending && ringingInInstance
          && WakeLadder.BRIEFING.equals(stage) && !briefingSpoken) {
        playBriefingFallbackTone(true);
      }
    };
    handler.postDelayed(briefingTimer, 6000);
  }

  /**
   * Looping tone on every supported Android version (Ringtone.setLooping is
   * API 28+, this app supports API 26+), with a fallback chain if the chosen
   * alarm sound is missing or unplayable. Vibration repeats regardless.
   */
  private void playTone() {
    Uri[] candidates = new Uri[]{
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)};
    playToneFrom(candidates, 0);
  }

  private void playToneFrom(Uri[] candidates, int index) {
    stopTone();
    for (int i = index; i < candidates.length; i++) {
      Uri uri = candidates[i];
      if (uri == null) continue;
      final int candidateIndex = i;
      MediaPlayer candidate = new MediaPlayer();
      try {
        candidate.setAudioAttributes(new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        candidate.setDataSource(this, uri);
        candidate.setLooping(true);
        candidate.setOnErrorListener((mp, what, extra) -> {
          handler.post(() -> {
            // A corrupt/unplayable alarm sound falls through to the next
            // candidate instead of silence for the rest of every stage.
            if (player == mp && ringingInInstance) {
              playToneFrom(candidates, candidateIndex + 1);
            }
          });
          return true;
        });
        candidate.prepare();
        candidate.start();
        player = candidate;
        return;
      } catch (Exception e) {
        try { candidate.release(); } catch (RuntimeException ignored) {}
      }
    }
    // No playable tone on this device: vibration is the audible-stage fallback.
    vibrate(new long[]{0, 700, 300, 700, 700});
  }

  private void stopTone() {
    if (player != null) {
      try {
        if (player.isPlaying()) player.stop();
      } catch (RuntimeException ignored) {}
      try { player.release(); } catch (RuntimeException ignored) {}
      player = null;
    }
  }

  private void requestAudioFocus() {
    AudioManager audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
    if (audio == null) return;
    try {
      if (audioFocus == null) {
        audioFocus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            .setOnAudioFocusChangeListener(change -> {
              // An alarm does not stop because another app took focus.
            })
            .build();
      }
      audio.requestAudioFocus(audioFocus);
    } catch (RuntimeException ignored) {}
  }

  private void abandonAudioFocus() {
    if (audioFocus == null) return;
    AudioManager audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
    if (audio != null) {
      try { audio.abandonAudioFocusRequest(audioFocus); } catch (RuntimeException ignored) {}
    }
  }

  private Vibrator vibrator() {
    return vibratorFor(this);
  }

  static Vibrator vibratorFor(Context context) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      VibratorManager manager =
          (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
      return manager == null ? null : manager.getDefaultVibrator();
    }
    return (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
  }

  static void stopVibration(Context context) {
    Vibrator vibrator = vibratorFor(context);
    if (vibrator != null) {
      try { vibrator.cancel(); } catch (RuntimeException ignored) {}
    }
  }

  static void vibratePattern(Context context, long[] pattern) {
    try {
      Vibrator vibrator = vibratorFor(context);
      if (vibrator == null || !vibrator.hasVibrator()) return;
      vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
    } catch (RuntimeException ignored) {
      // Vibration is a fallback layer; never let it block the notification.
    }
  }

  private void vibrate(long[] pattern) {
    Vibrator vibrator = vibrator();
    if (vibrator == null || !vibrator.hasVibrator()) return;
    // Repeat from the start until the stage changes or ringing finishes;
    // a single buzz at stage start is too easy to sleep through.
    vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
  }

  private void acquireWakeLock(long endsAt) {
    if (wakeLock == null) {
      PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
      if (power == null) return;
      wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AnF:wake");
      wakeLock.setReferenceCounted(false);
    }
    long holdMs = Math.max(60_000L,
        Math.min(35L * 60 * 1000, endsAt - System.currentTimeMillis() + 5L * 60 * 1000));
    wakeLock.acquire(holdMs);
  }

  private void goForeground(Notification notification) {
    try {
      if (Build.VERSION.SDK_INT >= 34) {
        startForeground(NOTIFICATION_ID, notification,
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
      } else {
        startForeground(NOTIFICATION_ID, notification);
      }
    } catch (RuntimeException e) {
      // Foreground promotion refused (OEM/background rules): still post the
      // notification with its actions and keep ringing from this process.
      NotificationManager notifications =
          (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
      if (notifications != null) notifications.notify(NOTIFICATION_ID, notification);
    }
  }

  /**
   * Last resort when the foreground service itself cannot be started: an
   * urgent full-screen notification whose actions start the service as a
   * direct user action. The alarm is marked ringing so those actions are
   * valid for this session.
   */
  static void postFallbackNotification(Context context) {
    postFallbackNotification(context, false);
  }

  /**
   * @param climbDue true when this fallback replaces a due escalation climb:
   *        the ladder still advances a stage (loud repeats) instead of
   *        re-posting the same stage forever with no tone.
   */
  static void postFallbackNotification(Context context, boolean climbDue) {
    SharedPreferences store = WakeScheduler.prefs(context);
    if (!store.getBoolean("active", false)) return;
    long session = store.getLong("sessionId", 0);
    String persisted = store.getString("stage", WakeLadder.GENTLE);
    if (!WakeLadder.isStage(persisted)) persisted = WakeLadder.GENTLE;
    long now = System.currentTimeMillis();
    String stage;
    long endsAt;
    if (climbDue) {
      stage = WakeLadder.nextStage(persisted, false, store.getInt("snoozes", 0),
          WakeLadder.DEFAULT_MAX_SNOOZES, false).stage;
      if (WakeLadder.DONE.equals(stage)) stage = WakeLadder.LOUD_REPEAT;
      endsAt = now + WakeLadder.stageDelayMinutes(stage) * 60_000L;
    } else if (store.getBoolean("ringing", false)) {
      WakeLadder.Resume resume = WakeLadder.resumeStage(persisted,
          store.getLong("stageEndsAt", 0), now);
      stage = resume.stage;
      endsAt = resume.stageEndsAt;
    } else {
      stage = persisted;
      endsAt = now + WakeLadder.stageDelayMinutes(stage) * 60_000L;
    }
    store.edit().putBoolean("ringing", true).putString("stage", stage)
        .putLong("stageEndsAt", endsAt).commit();
    WakeScheduler.ensureNotificationChannel(context);
    WakeScheduler.scheduleClimbAt(context, endsAt, session);
    // No service means no tone: raise the alarm stream for the notification
    // sound and vibrate repeating until a response/cancel stops it.
    double fraction = WakeLadder.GENTLE.equals(stage) ? 0.3
        : WakeLadder.BRIEFING.equals(stage) ? 0.5
        : WakeLadder.FIRM.equals(stage) ? 0.7 : 1.0;
    WakeScheduler.setAlarmVolumeFraction(context, fraction);
    vibratePattern(context, WakeLadder.LOUD_REPEAT.equals(stage)
        ? new long[]{0, 700, 300, 700, 700}
        : new long[]{0, 400, 600, 400, 1600});
    NotificationManager notifications =
        (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    if (notifications != null) {
      notifications.notify(NOTIFICATION_ID, buildNotification(context, stage, session));
    }
  }

  private Notification notification(String forStage, long session) {
    return buildNotification(this, forStage, session);
  }

  private static PendingIntent serviceAction(Context context, String action,
                                             int request, long session) {
    Intent intent = new Intent(context, WakeService.class).setAction(action)
        .putExtra(WakeScheduler.EXTRA_SESSION, session);
    return PendingIntent.getForegroundService(context, request, intent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  static Notification buildNotification(Context context, String forStage, long session) {
    SharedPreferences store = WakeScheduler.prefs(context);
    String summary = store.getString("summary", "");
    int snoozes = store.getInt("snoozes", 0);
    String title;
    String body;
    switch (forStage == null ? WakeLadder.GENTLE : forStage) {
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
    Intent open = new Intent(context, WakeActivity.class)
        .putExtra(WakeScheduler.EXTRA_SESSION, session)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    PendingIntent fullScreen = PendingIntent.getActivity(context, 7104, open,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder builder = new Notification.Builder(context, WakeScheduler.CHANNEL)
        .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(new Notification.BigTextStyle().bigText(body))
        .setCategory(Notification.CATEGORY_ALARM)
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setAutoCancel(false)
        .setOnlyAlertOnce(false)
        .setContentIntent(fullScreen)
        .addAction(android.R.drawable.ic_lock_idle_alarm, "I'm awake",
            serviceAction(context, ACTION_RESPONDED, 7105, session));
    if (WakeScheduler.canUseFullScreenIntent(context)) {
      builder.setFullScreenIntent(fullScreen, true);
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      // A wake alarm notification must not sit in the foreground-service
      // deferral window while the alarm is already ringing.
      builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
    }
    if (WakeLadder.snoozeAllowed(forStage, snoozes)) {
      builder.addAction(android.R.drawable.ic_lock_idle_alarm,
          "Snooze " + WakeLadder.SNOOZE_MINUTES + " min",
          serviceAction(context, ACTION_SNOOZE, 7106, session));
    }
    return builder.build();
  }
}
