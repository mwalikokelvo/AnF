package com.coucou.workspace;

import android.accessibilityservice.AccessibilityService;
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
}
