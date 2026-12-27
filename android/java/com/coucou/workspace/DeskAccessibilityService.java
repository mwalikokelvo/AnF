package com.coucou.workspace;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.graphics.Path;
import android.os.Bundle;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import android.graphics.Rect;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Desk lane on Android: reads the active window's accessibility tree only
 * when the user has enabled this service in system settings, and invokes a
 * control only on an explicit approved request from the pill. Password and
 * editable nodes are reported as ineligible and are never invoked.
 */
public class DeskAccessibilityService extends AccessibilityService {
  private static volatile DeskAccessibilityService instance;

  public static boolean available() { return instance != null; }

  @Override protected void onServiceConnected() { instance = this; loadComputerUseState(); }
  @Override public boolean onUnbind(android.content.Intent intent) {
    if (instance == this) instance = null;
    return super.onUnbind(intent);
  }
  @Override public void onAccessibilityEvent(AccessibilityEvent event) { }
  @Override public void onInterrupt() { }
  @Override public void onDestroy() { if (instance == this) instance = null; super.onDestroy(); }

  public static String snapshotJson() {
    DeskAccessibilityService service = instance;
    try {
      JSONObject out = new JSONObject();
      out.put("backend", "android-accessibility");
      if (service == null) {
        out.put("available", false);
        out.put("note", "Desk accessibility service is off. Enable it in Android Settings > Accessibility > AnF Desk.");
        out.put("controls", new JSONArray());
        return out.toString();
      }
      AccessibilityNodeInfo root = service.getRootInActiveWindow();
      JSONArray controls = new JSONArray();
      if (root != null) walk(root, "0", controls);
      out.put("available", root != null);
      out.put("note", root != null ? "active window accessibility tree" : "no active window");
      out.put("controls", controls);
      return out.toString();
    } catch (Exception e) {
      return "{\"backend\":\"android-accessibility\",\"available\":false,\"note\":\"snapshot failed\",\"controls\":[]}";
    }
  }

  private static void walk(AccessibilityNodeInfo node, String path, JSONArray out) throws Exception {
    if (out.length() >= 300) return;
    CharSequence text = node.getText();
    CharSequence desc = node.getContentDescription();
    String name = desc != null && desc.length() > 0 ? desc.toString()
        : text != null ? text.toString() : "";
    Rect rect = new Rect();
    node.getBoundsInScreen(rect);
    JSONObject control = new JSONObject();
    control.put("id", "a11y-" + path);
    // Never expose typed content from editable/password fields.
    control.put("name", node.isPassword() || node.isEditable() ? "" : name);
    control.put("role", node.getClassName() == null ? "control" : node.getClassName().toString());
    JSONObject bounds = new JSONObject();
    bounds.put("x", rect.left); bounds.put("y", rect.top);
    bounds.put("w", rect.width()); bounds.put("h", rect.height());
    control.put("bounds", bounds);
    control.put("enabled", node.isEnabled());
    control.put("editable", node.isEditable());
    control.put("password", node.isPassword());
    control.put("invokable", node.isClickable());
    control.put("windowId", String.valueOf(node.getWindowId()));
    out.put(control);
    for (int i = 0; i < node.getChildCount(); i++) {
      AccessibilityNodeInfo child = node.getChild(i);
      if (child != null) walk(child, path + "." + i, out);
    }
  }

  /** Approved invoke only; caller (pill confirm) owns approval policy. */
  public static String invoke(String id, boolean approve, String name, String role, String windowId, double x, double y, double w, double h) {
    if (!approve) return "not approved; nothing happened";
    if (!Double.isFinite(x) || !Double.isFinite(y) || !Double.isFinite(w) || !Double.isFinite(h)) return "invalid target bounds; nothing happened";
    DeskAccessibilityService service = instance;
    if (service == null || id == null || !id.startsWith("a11y-")) return "desk service unavailable; nothing happened";
    AccessibilityNodeInfo node = service.getRootInActiveWindow();
    if (node == null) return "no active window; nothing happened";
    String[] parts = id.substring(5).split("\\.");
    if (parts.length < 2) return "root is not a target; nothing happened";
    try {
      for (int i = 1; i < parts.length; i++) {
        node = node.getChild(Integer.parseInt(parts[i]));
        if (node == null) return "control no longer present; nothing happened";
      }
    } catch (Exception e) {
      return "control no longer present; nothing happened";
    }
    CharSequence desc = node.getContentDescription();
    CharSequence text = node.getText();
    String actualName = desc != null && desc.length() > 0 ? desc.toString() : text != null ? text.toString() : "";
    String actualRole = node.getClassName() == null ? "control" : node.getClassName().toString();
    if (!actualName.equals(name) || !actualRole.equals(role)
        || !String.valueOf(node.getWindowId()).equals(windowId)) {
      return "target changed since approval; nothing happened";
    }
    if (!node.isEnabled() || node.isEditable() || node.isPassword() || !node.isClickable()) {
      return "control is not an eligible target; nothing happened";
    }
    Rect rect = new Rect();
    node.getBoundsInScreen(rect);
    if (Math.abs(rect.left - x) > 24 || Math.abs(rect.top - y) > 24
        || Math.abs(rect.width() - w) > 24 || Math.abs(rect.height() - h) > 24) {
      return "target moved since approval; nothing happened";
    }
    boolean ok = node.performAction(AccessibilityNodeInfo.ACTION_CLICK);
    return ok ? "invoked" : "invoke failed, not retried";
  }

  // --- Computer-use hands lane (user-granted): gesture click/scroll,
  // set-text typing, app navigation. The fences live here, not in the
  // caller: grant list + approval state are stored natively (persisted
  // in this install), every action is bound to the granted package in
  // the foreground, navigate opens only the granted package, and the
  // bridge in MainActivity additionally requires the brain token.
  // Classifier lists mirror TS computer-use.ts / Rust computer_use.rs;
  // shared vectors: windows/tests/computer-use-vectors.json.
  private static final java.util.Set<String> cuGrants =
      java.util.Collections.synchronizedSet(new java.util.HashSet<>());
  private static volatile boolean cuAutoApproveUnknown = false;
  private static volatile String cuPendingApproval = "";
  private static volatile long cuPendingApprovalUntil = 0;

  private void loadComputerUseState() {
    try {
      android.content.SharedPreferences prefs =
          getSharedPreferences("computer-use", MODE_PRIVATE);
      cuGrants.clear();
      cuGrants.addAll(prefs.getStringSet("grants", new java.util.HashSet<>()));
    } catch (Exception ignored) { }
  }

  private static void saveComputerUseState() {
    DeskAccessibilityService service = instance;
    if (service == null) return;
    try {
      service.getSharedPreferences("computer-use", MODE_PRIVATE).edit()
          .putStringSet("grants", new java.util.HashSet<>(cuGrants)).apply();
    } catch (Exception ignored) { }
  }

  public static String computerUseGrant(String pkg) {
    if (instance == null)
      return "desk service off; enable AnF Desk in Settings > Accessibility first; nothing happened";
    if (pkg == null || !pkg.matches("[A-Za-z0-9_.]{3,120}"))
      return "grant needs an app package name (e.g. com.example.mail); nothing happened";
    cuGrants.add(pkg);
    saveComputerUseState();
    return "granted " + pkg + "; actions act only while it is in the foreground";
  }

  public static String computerUseRevoke(String pkg) {
    if (pkg == null || pkg.isEmpty()) cuGrants.clear();
    else cuGrants.remove(pkg);
    cuPendingApproval = "";
    saveComputerUseState();
    return "grant removed";
  }

  /** Per-session auto-approve for unrecognised clicks; default off.
   *  Stored natively; risky actions still need one-shot approval. */
  public static String computerUseSetAutoApprove(boolean enabled) {
    cuAutoApproveUnknown = enabled;
    return enabled ? "auto-approve unknown clicks on for this session"
        : "auto-approve unknown clicks off";
  }

  /** One-shot approval for the exact next risky/unknown action. */
  public static String computerUseApprove(String pkg, String kind, String label) {
    cuPendingApproval = pkg + "|" + kind + "|" + label;
    cuPendingApprovalUntil = System.currentTimeMillis() + 60000;
    return "approved one " + kind + " in " + pkg;
  }

  private static boolean hasWord(String label, String... words) {
    String l = label == null ? "" : label.toLowerCase();
    for (String w : l.split("[^a-z0-9]+"))
      for (String word : words) if (w.equals(word)) return true;
    return false;
  }
  private static boolean hasPhrase(String label, String... phrases) {
    String l = label == null ? "" : label.toLowerCase();
    for (String p : phrases) if (l.contains(p)) return true;
    return false;
  }
  private static boolean looksLikePassword(String text) {
    if (text == null || text.length() < 8) return false;
    boolean lower = false, upper = false, digit = false, symbol = false;
    for (char c : text.toCharArray()) {
      if (Character.isWhitespace(c)) return false;
      if (Character.isLowerCase(c)) lower = true;
      else if (Character.isUpperCase(c)) upper = true;
      else if (Character.isDigit(c)) digit = true;
      else symbol = true;
    }
    return (lower ? 1 : 0) + (upper ? 1 : 0) + (digit ? 1 : 0) + (symbol ? 1 : 0) >= 3;
  }

  /** Risk from action + target; mirrors the TS/Rust classifier. */
  private static String classifyRisk(String kind, String label, String text, String keysCsv) {
    String risk = "normal";
    if (hasWord(label, "buy", "purchase", "pay", "checkout")
        || hasPhrase(label, "place order", "confirm order", "confirm payment",
            "complete purchase", "pay now")) risk = "purchase";
    else if (hasWord(label, "delete", "erase", "wipe", "remove", "discard")
        || hasPhrase(label, "delete permanently", "permanent delete",
            "empty trash", "empty recycle")) risk = "permanent-delete";
    else if (hasWord(label, "send", "submit", "post", "publish", "deliver",
            "forward", "reply", "confirm", "ok", "yes", "continue", "proceed",
            "accept", "agree", "allow")
        || hasPhrase(label, "reply all")) risk = "send";
    else if (hasWord(label, "upload", "attach", "download", "export", "share",
            "rename", "overwrite")
        || hasPhrase(label, "save as", "move file")) risk = "file";
    if ("key".equals(kind) && keysCsv != null) {
      String k = keysCsv.toLowerCase();
      java.util.List<String> keys = java.util.Arrays.asList(k.split(","));
      if (keys.contains("delete") || keys.contains("del")) risk = "permanent-delete";
      else if (keys.contains("enter") || keys.contains("return")) risk = "send";
      else if (keys.contains("alt") && keys.contains("f4")) risk = "send";
      else if ((keys.contains("ctrl") || keys.contains("control"))
          && (keys.contains("q") || keys.contains("w"))) risk = "send";
      else if ((keys.contains("ctrl") || keys.contains("control"))
          && keys.contains("v") && "normal".equals(risk)) risk = "file";
    }
    if ("type".equals(kind)) {
      if (text != null && (text.contains("\n") || text.contains("\r"))) risk = "send";
      if (hasWord(label, "password", "passcode", "pin", "otp")) risk = "send";
      if (looksLikePassword(text)) risk = "send";
    }
    return risk;
  }

  private static boolean needsReview(String kind, String label, String text, String keysCsv) {
    if (!"normal".equals(classifyRisk(kind, label, text, keysCsv))) return true;
    if (("click".equals(kind) || "double-click".equals(kind) || "drag".equals(kind))
        && !cuAutoApproveUnknown
        && !hasWord(label, "save", "cancel", "close", "back", "open", "select",
            "edit", "view", "search", "find", "refresh", "reload", "zoom",
            "play", "pause", "stop", "scroll", "focus", "field", "menu",
            "tab", "expand", "collapse")) return true;
    return false;
  }

  private static String gesture(Path path, long ms) {
    DeskAccessibilityService service = instance;
    if (service == null) return "desk service off; enable AnF Desk in Settings > Accessibility; nothing happened";
    GestureDescription gesture = new GestureDescription.Builder()
        .addStroke(new GestureDescription.StrokeDescription(path, 0, ms)).build();
    CountDownLatch done = new CountDownLatch(1);
    boolean[] ok = {false};
    boolean dispatched = service.dispatchGesture(gesture, new GestureResultCallback() {
      @Override public void onCompleted(GestureDescription g) { ok[0] = true; done.countDown(); }
      @Override public void onCancelled(GestureDescription g) { done.countDown(); }
    }, null);
    if (!dispatched) return "gesture refused by Android; nothing happened";
    try { done.await(2, TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    return ok[0] ? "gesture completed" : "gesture dispatched, completion unconfirmed";
  }

  private static String foregroundPackage(DeskAccessibilityService service) {
    AccessibilityNodeInfo root = service.getRootInActiveWindow();
    CharSequence pkg = root == null ? null : root.getPackageName();
    return pkg == null ? "" : pkg.toString();
  }

  public static String computerUse(String pkg, String kind, String label,
      double x, double y, double toX, double toY, int dx, int dy,
      String text, String keysCsv, String target) {
    DeskAccessibilityService service = instance;
    if (service == null)
      return "desk service off; enable AnF Desk in Settings > Accessibility; nothing happened";
    if (pkg == null || !cuGrants.contains(pkg))
      return "no native grant for " + pkg + " in this install; nothing happened";
    String k = kind == null ? "" : kind;
    // App/package binding: act only while the granted package is in
    // the foreground; navigate may only open the granted package.
    if ("navigate".equals(k)) {
      if (target == null || !target.trim().equals(pkg))
        return "navigate opens only the granted package " + pkg + "; nothing happened";
    } else {
      String fg = foregroundPackage(service);
      if (!fg.equals(pkg))
        return "foreground is " + (fg.isEmpty() ? "unknown" : fg)
            + ", not granted package " + pkg + "; nothing happened";
    }
    if (needsReview(k, label, text, keysCsv)) {
      String want = pkg + "|" + k + "|" + label;
      boolean approved = want.equals(cuPendingApproval)
          && System.currentTimeMillis() <= cuPendingApprovalUntil;
      cuPendingApproval = ""; // one-shot, consumed either way
      if (!approved)
        return classifyRisk(k, label, text, keysCsv)
            + " step needs review first; paused, nothing happened";
    }
    try {
      android.util.DisplayMetrics metrics =
          service.getResources().getDisplayMetrics();
      switch (k) {
        case "click": case "double-click": case "drag": {
          if (!Double.isFinite(x) || !Double.isFinite(y)
              || x < 0 || y < 0 || x >= metrics.widthPixels || y >= metrics.heightPixels)
            return "coordinates outside the display; nothing happened";
          if ("drag".equals(k)) {
            if (!Double.isFinite(toX) || !Double.isFinite(toY)
                || toX < 0 || toY < 0
                || toX >= metrics.widthPixels || toY >= metrics.heightPixels)
              return "drag destination outside the display; nothing happened";
            Path drag = new Path(); drag.moveTo((float) x, (float) y);
            drag.lineTo((float) toX, (float) toY);
            return gesture(drag, 600) + " at " + (int) x + "," + (int) y
                + " -> " + (int) toX + "," + (int) toY + " in " + pkg;
          }
          Path tap = new Path(); tap.moveTo((float) x, (float) y);
          String first = gesture(tap, 60);
          if ("double-click".equals(k) && first.contains("completed"))
            return gesture(tap, 60) + " at " + (int) x + "," + (int) y + " in " + pkg;
          return first + " at " + (int) x + "," + (int) y + " in " + pkg;
        }
        case "move":
          return "pointer move is not available on Android accessibility; nothing happened";
        case "scroll": {
          if ((dx == 0 && dy == 0) || Math.abs(dx) > 12000 || Math.abs(dy) > 12000)
            return "scroll delta out of range; nothing happened";
          float cx = metrics.widthPixels / 2f;
          float cy = metrics.heightPixels / 2f;
          Path swipe = new Path(); swipe.moveTo(cx, cy);
          swipe.lineTo(cx - dx / 2f, cy - dy / 2f);
          return gesture(swipe, 250) + " scroll dx=" + dx + " dy=" + dy + " in " + pkg;
        }
        case "type": {
          if (text == null || text.isEmpty() || text.length() > 4000)
            return "type needs 1..4000 chars; nothing happened";
          AccessibilityNodeInfo focus = service.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
          if (focus == null || !focus.isEditable() || focus.isPassword())
            return "no editable non-password field focused; nothing happened";
          CharSequence focusPkg = focus.getPackageName();
          if (focusPkg == null || !pkg.equals(focusPkg.toString()))
            return "focused field is not in granted package " + pkg + "; nothing happened";
          Bundle args = new Bundle();
          CharSequence current = focus.getText();
          args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE,
              (current == null ? "" : current.toString()) + text);
          return focus.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
              ? "typed " + text.length() + " chars in " + pkg
              : "app refused set-text; nothing happened";
        }
        case "navigate": {
          android.content.Intent launch =
              service.getPackageManager().getLaunchIntentForPackage(pkg);
          if (launch == null) return "no launchable app " + pkg + "; nothing happened";
          launch.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
          service.startActivity(launch);
          return "opened granted package " + pkg;
        }
        case "key": {
          // Android has no synthetic key chords via accessibility; only
          // global actions. Ctrl+Z undo is therefore honestly unavailable.
          String key = keysCsv == null ? "" : keysCsv.toLowerCase();
          if (key.equals("back")) return service.performGlobalAction(GLOBAL_ACTION_BACK) ? "back" : "back refused";
          if (key.equals("home")) return service.performGlobalAction(GLOBAL_ACTION_HOME) ? "home" : "home refused";
          return "key chords are not available on Android accessibility; nothing happened";
        }
        default: return "unknown action kind; nothing happened";
      }
    } catch (Exception e) {
      return "computer use failed, not retried: " + e.getClass().getSimpleName();
    }
  }
}
