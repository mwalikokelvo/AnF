package com.coucou.workspace;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.WindowManager;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import org.json.JSONObject;

/**
 * Screen context on Android: MediaProjection, grant-first.
 *
 * The user grants capture in the system consent dialog (launched by
 * MainActivity); only then does this foreground service start, with a
 * persistent notification as the always-visible indicator and a Stop
 * action in it (one tap). Frames live in memory only — the latest
 * frame, downscaled — and are dropped on stop. Nothing is written to
 * disk, nothing is sent anywhere by this service; the web panel asks
 * for one frame at a time when the user taps "Look at this frame".
 */
public class ScreenCaptureService extends Service {
  public static final String ACTION_START = "com.coucou.workspace.SCREEN_CAPTURE_START";
  public static final String ACTION_STOP = "com.coucou.workspace.SCREEN_CAPTURE_STOP";
  private static final String CHANNEL = "screen-context";
  private static final int NOTIFICATION_ID = 4711;

  private static volatile boolean live;
  private static volatile String note = "Screen context is off.";
  private static volatile Bitmap latestFrame;
  /** Native-to-JS push hook (set by MainActivity); no polling anywhere. */
  public static volatile Runnable stateListener;
  private static void notifyState() {
    Runnable listener = stateListener;
    if (listener != null) { try { listener.run(); } catch (Exception ignored) { } }
  }
  private static volatile long latestFrameAt;

  private MediaProjection projection;
  private VirtualDisplay display;
  private ImageReader reader;
  private HandlerThread thread;
  private Handler handler;

  public static boolean isLive() { return live; }

  public static String statusJson() {
    try {
      JSONObject out = new JSONObject();
      out.put("live", live);
      out.put("note", note);
      out.put("hasFrame", latestFrame != null);
      out.put("frameAt", latestFrameAt);
      out.put("stored", false);
      return out.toString();
    } catch (Exception e) {
      return "{\"live\":false,\"note\":\"status unavailable\",\"stored\":false}";
    }
  }

  /** Latest frame as base64 JPEG, or "" — in-memory only, never stored. */
  public static String frameBase64() {
    Bitmap frame = latestFrame;
    if (!live || frame == null) return "";
    try {
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      frame.compress(Bitmap.CompressFormat.JPEG, 80, out);
      return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
    } catch (Exception e) {
      return "";
    }
  }

  public static void requestStop(Context context) {
    Intent intent = new Intent(context, ScreenCaptureService.class);
    intent.setAction(ACTION_STOP);
    try { context.startService(intent); } catch (Exception ignored) { }
  }

  @Override public IBinder onBind(Intent intent) { return null; }

  @Override public int onStartCommand(Intent intent, int flags, int startId) {
    if (intent == null || ACTION_STOP.equals(intent.getAction())) {
      shutdown("Stopped. Frame dropped; nothing was stored.");
      stopSelf();
      return START_NOT_STICKY;
    }
    int resultCode = intent.getIntExtra("resultCode", 0);
    Intent data = Build.VERSION.SDK_INT >= 33
        ? intent.getParcelableExtra("data", Intent.class)
        : intent.getParcelableExtra("data");
    if (data == null) {
      note = "Screen-capture consent was not granted. Screen context stays off.";
      stopSelf();
      return START_NOT_STICKY;
    }
    try {
      startForegroundWithIndicator();
      MediaProjectionManager manager =
          (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
      projection = manager.getMediaProjection(resultCode, data);
      if (projection == null) throw new IllegalStateException("no projection");
      thread = new HandlerThread("screen-context");
      thread.start();
      handler = new Handler(thread.getLooper());
      // Required before createVirtualDisplay on Android 14+.
      projection.registerCallback(new MediaProjection.Callback() {
        @Override public void onStop() {
          shutdown("Capture ended by the system. Frame dropped; nothing was stored.");
          stopSelf();
        }
      }, handler);
      DisplayMetrics metrics = new DisplayMetrics();
      WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
      wm.getDefaultDisplay().getRealMetrics(metrics);
      int width = Math.max(1, metrics.widthPixels);
      int height = Math.max(1, metrics.heightPixels);
      reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2);
      reader.setOnImageAvailableListener(this::onImage, handler);
      display = projection.createVirtualDisplay(
          "AnF screen context", width, height, metrics.densityDpi,
          DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
          reader.getSurface(), null, handler);
      live = true;
      note = "Live under your MediaProjection grant. Stop from the notification or the panel.";
      notifyState();
    } catch (Exception e) {
      shutdown("Screen capture could not start on this device. Nothing was captured.");
      stopSelf();
    }
    return START_NOT_STICKY;
  }

  private void onImage(ImageReader r) {
    Image image = null;
    try {
      image = r.acquireLatestImage();
      if (image == null) return;
      long now = System.currentTimeMillis();
      if (now - latestFrameAt < 500) return; // a look, not a video feed
      Image.Plane plane = image.getPlanes()[0];
      ByteBuffer buffer = plane.getBuffer();
      int pixelStride = plane.getPixelStride();
      int rowStride = plane.getRowStride();
      int width = image.getWidth();
      int height = image.getHeight();
      int rowPadding = rowStride - pixelStride * width;
      Bitmap padded = Bitmap.createBitmap(
          width + rowPadding / pixelStride, height, Bitmap.Config.ARGB_8888);
      padded.copyPixelsFromBuffer(buffer);
      Bitmap frame = Bitmap.createBitmap(padded, 0, 0, width, height);
      if (frame != padded) padded.recycle();
      int maxWidth = 1280;
      if (frame.getWidth() > maxWidth) {
        int scaledHeight = Math.max(1, frame.getHeight() * maxWidth / frame.getWidth());
        Bitmap scaled = Bitmap.createScaledBitmap(frame, maxWidth, scaledHeight, true);
        if (scaled != frame) frame.recycle();
        frame = scaled;
      }
      Bitmap old = latestFrame;
      latestFrame = frame;
      latestFrameAt = now;
      if (old != null && old != frame) old.recycle();
    } catch (Exception ignored) {
      // A dropped frame is honest; the next look retries.
    } finally {
      if (image != null) image.close();
    }
  }

  private void startForegroundWithIndicator() {
    NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel channel = new NotificationChannel(
          CHANNEL, "Screen context", NotificationManager.IMPORTANCE_LOW);
      channel.setDescription("Shows while AnF can see the screen you granted.");
      nm.createNotificationChannel(channel);
    }
    Intent stopIntent = new Intent(this, ScreenCaptureService.class);
    stopIntent.setAction(ACTION_STOP);
    PendingIntent stopPending = PendingIntent.getService(
        this, 1, stopIntent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder builder = Build.VERSION.SDK_INT >= 26
        ? new Notification.Builder(this, CHANNEL)
        : new Notification.Builder(this);
    Notification notification = builder
        .setSmallIcon(android.R.drawable.ic_menu_view)
        .setContentTitle("AnF screen context is LIVE")
        .setContentText("AnF can see the screen you granted. Frames are not stored.")
        .setOngoing(true)
        .addAction(new Notification.Action.Builder(
            android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopPending).build())
        .build();
    if (Build.VERSION.SDK_INT >= 29) {
      startForeground(NOTIFICATION_ID, notification,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
    } else {
      startForeground(NOTIFICATION_ID, notification);
    }
  }

  private synchronized void shutdown(String reason) {
    live = false;
    note = reason;
    Bitmap frame = latestFrame;
    latestFrame = null;
    latestFrameAt = 0;
    if (frame != null) frame.recycle();
    try { if (display != null) display.release(); } catch (Exception ignored) { }
    display = null;
    try { if (reader != null) reader.close(); } catch (Exception ignored) { }
    reader = null;
    try { if (projection != null) projection.stop(); } catch (Exception ignored) { }
    projection = null;
    if (thread != null) { thread.quitSafely(); thread = null; }
    try { stopForeground(true); } catch (Exception ignored) { }
    notifyState();
  }

  @Override public void onDestroy() {
    shutdown("Screen context is off. Nothing was stored.");
    super.onDestroy();
  }
}
