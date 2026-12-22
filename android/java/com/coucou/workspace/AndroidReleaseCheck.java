package com.coucou.workspace;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;

/** One read-only public metadata request; no redirect, installer or arbitrary URL. */
final class AndroidReleaseCheck {
  static final String ENDPOINT = "https://api.github.com/repos/mwalikokelvo/AnF/releases?per_page=30";
  static final int MAX_BYTES = 1024 * 1024;
  private static final int SOCKET_TIMEOUT_MS = 3000;
  private static final long READ_BUDGET = TimeUnit.SECONDS.toNanos(8);

  private AndroidReleaseCheck() {}

  interface Transport {
    HttpURLConnection open(URL url) throws IOException;
  }

  static String fetch() {
    return fetch(url -> (HttpURLConnection) url.openConnection());
  }

  static String fetch(Transport transport) {
    HttpURLConnection connection = null;
    long started = System.nanoTime();
    try {
      connection = transport.open(URI.create(ENDPOINT).toURL());
      connection.setInstanceFollowRedirects(false);
      connection.setUseCaches(false);
      connection.setRequestMethod("GET");
      connection.setConnectTimeout(SOCKET_TIMEOUT_MS);
      connection.setReadTimeout(SOCKET_TIMEOUT_MS);
      connection.setRequestProperty("Accept", "application/vnd.github+json");
      connection.setRequestProperty("User-Agent", "AnF-Android");
      if (connection.getResponseCode() != 200 || connection.getContentLength() > MAX_BYTES) return "";
      try (InputStream input = connection.getInputStream()) {
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        while (System.nanoTime() - started < READ_BUDGET) {
          int count = input.read(chunk);
          if (System.nanoTime() - started >= READ_BUDGET) return "";
          if (count < 0) return body.toString(StandardCharsets.UTF_8.name());
          if (body.size() + count > MAX_BYTES) return "";
          body.write(chunk, 0, count);
        }
      }
    } catch (IOException | RuntimeException ignored) {
      // Offline and unsuccessful checks never interrupt app use.
    } finally {
      if (connection != null) connection.disconnect();
    }
    return "";
  }
}
