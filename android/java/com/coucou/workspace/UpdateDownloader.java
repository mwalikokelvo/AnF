package com.coucou.workspace;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * In-app Android update download (user, Dec 28, 2026): one tap downloads the
 * exact contract APK inside AnF — never a browser reroute — with progress,
 * Pause (partial kept), Resume (Range), a free-space check before any byte
 * moves, and SHA-256 verification against the release digest before the
 * file is ever offered to Android's installer. Installing itself is the
 * operating system's step and stays the user's tap there.
 */
final class UpdateDownloader {
  private UpdateDownloader() {}

  interface Progress { void on(String phase, long done, long total); }

  static final long MAX_APK_BYTES = 500L * 1024 * 1024;
  private static final Pattern CONTRACT = Pattern.compile(
      "https://github\\.com/mwalikokelvo/AnF/releases/download/v([0-9]+\\.[0-9]+\\.[0-9]+)"
          + "(-(?:[0-9A-Za-z]+-)*preview(?:[.-][0-9A-Za-z]+)*)?/AnF-Android-\\1\\.apk");
  private static final Pattern SHA256 = Pattern.compile("[0-9a-f]{64}");

  /** The APK file name for a contract URL, or null when off-contract. */
  static String assetName(String url) {
    if (url == null) return null;
    Matcher m = CONTRACT.matcher(url);
    return m.matches() ? "AnF-Android-" + m.group(1) + ".apk" : null;
  }

  static boolean validRequest(String url, long size, String digest) {
    return assetName(url) != null && size > 0 && size <= MAX_APK_BYTES
        && digest != null && SHA256.matcher(digest).matches();
  }

  /** Redirects may only stay on GitHub's own hosts, https only. */
  static boolean hostAllowed(URL url) {
    if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
    String host = url.getHost() == null ? "" : url.getHost().toLowerCase(java.util.Locale.ROOT);
    return host.equals("github.com") || host.endsWith(".githubusercontent.com");
  }

  /** Resume offset for an existing partial: kept only when it can be this file. */
  static long resumeOffset(long partialBytes, long size) {
    return partialBytes > 0 && partialBytes <= size ? partialBytes : 0;
  }

  static String sha256Hex(File file) throws Exception {
    MessageDigest digest = MessageDigest.getInstance("SHA-256");
    try (InputStream in = new FileInputStream(file)) {
      byte[] buffer = new byte[64 * 1024];
      int n;
      while ((n = in.read(buffer)) >= 0) digest.update(buffer, 0, n);
    }
    StringBuilder out = new StringBuilder();
    for (byte b : digest.digest()) out.append(String.format(java.util.Locale.ROOT, "%02x", b));
    return out.toString();
  }

  /**
   * Download (or resume) and verify the APK into {@code dir}. Returns the
   * verified file. Pause/interruption keeps the partial; oversize or a hash
   * mismatch deletes it and offers nothing.
   */
  static File download(File dir, String url, long size, String digest,
                       AtomicBoolean cancel, Progress progress) throws Exception {
    String name = assetName(url);
    if (!validRequest(url, size, digest)) throw new IOException("That update file is not on the release contract, so nothing was downloaded.");
    if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Could not create the update folder.");
    File target = new File(dir, name);
    File part = new File(dir, name + ".part");
    if (target.isFile() && target.length() == size && digest.equals(sha256Hex(target))) {
      progress.on("ready", size, size);
      return target;
    }
    long offset = resumeOffset(part.isFile() ? part.length() : 0, size);
    if (part.isFile() && offset == 0 && part.length() > 0) part.delete();
    long remaining = size - offset;
    long free = dir.getUsableSpace();
    if (remaining > 0 && free > 0 && free < remaining + 64L * 1024 * 1024) {
      throw new IOException("Not enough free space: this update still needs "
          + (remaining / 1_000_000) + " MB and the phone has about " + (free / 1_000_000)
          + " MB free. Free some space, then tap Resume.");
    }
    if (offset < size) {
      progress.on("downloading", offset, size);
      HttpURLConnection conn = openFollowing(url, offset);
      try {
        int code = conn.getResponseCode();
        boolean append = offset > 0 && code == 206;
        if (offset > 0 && code == 200) { offset = 0; append = false; } // Range ignored: start over
        if (code != 200 && code != 206) {
          throw new IOException("GitHub answered " + code + ". What arrived is kept; tap Resume to try again.");
        }
        if (append) {
          String range = conn.getHeaderField("Content-Range");
          if (range == null || !range.startsWith("bytes " + offset + "-")) {
            throw new IOException("GitHub resumed from the wrong place, so nothing was appended. Tap Resume to retry.");
          }
        }
        long done = offset;
        long last = System.currentTimeMillis();
        try (InputStream in = conn.getInputStream();
             FileOutputStream out = new FileOutputStream(part, append)) {
          byte[] buffer = new byte[64 * 1024];
          int n;
          while ((n = in.read(buffer)) >= 0) {
            if (cancel.get()) {
              out.flush();
              throw new IOException("Download paused. What arrived is kept — tap Resume to continue where it stopped.");
            }
            done += n;
            if (done > size) {
              out.close();
              part.delete();
              throw new IOException("GitHub sent more than the release says this file is, so the download was stopped and deleted.");
            }
            out.write(buffer, 0, n);
            if (System.currentTimeMillis() - last >= 250) {
              progress.on("downloading", done, size);
              last = System.currentTimeMillis();
            }
          }
          out.flush();
          out.getFD().sync();
        } catch (IOException e) {
          if (e.getMessage() != null && (e.getMessage().startsWith("Download paused")
              || e.getMessage().startsWith("GitHub sent more"))) throw e;
          throw new IOException("The download was interrupted. What arrived is kept — tap Resume to continue where it stopped.");
        }
        if (done != size) {
          throw new IOException("The download ended early. What arrived is kept — tap Resume to continue.");
        }
      } finally {
        conn.disconnect();
      }
    }
    progress.on("verifying", size, size);
    if (part.length() != size || !digest.equals(sha256Hex(part))) {
      part.delete();
      throw new IOException("The downloaded file did not match the release SHA-256, so it was deleted and nothing was offered to install. Tap Download now to try again.");
    }
    if (target.exists()) target.delete();
    if (!part.renameTo(target)) throw new IOException("Could not finish saving the update.");
    progress.on("ready", size, size);
    return target;
  }

  /** Follow redirects by hand; every hop re-checked (https, GitHub hosts, public address). */
  private static HttpURLConnection openFollowing(String raw, long offset) throws Exception {
    URL current = URI.create(raw).toURL();
    for (int hop = 0; hop <= 5; hop++) {
      if (!hostAllowed(current)) throw new IOException("The update address left GitHub, so nothing was downloaded.");
      SafeHttps.check(current);
      HttpURLConnection conn = (HttpURLConnection) current.openConnection();
      conn.setInstanceFollowRedirects(false);
      conn.setConnectTimeout(15000);
      conn.setReadTimeout(60000);
      conn.setRequestProperty("User-Agent", "AnF-Android update download");
      if (offset > 0) conn.setRequestProperty("Range", "bytes=" + offset + "-");
      int code = conn.getResponseCode();
      if (code >= 300 && code < 400) {
        String location = conn.getHeaderField("Location");
        conn.disconnect();
        if (location == null || location.trim().isEmpty()) throw new IOException("GitHub redirected without saying where.");
        current = current.toURI().resolve(location.trim()).toURL();
        continue;
      }
      return conn;
    }
    throw new IOException("Too many redirects from GitHub.");
  }
}
