package com.coucou.workspace;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Plain-JVM request contract check. All responses are synthetic. */
public final class AndroidReleaseCheckTest {
  private static final class Reply extends HttpURLConnection {
    final int status, length;
    final byte[] bytes;
    boolean disconnected, read;
    Reply(URL url, int status, int length, byte[] bytes) {
      super(url);
      this.status = status;
      this.length = length;
      this.bytes = bytes;
    }
    @Override public int getResponseCode() {
      require(url.toString().equals("https://api.github.com/repos/mwalikokelvo/AnF/releases?per_page=30"));
      require(getRequestMethod().equals("GET") && !getInstanceFollowRedirects() && !getUseCaches());
      require(getConnectTimeout() == 3000 && getReadTimeout() == 3000);
      require("application/vnd.github+json".equals(getRequestProperty("Accept")));
      require(getRequestProperty("Authorization") == null && getRequestProperty("Cookie") == null);
      return status;
    }
    @Override public int getContentLength() { return length; }
    @Override public InputStream getInputStream() { read = true; return new ByteArrayInputStream(bytes); }
    @Override public void disconnect() { disconnected = true; }
    @Override public boolean usingProxy() { return false; }
    @Override public void connect() {}
  }

  private static void require(boolean value) { if (!value) throw new AssertionError(); }

  private static void check(int status, int length, byte[] bytes, String expected, boolean bodyRead) {
    Reply[] opened = new Reply[1];
    String result = AndroidReleaseCheck.fetch(url -> {
      require(opened[0] == null);
      return opened[0] = new Reply(url, status, length, bytes);
    });
    require(expected.equals(result));
    require(opened[0].disconnected && opened[0].read == bodyRead);
  }

  public static void main(String[] args) {
    String release = "[{\"tag_name\":\"v0.1.80\",\"body\":\"Español\"}]";
    byte[] bytes = release.getBytes(StandardCharsets.UTF_8);
    check(200, bytes.length, bytes, release, true);
    for (int status : new int[]{301, 302, 307, 308, 403, 404, 429, 503}) {
      check(status, bytes.length, bytes, "", false);
    }
    check(200, AndroidReleaseCheck.MAX_BYTES + 1, bytes, "", false);
    check(200, -1, new byte[AndroidReleaseCheck.MAX_BYTES + 1], "", true);
    require(AndroidReleaseCheck.fetch(url -> { throw new IOException("offline fixture"); }).isEmpty());
    require(AndroidReleaseCheck.fetch(url -> { throw new java.net.SocketTimeoutException(); }).isEmpty());
    System.out.println("Android release metadata request checks passed.");
  }
}
