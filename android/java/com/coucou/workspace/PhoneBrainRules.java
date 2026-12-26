package com.coucou.workspace;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Pure, Android-free rules for the on-phone brain: the verified model
 * catalogue, checksum helpers, the single memory arbiter, the streaming
 * sentence splitter used for sentence-by-sentence speech, and the small
 * arithmetic behind download resume and the benchmark receipt.
 *
 * Catalogue entries were verified against the Hugging Face API
 * (GET /api/models/{repo}?blobs=true) on 2026-12-26. The official
 * google/gemma-3-4b-it-qat-q4_0-gguf repository is gated (manual approval),
 * so the catalogue uses the ungated bartowski GGUF mirrors and pins the
 * exact LFS SHA-256 and byte size of each file. A download that does not
 * match both is never loaded.
 */
public final class PhoneBrainRules {
  private PhoneBrainRules() {}

  /** One downloadable GGUF model, pinned to an exact file. */
  public static final class Model {
    public final String id;
    public final String label;
    public final String repo;
    public final String fileName;
    public final long sizeBytes;
    public final String sha256;

    Model(String id, String label, String repo, String fileName, long sizeBytes, String sha256) {
      this.id = id;
      this.label = label;
      this.repo = repo;
      this.fileName = fileName;
      this.sizeBytes = sizeBytes;
      this.sha256 = sha256;
    }

    public String downloadUrl() {
      return "https://huggingface.co/" + repo + "/resolve/main/" + fileName + "?download=true";
    }

    /** Human size for honest download prompts, e.g. "2.49 GB". */
    public String sizeLabel() {
      if (sizeBytes >= 1_000_000_000L) return String.format(java.util.Locale.ROOT, "%.2f GB", sizeBytes / 1e9);
      return String.format(java.util.Locale.ROOT, "%.0f MB", sizeBytes / 1e6);
    }
  }

  public static final String DEFAULT_MODEL_ID = "gemma3-4b-q4km";
  public static final String FALLBACK_MODEL_ID = "gemma3-1b-q4km";

  public static final List<Model> CATALOG = Collections.unmodifiableList(Arrays.asList(
      new Model(
          DEFAULT_MODEL_ID,
          "Gemma 3 4B (Q4_K_M) — recommended",
          "bartowski/google_gemma-3-4b-it-GGUF",
          "google_gemma-3-4b-it-Q4_K_M.gguf",
          2489758112L,
          "4996030242583a40aa151ff93f49ed787ac8c25e4120c3ae4588b2e2a7d1ae94"),
      new Model(
          FALLBACK_MODEL_ID,
          "Gemma 3 1B (Q4_K_M) — smaller, faster, weaker",
          "bartowski/google_gemma-3-1b-it-GGUF",
          "google_gemma-3-1b-it-Q4_K_M.gguf",
          806058496L,
          "12bf0fff8815d5f73a3c9b586bd8fee8e7b248c935de70dec367679873d0f29d")));

  public static Model byId(String id) {
    if (id == null) return null;
    for (Model model : CATALOG) if (model.id.equals(id)) return model;
    return null;
  }

  // Context and threading proven on the owner's phone with PocketPal
  // (SM-G998U1, Gemma 3 4B Q4_K_M, ctx 2048, 4 threads, 6.26 tok/s).
  public static final int CONTEXT_TOKENS = 2048;
  public static final int THREADS = 4;
  public static final int MAX_PROMPT_CHARS = 8000;
  public static final int MAX_PREDICT_TOKENS = 512;

  public static boolean promptWithinLimit(String prompt) {
    return prompt != null && !prompt.trim().isEmpty() && prompt.length() <= MAX_PROMPT_CHARS;
  }

  // ---- Checksums -------------------------------------------------------

  public static boolean validSha256(String value) {
    if (value == null || value.length() != 64) return false;
    for (int i = 0; i < value.length(); i++) {
      char c = value.charAt(i);
      boolean hex = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
      if (!hex) return false;
    }
    return true;
  }

  public static String sha256Hex(byte[] bytes) {
    try {
      byte[] digest = MessageDigest.getInstance("SHA-256").digest(bytes);
      StringBuilder out = new StringBuilder(64);
      for (byte b : digest) out.append(String.format(java.util.Locale.ROOT, "%02x", b & 0xff));
      return out.toString();
    } catch (Exception e) {
      throw new IllegalStateException("SHA-256 unavailable", e);
    }
  }

  public static boolean matchesSha256(byte[] bytes, String expected) {
    return validSha256(expected) && sha256Hex(bytes).equalsIgnoreCase(expected);
  }

  // ---- Download resume -------------------------------------------------

  /** Offset to resume from, or 0 when the partial file cannot be trusted. */
  public static long resumeOffset(long partialBytes, long totalBytes) {
    if (partialBytes <= 0 || totalBytes <= 0 || partialBytes >= totalBytes) return 0;
    return partialBytes;
  }

  public static String rangeHeader(long offset) {
    return offset > 0 ? "bytes=" + offset + "-" : null;
  }

  public static int percent(long doneBytes, long totalBytes) {
    if (totalBytes <= 0) return 0;
    long pct = doneBytes * 100 / totalBytes;
    if (pct < 0) return 0;
    if (pct > 100) return 100;
    return (int) pct;
  }

  // ---- Benchmark receipt ------------------------------------------------

  public static double tokensPerSecond(long tokens, long elapsedMs) {
    if (tokens <= 0 || elapsedMs <= 0) return 0;
    return tokens * 1000.0 / elapsedMs;
  }

  // ---- Memory arbiter ----------------------------------------------------

  /**
   * The one memory arbiter. Exactly one heavy holder runs at a time:
   * downloading, loading, generating, or deleting the model are mutually
   * exclusive, and speech output is stopped before a load or generation
   * starts. AnF never claims the LLM, speech recognition, and a resident
   * speech model are all in memory together — recognition has finished
   * before a question reaches the brain, and read-aloud is the Android
   * system voice speaking finished sentences, not a second resident model.
   */
  public static final class Arbiter {
    public enum Holder { NONE, DOWNLOAD, LOAD, GENERATE, DELETE }

    private Holder current = Holder.NONE;

    public synchronized boolean tryAcquire(Holder holder) {
      if (holder == Holder.NONE) return false;
      if (current != Holder.NONE) return false;
      current = holder;
      return true;
    }

    public synchronized void release(Holder holder) {
      if (current == holder) current = Holder.NONE;
    }

    public synchronized Holder current() {
      return current;
    }

    public synchronized boolean busy() {
      return current != Holder.NONE;
    }
  }

  // ---- Streaming sentence splitter ---------------------------------------

  /**
   * Splits a token stream into complete sentences so each can be spoken
   * while the next is still generating. A sentence ends at '.', '!' or '?'
   * followed by whitespace (or the end of the stream via {@link #flush()}).
   * Decimals ("3.5") and ellipses do not end a sentence early.
   */
  public static final class SentenceSplitter {
    private final StringBuilder buffer = new StringBuilder();

    public List<String> feed(String chunk) {
      List<String> sentences = new ArrayList<>();
      if (chunk == null || chunk.isEmpty()) return sentences;
      buffer.append(chunk);
      int start = 0;
      for (int i = 0; i < buffer.length(); i++) {
        char c = buffer.charAt(i);
        if (c != '.' && c != '!' && c != '?' && c != '\n') continue;
        boolean atEnd = i + 1 >= buffer.length();
        if (atEnd) break; // wait for the next chunk to confirm the boundary
        char next = buffer.charAt(i + 1);
        if (c == '.' && next == '.') continue; // ellipsis, not a full stop
        if (c == '.' && i > 0 && Character.isDigit(buffer.charAt(i - 1)) && Character.isDigit(next)) continue;
        if (c != '\n' && next != ' ' && next != '\n' && next != '"' && next != '\'') continue;
        String sentence = buffer.substring(start, i + 1).trim();
        if (!sentence.isEmpty()) sentences.add(sentence);
        start = i + 1;
      }
      if (start > 0) buffer.delete(0, start);
      return sentences;
    }

    /** Whatever is left when generation ends. */
    public String flush() {
      String rest = buffer.toString().trim();
      buffer.setLength(0);
      return rest;
    }
  }

  static byte[] utf8(String text) {
    return text.getBytes(StandardCharsets.UTF_8);
  }
}
