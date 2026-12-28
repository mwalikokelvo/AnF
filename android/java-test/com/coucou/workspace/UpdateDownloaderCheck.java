package com.coucou.workspace;

import java.io.File;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;

/** Plain-JVM contract check for the in-app update download rules. Synthetic only. */
public final class UpdateDownloaderCheck {
  private static void require(boolean ok, String what) {
    if (!ok) throw new AssertionError(what);
  }

  public static void main(String[] args) throws Exception {
    String digest = "0".repeat(64);
    String good = "https://github.com/mwalikokelvo/AnF/releases/download/v0.1.80/AnF-Android-0.1.80.apk";
    require("AnF-Android-0.1.80.apk".equals(UpdateDownloader.assetName(good)), "contract name");
    require(UpdateDownloader.validRequest(good, 34_000_000, digest), "valid request");
    String preview = "https://github.com/mwalikokelvo/AnF/releases/download/v0.1.80-christmas-preview.2/AnF-Android-0.1.80.apk";
    require(UpdateDownloader.validRequest(preview, 34_000_000, digest), "preview contract");
    // Hostile: every off-contract shape is refused before any byte moves.
    for (String bad : new String[]{
        "https://github.com/mwalikokelvo/AnF/releases/download/v0.1.80/AnF-Android-0.1.79.apk",
        "https://github.com/evil/AnF/releases/download/v0.1.80/AnF-Android-0.1.80.apk",
        "http://github.com/mwalikokelvo/AnF/releases/download/v0.1.80/AnF-Android-0.1.80.apk",
        "https://github.com/mwalikokelvo/AnF/releases/download/v0.1.80-beta/AnF-Android-0.1.80.apk",
        "https://huggingface.co/x/AnF-Android-0.1.80.apk",
        good + "?x=1", "", null}) {
      require(!UpdateDownloader.validRequest(bad, 34_000_000, digest), "refused: " + bad);
    }
    require(!UpdateDownloader.validRequest(good, 0, digest), "zero size refused");
    require(!UpdateDownloader.validRequest(good, UpdateDownloader.MAX_APK_BYTES + 1, digest), "oversize refused");
    require(!UpdateDownloader.validRequest(good, 100, "xyz"), "bad digest refused");
    require(!UpdateDownloader.validRequest(good, 100, digest.toUpperCase()), "uppercase digest refused");
    // Redirect hosts: GitHub only.
    require(UpdateDownloader.hostAllowed(URI.create("https://github.com/x").toURL()), "github ok");
    require(UpdateDownloader.hostAllowed(URI.create("https://objects.githubusercontent.com/x").toURL()), "asset host ok");
    require(!UpdateDownloader.hostAllowed(URI.create("https://evilgithubusercontent.com/x").toURL()), "lookalike refused");
    require(!UpdateDownloader.hostAllowed(URI.create("http://github.com/x").toURL()), "http refused");
    // Resume arithmetic.
    require(UpdateDownloader.resumeOffset(0, 100) == 0, "fresh");
    require(UpdateDownloader.resumeOffset(40, 100) == 40, "resume");
    require(UpdateDownloader.resumeOffset(100, 100) == 100, "complete partial verifies");
    require(UpdateDownloader.resumeOffset(101, 100) == 0, "oversize partial restarts");
    // Hash of a known file.
    File tmp = Files.createTempFile("anf-update-check", ".apk").toFile();
    Files.write(tmp.toPath(), "installer bytes".getBytes(StandardCharsets.UTF_8));
    StringBuilder expected = new StringBuilder();
    for (byte b : MessageDigest.getInstance("SHA-256").digest("installer bytes".getBytes(StandardCharsets.UTF_8))) {
      expected.append(String.format(java.util.Locale.ROOT, "%02x", b));
    }
    require(expected.toString().equals(UpdateDownloader.sha256Hex(tmp)), "sha256");
    tmp.delete();
    System.out.println("UpdateDownloaderCheck ok");
  }
}
