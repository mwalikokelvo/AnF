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
 * match both is never loaded. Qwen3-1.7B (Apache-2.0, base repo
 * Qwen/Qwen3-1.7B) was added 2026-12-26 as a half-size option; the
 * Gemma 3 4B stays the default and first in catalogue order.
 */
public final class PhoneBrainRules {
  private PhoneBrainRules() {}

  /** One downloadable GGUF model, pinned to an exact file. */
  public static final class Model {
    public final String id;
    public final String label;
    public final String repo;
    /** Pinned Hugging Face revision (commit), never the moving main branch. */
    public final String revision;
    public final String fileName;
    public final long sizeBytes;
    public final String sha256;
    /** Licence the user accepts by downloading, shown in the panel. */
    public final String licence;

    Model(String id, String label, String repo, String revision, String fileName,
        long sizeBytes, String sha256, String licence) {
      this.id = id;
      this.label = label;
      this.repo = repo;
      this.revision = revision;
      this.fileName = fileName;
      this.sizeBytes = sizeBytes;
      this.sha256 = sha256;
      this.licence = licence;
    }

    public String downloadUrl() {
      return "https://huggingface.co/" + repo + "/resolve/" + revision + "/" + fileName + "?download=true";
    }

    /** Human size for honest download prompts, e.g. "2.49 GB". */
    public String sizeLabel() {
      if (sizeBytes >= 1_000_000_000L) return String.format(java.util.Locale.ROOT, "%.2f GB", sizeBytes / 1e9);
      return String.format(java.util.Locale.ROOT, "%.0f MB", sizeBytes / 1e6);
    }
  }

  public static final String DEFAULT_MODEL_ID = "gemma3-4b-q4km";
  public static final String QWEN_MODEL_ID = "qwen3-1.7b-q4km";
  public static final String FALLBACK_MODEL_ID = "gemma3-1b-q4km";

  public static final List<Model> CATALOG = Collections.unmodifiableList(Arrays.asList(
      new Model(
          DEFAULT_MODEL_ID,
          "Gemma 3 4B (Q4_K_M) — recommended",
          "bartowski/google_gemma-3-4b-it-GGUF",
          "71506238f970075ca85125cd749c28b1b0eee84e",
          "google_gemma-3-4b-it-Q4_K_M.gguf",
          2489758112L,
          "4996030242583a40aa151ff93f49ed787ac8c25e4120c3ae4588b2e2a7d1ae94",
          "Gemma Terms of Use"),
      new Model(
          QWEN_MODEL_ID,
          "Qwen3 1.7B (Q4_K_M) — half the size, faster, weaker nuance/Spanish",
          "bartowski/Qwen_Qwen3-1.7B-GGUF",
          "dcb19155b962dbb6389f4691a982043a8e651022",
          "Qwen_Qwen3-1.7B-Q4_K_M.gguf",
          1282439584L,
          "72c5c3cb38fa32d5256e2fe30d03e7a64c6c79e668ad84057e3bd66e250b24fb",
          "Apache-2.0"),
      new Model(
          FALLBACK_MODEL_ID,
          "Gemma 3 1B (Q4_K_M) — smaller, faster, weaker",
          "bartowski/google_gemma-3-1b-it-GGUF",
          "116f76234503685a98f572982177b11d44ec8ff1",
          "google_gemma-3-1b-it-Q4_K_M.gguf",
          806058496L,
          "12bf0fff8815d5f73a3c9b586bd8fee8e7b248c935de70dec367679873d0f29d",
          "Gemma Terms of Use")));

  public static Model byId(String id) {
    if (id == null) return null;
    for (Model model : CATALOG) if (model.id.equals(id)) return model;
    return null;
  }

  // Context and threading proven on the owner's phone with PocketPal
  // (SM-G998U1, Gemma 3 4B Q4_K_M, ctx 2048, 4 threads, 6.26 tok/s).
  public static final int CONTEXT_TOKENS = 2048;
  public static final int THREADS = 4;

  /** Never oversubscribe a small phone: at most the proven 4 threads. */
  public static int threadsFor(int cores) {
    if (cores <= 0) return 1;
    return Math.min(THREADS, cores);
  }

  /**
   * Hard RAM floor per model (total device RAM, MB). A marketed 6 GB
   * phone reports roughly 5.5-5.8 GB, so the 4B floor sits below that;
   * a 4 GB phone (about 3.7 GB reported) is refused the 4B instead of
   * being killed by the low-memory killer mid-answer. Unknown RAM (0)
   * is not a refusal. The UI warns and preselects the 1B well above
   * these floors.
   */
  public static boolean modelFitsRam(String modelId, long totalMemMb) {
    if (byId(modelId) == null) return false;
    if (totalMemMb <= 0) return true;
    if (DEFAULT_MODEL_ID.equals(modelId)) return totalMemMb >= 5000;
    // 1.28 GB weights + 2048-token KV cache: a marketed 4 GB phone
    // (about 3.7 GB reported) can hold it; below that, refuse honestly.
    if (QWEN_MODEL_ID.equals(modelId)) return totalMemMb >= 3400;
    if (FALLBACK_MODEL_ID.equals(modelId)) return totalMemMb >= 2500;
    return false;
  }

  /** Honest next step when a model is refused for RAM: name a smaller
   *  catalogue model that actually fits this phone, or nothing. */
  public static String smallerModelSuggestion(String modelId, long totalMemMb) {
    if (DEFAULT_MODEL_ID.equals(modelId) && modelFitsRam(QWEN_MODEL_ID, totalMemMb)) {
      return " Choose the smaller Qwen3 1.7B or Gemma 1B model instead.";
    }
    if ((DEFAULT_MODEL_ID.equals(modelId) || QWEN_MODEL_ID.equals(modelId))
        && modelFitsRam(FALLBACK_MODEL_ID, totalMemMb)) {
      return " Choose the smaller Gemma 1B model instead.";
    }
    return "";
  }

  /**
   * Normalise chat turns for a stateless model: the whole bounded
   * history is re-sent every ask, so it must start with the user and
   * alternate. Leading assistant turns are dropped and consecutive
   * same-role turns are merged (a saved-but-unanswered question followed
   * by a new question is one user turn, not two).
   */
  public static List<String[]> normalizeTurns(List<String[]> turns) {
    List<String[]> out = new ArrayList<>();
    for (String[] turn : turns) {
      if (turn == null || turn.length < 2 || turn[1] == null || turn[1].trim().isEmpty()) continue;
      String role = turn[0];
      if (!"user".equals(role) && !"assistant".equals(role)) continue;
      if (out.isEmpty() && "assistant".equals(role)) continue;
      if (!out.isEmpty() && out.get(out.size() - 1)[0].equals(role)) {
        String[] last = out.get(out.size() - 1);
        last[1] = last[1] + "\n" + turn[1].trim();
      } else {
        out.add(new String[] {role, turn[1].trim()});
      }
    }
    return out;
  }
  // Prompt + history + system text + 512 predicted tokens must fit the
  // 2048-token context. Character caps are a conservative proxy (roughly
  // four characters per English token); dense text can still be refused
  // by the model, and that refusal is surfaced honestly.
  public static final int MAX_PROMPT_CHARS = 3500;
  public static final int MAX_HISTORY_CHARS = 1500;
  public static final int MAX_HISTORY_MESSAGES = 6;
  public static final int MAX_PREDICT_TOKENS = 512;

  public static boolean promptWithinLimit(String prompt) {
    return promptWithinLimit(prompt, 0);
  }

  public static boolean promptWithinLimit(String prompt, int historyChars) {
    return prompt != null && !prompt.trim().isEmpty()
        && prompt.length() <= MAX_PROMPT_CHARS
        && historyChars >= 0 && historyChars <= MAX_HISTORY_CHARS;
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

  /** Redirects may only stay on Hugging Face hosts; the SHA-256 pin then
   *  guarantees the bytes, and no other host is ever contacted. */
  public static boolean allowedDownloadHost(String host) {
    if (host == null) return false;
    String h = host.toLowerCase(java.util.Locale.ROOT);
    return h.equals("huggingface.co") || h.endsWith(".huggingface.co") || h.endsWith(".hf.co");
  }

  /** A 206 reply must continue exactly where the partial file stopped and
   *  must describe the pinned total size, or appending would corrupt it. */
  public static boolean validContentRange(String header, long expectedStart, long totalBytes) {
    if (header == null) return false;
    java.util.regex.Matcher m = java.util.regex.Pattern
        .compile("bytes (\\d+)-(\\d+)/(\\d+)").matcher(header.trim());
    if (!m.matches()) return false;
    try {
      long start = Long.parseLong(m.group(1));
      long end = Long.parseLong(m.group(2));
      long total = Long.parseLong(m.group(3));
      return start == expectedStart && total == totalBytes && end >= start && end < total;
    } catch (NumberFormatException e) {
      return false;
    }
  }

  // ---- Benchmark receipt ------------------------------------------------

  public static double tokensPerSecond(long tokens, long elapsedMs) {
    if (tokens <= 0 || elapsedMs <= 0) return 0;
    return tokens * 1000.0 / elapsedMs;
  }

  // ---- Memory arbiter ----------------------------------------------------

  /**
   * The one memory arbiter. Exactly one heavy holder runs at a time:
   * downloading, generating (which includes loading), or deleting the
   * model are mutually exclusive, and speech output is stopped before a
   * load or generation
   * starts. AnF never claims the LLM, speech recognition, and a resident
   * speech model are all in memory together — recognition has finished
   * before a question reaches the brain, and read-aloud is the Android
   * system voice speaking finished sentences, not a second resident model.
   */
  public static final class Arbiter {
    public enum Holder { NONE, DOWNLOAD, GENERATE, DELETE }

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

  // ---- Thinking-mode honesty ---------------------------------------------

  /**
   * Qwen3 is a hybrid thinking model: left alone it can emit a
   * {@code <think>...</think>} block before the answer. AnF asks it not
   * to (the {@code /no_think} soft switch on the final user turn) and
   * still strips any think block from the token stream, so raw
   * reasoning is never shown as the reply and never spoken by TTS.
   * Other catalogue models get no suffix.
   */
  public static String promptSuffixFor(String modelId) {
    return QWEN_MODEL_ID.equals(modelId) ? " /no_think" : "";
  }

  /**
   * Streaming filter removing {@code <think>...</think>} blocks (and
   * stray think tags) across chunk boundaries. Text outside a think
   * block passes through unchanged; a partial tag at a chunk end is
   * held until the next chunk decides it.
   */
  public static final class ThinkStripper {
    private static final String OPEN = "<think>";
    private static final String CLOSE = "</think>";
    private final StringBuilder held = new StringBuilder();
    private int depth;

    public String feed(String chunk) {
      if (chunk == null || chunk.isEmpty()) return "";
      held.append(chunk);
      StringBuilder out = new StringBuilder();
      while (true) {
        int openAt = held.indexOf(OPEN);
        int closeAt = held.indexOf(CLOSE);
        if (depth == 0) {
          if (closeAt >= 0 && (openAt < 0 || closeAt < openAt)) {
            // Stray close tag outside a think block: drop it, keep text.
            out.append(held, 0, closeAt);
            held.delete(0, closeAt + CLOSE.length());
            continue;
          }
          if (openAt >= 0) {
            out.append(held, 0, openAt);
            held.delete(0, openAt + OPEN.length());
            depth = 1;
            continue;
          }
          int keep = Math.max(partialTagSuffix(held, OPEN), partialTagSuffix(held, CLOSE));
          int release = held.length() - keep;
          if (release > 0) {
            out.append(held, 0, release);
            held.delete(0, release);
          }
          break;
        }
        // Inside a think block (depth >= 1): nested opens raise the
        // depth, closes lower it; nothing is released until depth 0.
        if (openAt >= 0 && (closeAt < 0 || openAt < closeAt)) {
          held.delete(0, openAt + OPEN.length());
          depth++;
          continue;
        }
        if (closeAt >= 0) {
          held.delete(0, closeAt + CLOSE.length());
          depth--;
          continue;
        }
        int keep = Math.max(partialTagSuffix(held, OPEN), partialTagSuffix(held, CLOSE));
        held.delete(0, held.length() - keep);
        break;
      }
      return out.toString();
    }

    /** End of stream: anything held outside a think block is real text. */
    public String flush() {
      String rest = depth == 0 ? held.toString() : "";
      held.setLength(0);
      depth = 0;
      return rest;
    }

    private static int partialTagSuffix(CharSequence text, String tag) {
      int max = Math.min(text.length(), tag.length() - 1);
      for (int len = max; len > 0; len--) {
        boolean match = true;
        for (int i = 0; i < len; i++) {
          if (text.charAt(text.length() - len + i) != tag.charAt(i)) { match = false; break; }
        }
        if (match) return len;
      }
      return 0;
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
        // Closing quotes/brackets belong to the sentence they close.
        int end = i + 1;
        if (c != '\n') {
          while (end < buffer.length() && "\"')\u201d\u2019".indexOf(buffer.charAt(end)) >= 0) end++;
        }
        if (end >= buffer.length()) break; // wait for the next chunk to confirm
        char next = buffer.charAt(end);
        if (c == '.' && next == '.') continue; // ellipsis, not a full stop
        if (c == '.' && i > 0 && Character.isDigit(buffer.charAt(i - 1)) && Character.isDigit(next)) continue;
        if (c == '.' && isAbbreviation(buffer, start, i)) continue;
        if (c != '\n' && !Character.isWhitespace(next)) continue;
        String sentence = buffer.substring(start, end).trim();
        if (!sentence.isEmpty()) sentences.add(sentence);
        start = end;
        i = end - 1;
      }
      if (start > 0) buffer.delete(0, start);
      return sentences;
    }

    /** Titles and initials ("Dr. Smith", "J. R. Tolkien") are not full stops. */
    private static boolean isAbbreviation(CharSequence text, int start, int dot) {
      int begin = dot;
      while (begin > start && Character.isLetter(text.charAt(begin - 1))) begin--;
      String word = text.subSequence(begin, dot).toString().toLowerCase(java.util.Locale.ROOT);
      if (word.length() == 1) return true;
      switch (word) {
        case "dr": case "mr": case "mrs": case "ms": case "prof": case "sr": case "jr":
        case "st": case "mt": case "rev": case "hon": case "gen": case "sen": case "rep":
        case "gov": case "sgt": case "capt": case "lt": case "col":
          return true;
        default:
          return false;
      }
    }

    /** Whatever is left when generation ends. */
    public String flush() {
      String rest = buffer.toString().trim();
      buffer.setLength(0);
      return rest;
    }
  }

  // ---- Private-speech voice rule --------------------------------------

  /** Android Voice feature flag: voice data is not installed on device. */
  public static final String VOICE_NOT_INSTALLED = "notInstalled";

  /**
   * A voice may speak private generated text only when it is verified
   * installed and non-network. A network voice would send the text to a
   * speech service, and a not-installed voice may download data (or fall
   * back to a network voice) before speaking, so both fail closed, as
   * does unknown feature data (null). Empty features on a non-network
   * voice is the normal installed-local shape.
   */
  public static boolean isLocalInstalledVoice(boolean networkRequired,
      java.util.Set<String> features) {
    if (networkRequired || features == null) return false;
    return !features.contains(VOICE_NOT_INSTALLED);
  }

  static byte[] utf8(String text) {
    return text.getBytes(StandardCharsets.UTF_8);
  }
}
