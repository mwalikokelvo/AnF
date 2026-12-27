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

  @Override protected void onServiceConnected() { instance = this; }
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
  // set-text typing, app navigation. Same gates as Windows: caller must
  // pass the per-app grant (approve) and risky labels need their own
  // approval. Honest limits: gestures need canPerformGestures and this
  // service enabled by the user in Settings; some apps block synthetic
  // gestures/text, and password fields are never typed into.
  private static boolean risky(String label) {
    String l = label == null ? "" : label.toLowerCase();
    return l.matches(".*\\b(send|submit|post|publish|buy|purchase|pay|checkout|erase|wipe|upload|attach|download|export|share|rename|overwrite)\\b.*")
        || l.contains("delete permanently") || l.contains("place order");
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

  public static String computerUse(String kind, String label, double x, double y,
      String text, String target, boolean granted, boolean approved) {
    if (!granted) return "app not on grant list; nothing happened";
    if (risky(label) && !approved) return "risky step needs review first; paused, nothing happened";
    DeskAccessibilityService service = instance;
    if (service == null) return "desk service off; enable AnF Desk in Settings > Accessibility; nothing happened";
    try {
      switch (kind == null ? "" : kind) {
        case "click": case "double-click": {
          if (!Double.isFinite(x) || !Double.isFinite(y) || x < 0 || y < 0)
            return "invalid coordinates; nothing happened";
          Path tap = new Path(); tap.moveTo((float) x, (float) y);
          String first = gesture(tap, 60);
          if ("double-click".equals(kind) && first.contains("completed")) return gesture(tap, 60);
          return first;
        }
        case "drag": {
          // x,y = start; text carries "toX,toY" (bridge has no extra doubles).
          if (!Double.isFinite(x) || !Double.isFinite(y) || text == null || !text.contains(","))
            return "drag needs start and toX,toY; nothing happened";
          String[] to = text.split(",");
          Path drag = new Path(); drag.moveTo((float) x, (float) y);
          drag.lineTo(Float.parseFloat(to[0]), Float.parseFloat(to[1]));
          return gesture(drag, 600);
        }
        case "scroll": {
          double dy = Double.isFinite(y) ? y : -600;
          Path swipe = new Path(); swipe.moveTo(500f, 900f); swipe.lineTo(500f, (float) (900 + dy / 2));
          return gesture(swipe, 250);
        }
        case "type": {
          if (text == null || text.isEmpty() || text.length() > 4000)
            return "type needs 1..4000 chars; nothing happened";
          AccessibilityNodeInfo focus = service.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
          if (focus == null || !focus.isEditable() || focus.isPassword())
            return "no editable non-password field focused; nothing happened";
          Bundle args = new Bundle();
          CharSequence current = focus.getText();
          args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE,
              (current == null ? "" : current.toString()) + text);
          return focus.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
              ? "typed " + text.length() + " chars" : "app refused set-text; nothing happened";
        }
        case "navigate": {
          if (target == null || target.trim().isEmpty()) return "navigate needs a package name; nothing happened";
          android.content.Intent launch =
              service.getPackageManager().getLaunchIntentForPackage(target.trim());
          if (launch == null) return "no launchable app " + target + "; nothing happened";
          launch.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
          service.startActivity(launch);
          return "opened " + target.trim();
        }
        case "key": {
          // Android has no synthetic key chords via accessibility; only
          // global actions. Ctrl+Z undo is therefore honestly unavailable.
          if ("back".equalsIgnoreCase(text)) return service.performGlobalAction(GLOBAL_ACTION_BACK) ? "back" : "back refused";
          if ("home".equalsIgnoreCase(text)) return service.performGlobalAction(GLOBAL_ACTION_HOME) ? "home" : "home refused";
          return "key chords are not available on Android accessibility; nothing happened";
        }
        default: return "unknown action kind; nothing happened";
      }
    } catch (Exception e) {
      return "computer use failed, not retried: " + e.getClass().getSimpleName();
    }
  }
}
