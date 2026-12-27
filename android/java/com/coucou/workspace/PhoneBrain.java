package com.coucou.workspace;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import net.ladenthin.llama.LlamaIterable;
import net.ladenthin.llama.LlamaModel;
import net.ladenthin.llama.parameters.InferenceParameters;
import net.ladenthin.llama.parameters.ModelParameters;
import net.ladenthin.llama.value.LlamaOutput;
import net.ladenthin.llama.value.Pair;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The on-phone brain: a real GGUF model running fully offline through
 * llama.cpp (net.ladenthin:llama-android, MIT). Nothing here is simulated —
 * when no verified model is on the phone, every entry point says so
 * plainly instead of inventing a reply.
 *
 * Lifecycle: resumable download into filesDir/brain, SHA-256 + size
 * verification before the file is ever loaded, one memory arbiter so
 * download / load / generate / delete never overlap, streaming tokens to
 * the WebView, and a persisted benchmark receipt (load ms, time to first
 * token, tokens/sec, token count) from the last real generation.
 */
public final class PhoneBrain {
  /** Callbacks into MainActivity, which forwards them to the WebView. */
  public interface Events {
    void result(String id, String json, String error);
    void progress(String id, String json);
    void token(String id, String text);
    /** Stop Android read-aloud before the model loads or generates. */
    void stopSpeech();
  }

  private static final String PREFS = "phone_brain";
  private static final String SYSTEM_PROMPT =
      "You are Kevo, a helpful offline assistant running entirely on this phone. "
          + "Answer directly and honestly. If you do not know, say so. "
          + "You have no internet access in this mode.";

  private final Context context;
  private final Events events;
  private final File dir;
  private final ExecutorService worker = Executors.newSingleThreadExecutor();
  private final PhoneBrainRules.Arbiter arbiter = new PhoneBrainRules.Arbiter();
  private final AtomicBoolean cancelRequested = new AtomicBoolean(false);
  private volatile HttpURLConnection activeConnection;
  private volatile LlamaIterable activeStream;
  // Mutated on the worker thread, read by statusJson() on the bridge thread.
  private volatile LlamaModel model;
  private volatile String loadedModelId;

  public PhoneBrain(Context context, Events events) {
    this.context = context.getApplicationContext();
    this.events = events;
    this.dir = new File(context.getFilesDir(), "brain");
  }

  // ---- Status ------------------------------------------------------------

  private File modelFile(PhoneBrainRules.Model entry) {
    return new File(dir, entry.fileName);
  }

  private File partialFile(PhoneBrainRules.Model entry) {
    return new File(dir, entry.fileName + ".part");
  }

  private File stampFile(PhoneBrainRules.Model entry) {
    return new File(dir, entry.fileName + ".verified");
  }

  static boolean supportedAbi() {
    for (String abi : Build.SUPPORTED_ABIS) {
      if ("arm64-v8a".equals(abi) || "x86_64".equals(abi)) return true;
    }
    return false;
  }

  /** A stamp proves this exact file (size + mtime) passed SHA-256 once. */
  private boolean stampMatches(PhoneBrainRules.Model entry) {
    File file = modelFile(entry);
    File stamp = stampFile(entry);
    if (!file.isFile() || file.length() != entry.sizeBytes || !stamp.isFile()) return false;
    try {
      byte[] raw = new byte[(int) Math.min(stamp.length(), 256)];
      try (InputStream in = new FileInputStream(stamp)) {
        int read = 0;
        while (read < raw.length) {
          int n = in.read(raw, read, raw.length - read);
          if (n < 0) break;
          read += n;
        }
        if (read <= 0) return false;
      }
      String text = new String(raw, "UTF-8").trim();
      return text.equals(entry.sha256 + " " + file.length() + " " + file.lastModified());
    } catch (Exception e) {
      return false;
    }
  }

  private void writeStamp(PhoneBrainRules.Model entry) {
    File file = modelFile(entry);
    try (FileOutputStream out = new FileOutputStream(stampFile(entry))) {
      out.write((entry.sha256 + " " + file.length() + " " + file.lastModified()).getBytes("UTF-8"));
      out.getFD().sync();
    } catch (IOException ignored) {
      // Without a stamp the next load simply re-verifies the checksum.
    }
  }

  /** Synchronous, cheap: file sizes only, never a checksum pass. */
  public String statusJson() {
    try {
      JSONObject root = new JSONObject();
      root.put("available", supportedAbi());
      root.put("state", arbiter.current().name().toLowerCase(Locale.ROOT));
      root.put("loadedModel", loadedModelId == null ? JSONObject.NULL : loadedModelId);
      root.put("contextTokens", PhoneBrainRules.CONTEXT_TOKENS);
      root.put("threads", PhoneBrainRules.threadsFor(Runtime.getRuntime().availableProcessors()));
      root.put("totalMemMb", totalMemMb());
      JSONArray models = new JSONArray();
      String ready = null;
      String readyVerified = null;
      for (PhoneBrainRules.Model entry : PhoneBrainRules.CATALOG) {
        File file = modelFile(entry);
        File partial = partialFile(entry);
        boolean downloaded = file.isFile() && file.length() == entry.sizeBytes;
        boolean damaged = file.isFile() && file.length() != entry.sizeBytes;
        JSONObject item = new JSONObject();
        item.put("id", entry.id);
        item.put("label", entry.label);
        item.put("fileName", entry.fileName);
        item.put("sizeBytes", entry.sizeBytes);
        item.put("sizeLabel", entry.sizeLabel());
        item.put("sha256", entry.sha256);
        item.put("licence", entry.licence);
        item.put("downloaded", downloaded);
        item.put("damaged", damaged);
        boolean verified = downloaded && stampMatches(entry);
        item.put("verified", verified);
        item.put("partialBytes", partial.isFile() ? partial.length() : 0);
        models.put(item);
        if (downloaded && ready == null) ready = entry.id;
        if (verified && readyVerified == null) readyVerified = entry.id;
      }
      // A verified model always wins over a merely size-complete one, so a
      // damaged 4B file never shadows a working verified 1B fallback.
      if (readyVerified != null) ready = readyVerified;
      root.put("models", models);
      root.put("readyModel", ready == null ? JSONObject.NULL : ready);
      String benchmark = prefs().getString("benchmark", null);
      root.put("benchmark", benchmark == null ? JSONObject.NULL : new JSONObject(benchmark));
      if (!supportedAbi()) {
        root.put("unavailableReason",
            "This phone's processor (" + Build.SUPPORTED_ABIS[0]
                + ") is not supported by the on-phone brain, which needs arm64-v8a or x86_64.");
      }
      return root.toString();
    } catch (Exception e) {
      return "{\"available\":false,\"state\":\"none\",\"models\":[],\"readyModel\":null,"
          + "\"unavailableReason\":\"Phone brain status could not be read.\"}";
    }
  }

  private long totalMemMb() {
    try {
      android.app.ActivityManager manager = (android.app.ActivityManager)
          context.getSystemService(Context.ACTIVITY_SERVICE);
      android.app.ActivityManager.MemoryInfo info = new android.app.ActivityManager.MemoryInfo();
      manager.getMemoryInfo(info);
      return info.totalMem / (1024 * 1024);
    } catch (Exception e) {
      return 0;
    }
  }

  private SharedPreferences prefs() {
    return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
  }

  // ---- Download / repair ---------------------------------------------------

  public void download(String id, String modelId) {
    PhoneBrainRules.Model entry = PhoneBrainRules.byId(modelId);
    if (entry == null) {
      events.result(id, "", "Unknown model. Choose one from the list.");
      return;
    }
    if (!supportedAbi()) {
      events.result(id, "", "The on-phone brain is unavailable on this processor.");
      return;
    }
    if (!PhoneBrainRules.modelFitsRam(entry.id, totalMemMb())) {
      events.result(id, "", entry.label + " needs more RAM than this phone has (about "
          + Math.round(totalMemMb() / 1024.0) + " GB)."
          + PhoneBrainRules.smallerModelSuggestion(entry.id, totalMemMb()));
      return;
    }
    if (!arbiter.tryAcquire(PhoneBrainRules.Arbiter.Holder.DOWNLOAD)) {
      events.result(id, "", busyMessage());
      return;
    }
    cancelRequested.set(false);
    try {
      worker.execute(() -> {
      try {
        downloadModel(id, entry);
        events.result(id, statusJson(), "");
      } catch (CancelledException e) {
        events.result(id, statusJson(),
            "Download paused. The partial file is kept — download again to resume where it stopped.");
      } catch (Exception e) {
        if (cancelRequested.get()) {
          events.result(id, statusJson(),
              "Download paused. The partial file is kept — download again to resume where it stopped.");
        } else {
          events.result(id, statusJson(), honest(e, "Download failed. Check the connection and try again; it will resume."));
        }
      } finally {
        arbiter.release(PhoneBrainRules.Arbiter.Holder.DOWNLOAD);
      }
      });
    } catch (RuntimeException e) {
      arbiter.release(PhoneBrainRules.Arbiter.Holder.DOWNLOAD);
      events.result(id, "", "The phone brain is closing. Reopen the app and try again.");
    }
  }

  private void downloadModel(String id, PhoneBrainRules.Model entry) throws Exception {
    if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Could not create model storage.");
    File target = modelFile(entry);
    File partial = partialFile(entry);
    if (target.isFile() && target.length() == entry.sizeBytes && verifyFile(entry)) {
      writeStamp(entry);
      partial.delete(); // stale partial beside a verified model only wastes space
      return; // already downloaded and verified — nothing to do
    }
    if (partial.isFile() && partial.length() == entry.sizeBytes) {
      // A finished download whose rename was interrupted: verify it in
      // place instead of throwing away gigabytes and starting over. This
      // holds even beside a damaged target file, which the verified
      // partial then replaces.
      progress(id, entry, entry.sizeBytes, "verifying");
      if (verifyFile(partial, entry)) {
        if (cancelRequested.get()) throw new CancelledException();
        unloadIf(entry.id);
        if (target.isFile() && !target.delete()) {
          throw new IOException("Could not remove the damaged model file.");
        }
        stampFile(entry).delete();
        if (!partial.renameTo(target)) throw new IOException("Could not finish saving the model.");
        writeStamp(entry);
        return;
      }
      partial.delete(); // complete but wrong bytes: never resumed, never loaded
    }
    if (target.isFile()) {
      // Repair: a wrong-size or wrong-checksum file is never loaded.
      unloadIf(entry.id);
      if (!target.delete()) throw new IOException("Could not remove the damaged model file.");
      stampFile(entry).delete();
    }
    long offset = PhoneBrainRules.resumeOffset(partial.isFile() ? partial.length() : 0, entry.sizeBytes);
    if (partial.isFile() && offset == 0 && partial.length() > 0) partial.delete();
    long free = dir.getUsableSpace();
    long needed = entry.sizeBytes - offset;
    if (free > 0 && free < needed + 64L * 1024 * 1024) {
      throw new IOException("Not enough free space: this model needs " + entry.sizeLabel()
          + " and the phone has about " + (free / 1_000_000) + " MB free.");
    }

    String url = entry.downloadUrl();
    for (int redirect = 0; redirect < 8; redirect++) {
      if (cancelRequested.get()) throw new CancelledException();
      HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
      activeConnection = conn;
      conn.setInstanceFollowRedirects(false);
      conn.setConnectTimeout(30_000);
      conn.setReadTimeout(60_000);
      conn.setRequestProperty("User-Agent", "AnF-Android");
      conn.setRequestProperty("Accept-Encoding", "identity"); // byte ranges + declared lengths must be exact
      String range = PhoneBrainRules.rangeHeader(offset);
      if (range != null) conn.setRequestProperty("Range", range);
      int code = conn.getResponseCode();
      if (cancelRequested.get()) {
        conn.disconnect();
        throw new CancelledException();
      }
      if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
        String location = conn.getHeaderField("Location");
        conn.disconnect();
        URL next = location == null ? null : new URL(new URL(url), location);
        if (next == null || !"https".equals(next.getProtocol())
            || !PhoneBrainRules.allowedDownloadHost(next.getHost())) {
          throw new IOException("The model server sent an unsafe redirect.");
        }
        url = next.toString();
        continue;
      }
      if (code == 416 && offset > 0) { // partial no longer resumable
        conn.disconnect();
        partial.delete();
        offset = 0;
        url = entry.downloadUrl(); // restart from Hugging Face, not a stale CDN link
        continue;
      }
      if (code != 200 && code != 206) {
        conn.disconnect();
        throw new IOException("Model server answered " + code + ". Try again later.");
      }
      boolean append = code == 206 && offset > 0;
      if (code == 206 && !PhoneBrainRules.validContentRange(
          conn.getHeaderField("Content-Range"), offset, entry.sizeBytes)) {
        conn.disconnect();
        throw new IOException("The model server resumed from the wrong place; "
            + "the partial file is kept. Download again to retry the resume.");
      }
      if (!append) offset = 0;
      long declared = conn.getContentLengthLong();
      if (declared >= 0 && declared != entry.sizeBytes - offset) {
        conn.disconnect();
        throw new IOException("The model server sent an unexpected size; nothing was appended. "
            + "Download again to resume.");
      }
      long done = offset;
      long lastReport = 0;
      try (InputStream in = conn.getInputStream();
           FileOutputStream out = new FileOutputStream(partial, append)) {
        byte[] buffer = new byte[128 * 1024];
        int read;
        while ((read = in.read(buffer)) >= 0) {
          if (cancelRequested.get()) throw new CancelledException();
          out.write(buffer, 0, read);
          done += read;
          if (done > entry.sizeBytes) {
            out.close();
            partial.delete();
            throw new IOException("Downloaded more than the expected model size; discarded.");
          }
          long now = System.currentTimeMillis();
          if (now - lastReport >= 500 || done == entry.sizeBytes) {
            lastReport = now;
            progress(id, entry, done, "downloading");
          }
        }
      } finally {
        conn.disconnect();
        activeConnection = null;
      }
      if (done != entry.sizeBytes) {
        throw new IOException("Download stopped at " + PhoneBrainRules.percent(done, entry.sizeBytes)
            + "%. Download again to resume.");
      }
      // Verify before the file earns its final name; sync first so a
      // power cut cannot leave a renamed-but-truncated model behind.
      try (FileOutputStream sync = new FileOutputStream(partial, true)) {
        sync.getFD().sync();
      }
      progress(id, entry, entry.sizeBytes, "verifying");
      if (!verifyFile(partial, entry)) {
        partial.delete();
        throw new IOException("The downloaded file failed its SHA-256 checksum and was discarded. Download it again.");
      }
      if (cancelRequested.get()) throw new CancelledException();
      if (!partial.renameTo(target)) throw new IOException("Could not finish saving the model.");
      writeStamp(entry);
      return;
    }
    throw new IOException("Too many redirects from the model server.");
  }

  private void progress(String id, PhoneBrainRules.Model entry, long done, String phase) {
    try {
      JSONObject progress = new JSONObject();
      progress.put("modelId", entry.id);
      progress.put("doneBytes", done);
      progress.put("totalBytes", entry.sizeBytes);
      progress.put("percent", PhoneBrainRules.percent(done, entry.sizeBytes));
      progress.put("phase", phase);
      events.progress(id, progress.toString());
    } catch (Exception ignored) {
      // Progress is advisory; losing one update must not fail a download.
    }
  }

  private boolean verifyFile(PhoneBrainRules.Model entry) throws Exception {
    return verifyFile(modelFile(entry), entry);
  }

  private boolean verifyFile(File file, PhoneBrainRules.Model entry) throws Exception {
    if (!file.isFile() || file.length() != entry.sizeBytes) return false;
    MessageDigest digest;
    try {
      digest = MessageDigest.getInstance("SHA-256");
    } catch (Exception e) {
      throw new IOException("SHA-256 unavailable on this device.");
    }
    try (InputStream in = new FileInputStream(file)) {
      byte[] buffer = new byte[256 * 1024];
      int read;
      while ((read = in.read(buffer)) >= 0) {
        if (cancelRequested.get()) throw new CancelledException();
        digest.update(buffer, 0, read);
      }
    }
    StringBuilder hex = new StringBuilder(64);
    for (byte b : digest.digest()) hex.append(String.format(Locale.ROOT, "%02x", b & 0xff));
    return hex.toString().equalsIgnoreCase(entry.sha256);
  }

  // ---- Delete ----------------------------------------------------------------

  public void delete(String id, String modelId) {
    PhoneBrainRules.Model entry = PhoneBrainRules.byId(modelId);
    if (entry == null) {
      events.result(id, "", "Unknown model.");
      return;
    }
    if (!arbiter.tryAcquire(PhoneBrainRules.Arbiter.Holder.DELETE)) {
      events.result(id, "", busyMessage());
      return;
    }
    try {
      worker.execute(() -> {
      try {
        unloadIf(entry.id);
        boolean ok = true;
        for (File file : new File[] {modelFile(entry), partialFile(entry), stampFile(entry)}) {
          if (file.exists() && !file.delete()) ok = false;
        }
        try {
          String benchmark = prefs().getString("benchmark", null);
          if (benchmark != null && entry.id.equals(new JSONObject(benchmark).optString("modelId"))) {
            prefs().edit().remove("benchmark").apply();
          }
        } catch (Exception ignored) {}
        events.result(id, statusJson(), ok ? "" : "Some model files could not be deleted.");
      } finally {
        arbiter.release(PhoneBrainRules.Arbiter.Holder.DELETE);
      }
      });
    } catch (RuntimeException e) {
      arbiter.release(PhoneBrainRules.Arbiter.Holder.DELETE);
      events.result(id, "", "The phone brain is closing. Reopen the app and try again.");
    }
  }

  // ---- Ask -------------------------------------------------------------------

  /**
   * Ask one question. {@code modelId} empty means "the ready model"
   * (verified first); a named model must itself be downloaded, so a
   * selection is never silently swapped for a different model.
   * {@code historyJson} is a bounded recent-chat array
   * ([{"role":"user"|"assistant","text":...}]) or empty.
   */
  public void ask(String id, String modelId, String prompt, String historyJson) {
    List<Pair<String, String>> history;
    try {
      history = parseHistory(historyJson);
    } catch (Exception e) {
      events.result(id, "", "Recent chat could not be read for the phone brain. Ask again.");
      return;
    }
    int historyChars = 0;
    for (Pair<String, String> turn : history) historyChars += turn.getValue().length();
    if (!PhoneBrainRules.promptWithinLimit(prompt, historyChars)) {
      events.result(id, "", "Ask a question of up to " + PhoneBrainRules.MAX_PROMPT_CHARS
          + " characters (recent chat counts toward the phone model's "
          + PhoneBrainRules.CONTEXT_TOKENS + "-token context).");
      return;
    }
    if (!supportedAbi()) {
      events.result(id, "", "The on-phone brain is unavailable on this processor.");
      return;
    }
    PhoneBrainRules.Model entry;
    if (modelId == null || modelId.isEmpty()) {
      entry = readyModel();
      if (entry == null) {
        events.result(id, "", "NO_MODEL: No phone model is downloaded yet.");
        return;
      }
    } else {
      entry = PhoneBrainRules.byId(modelId);
      if (entry == null) {
        events.result(id, "", "Unknown model. Choose one from the list.");
        return;
      }
      File file = modelFile(entry);
      if (!file.isFile() || file.length() != entry.sizeBytes) {
        events.result(id, "", "NO_MODEL: " + entry.label
            + " is not downloaded yet. Download it above, or choose a downloaded model.");
        return;
      }
    }
    if (!PhoneBrainRules.modelFitsRam(entry.id, totalMemMb())) {
      events.result(id, "", entry.label + " needs more RAM than this phone has (about "
          + Math.round(totalMemMb() / 1024.0) + " GB), so it was not loaded."
          + PhoneBrainRules.smallerModelSuggestion(entry.id, totalMemMb()));
      return;
    }
    if (!arbiter.tryAcquire(PhoneBrainRules.Arbiter.Holder.GENERATE)) {
      events.result(id, "", busyMessage());
      return;
    }
    cancelRequested.set(false);
    try {
      worker.execute(() -> {
      try {
        JSONObject reply = generate(id, entry, prompt.trim(), history);
        events.result(id, reply.toString(), "");
      } catch (CancelledException e) {
        events.result(id, "", "Stopped. The phone brain was cancelled.");
      } catch (Exception | LinkageError e) {
        if (cancelRequested.get()) {
          events.result(id, "", "Stopped. The phone brain was cancelled.");
        } else {
          events.result(id, "", honest(e, "The phone brain could not answer. The model file is kept; try again, or delete and re-download it if this repeats."));
        }
      } finally {
        arbiter.release(PhoneBrainRules.Arbiter.Holder.GENERATE);
      }
      });
    } catch (RuntimeException e) {
      arbiter.release(PhoneBrainRules.Arbiter.Holder.GENERATE);
      events.result(id, "", "The phone brain is closing. Reopen the app and try again.");
    }
  }

  private PhoneBrainRules.Model readyModel() {
    PhoneBrainRules.Model downloaded = null;
    for (PhoneBrainRules.Model entry : PhoneBrainRules.CATALOG) {
      File file = modelFile(entry);
      if (!file.isFile() || file.length() != entry.sizeBytes) continue;
      if (stampMatches(entry)) return entry; // verified wins, catalogue order
      if (downloaded == null) downloaded = entry;
    }
    return downloaded;
  }

  private List<Pair<String, String>> parseHistory(String historyJson) throws Exception {
    List<Pair<String, String>> history = new ArrayList<>();
    if (historyJson == null || historyJson.trim().isEmpty()) return history;
    JSONArray array = new JSONArray(historyJson);
    if (array.length() > PhoneBrainRules.MAX_HISTORY_MESSAGES) throw new IOException("history too long");
    int total = 0;
    for (int i = 0; i < array.length(); i++) {
      JSONObject turn = array.getJSONObject(i);
      String role = turn.getString("role");
      String text = turn.getString("text").trim();
      if (!"user".equals(role) && !"assistant".equals(role)) throw new IOException("history role");
      if (text.isEmpty() || text.length() > 800) throw new IOException("history text");
      total += text.length();
      if (total > PhoneBrainRules.MAX_HISTORY_CHARS) throw new IOException("history chars");
      history.add(new Pair<>(role, text));
    }
    return history;
  }

  private JSONObject generate(String id, PhoneBrainRules.Model entry, String prompt,
      List<Pair<String, String>> history) throws Exception {
    // Speech output stops before load/generate; finished sentences are
    // spoken by the caller as they stream, after generation has begun.
    events.stopSpeech();
    long loadMs = ensureLoaded(entry);
    if (cancelRequested.get()) throw new CancelledException();
    List<String[]> turns = new ArrayList<>();
    for (Pair<String, String> turn : history) turns.add(new String[] {turn.getKey(), turn.getValue()});
    turns.add(new String[] {"user", prompt});
    turns = PhoneBrainRules.normalizeTurns(turns);
    // Real token guard: character caps are only a proxy, and dense text
    // (code, CJK, emoji) can overflow the 2048-token context. Count with
    // the model's own tokenizer, drop the oldest history until the
    // prompt plus a full answer fits, and refuse a prompt that alone
    // cannot fit instead of letting the native side truncate silently.
    while (turns.size() > 1 && promptTokens(turns) > PhoneBrainRules.CONTEXT_TOKENS
        - PhoneBrainRules.MAX_PREDICT_TOKENS) {
      turns.remove(0);
      if (!turns.isEmpty() && "assistant".equals(turns.get(0)[0])) turns.remove(0);
    }
    if (promptTokens(turns) > PhoneBrainRules.CONTEXT_TOKENS - PhoneBrainRules.MAX_PREDICT_TOKENS) {
      throw new IOException("That question is too long for the phone model's "
          + PhoneBrainRules.CONTEXT_TOKENS + "-token context. Shorten it and ask again.");
    }
    if (cancelRequested.get()) throw new CancelledException();
    List<Pair<String, String>> messages = new ArrayList<>();
    for (String[] turn : turns) messages.add(new Pair<>(turn[0], turn[1]));
    // Qwen3 hybrid thinking: ask for a direct answer (soft switch on
    // the final user turn, generation copy only — history is untouched).
    // The ThinkStripper below still removes any think block emitted.
    String suffix = PhoneBrainRules.promptSuffixFor(entry.id);
    if (!suffix.isEmpty() && !messages.isEmpty()) {
      Pair<String, String> last = messages.get(messages.size() - 1);
      messages.set(messages.size() - 1, new Pair<>(last.getKey(), last.getValue() + suffix));
    }
    InferenceParameters params = new InferenceParameters("")
        .withMessages(SYSTEM_PROMPT, messages)
        .withNPredict(PhoneBrainRules.MAX_PREDICT_TOKENS)
        .withTemperature(0.7f)
        .withTopP(0.9f);

    StringBuilder answer = new StringBuilder();
    PhoneBrainRules.ThinkStripper thinkStripper = new PhoneBrainRules.ThinkStripper();
    long started = System.nanoTime();
    long firstTokenMs = -1;
    long tokens = 0;
    LlamaIterable stream = model.generateChat(params);
    activeStream = stream;
    // A cancel that landed while the stream was being created found no
    // active stream to close; honour it now instead of generating on.
    if (cancelRequested.get()) {
      try { stream.close(); } catch (Exception ignored) {}
      activeStream = null;
      throw new CancelledException();
    }
    try {
      for (LlamaOutput output : stream) {
        if (cancelRequested.get()) throw new CancelledException();
        // One output is one generated token, even when its text is
        // empty (partial UTF-8, the stop token): the benchmark must
        // count tokens, not only visible fragments.
        tokens++;
        if (firstTokenMs < 0) firstTokenMs = (System.nanoTime() - started) / 1_000_000;
        String text = output == null ? "" : output.text;
        if (text == null || text.isEmpty()) continue;
        // Raw think blocks never reach the reply, the stream, or TTS.
        String visible = thinkStripper.feed(text);
        if (visible.isEmpty()) continue;
        answer.append(visible);
        events.token(id, visible);
      }
    } finally {
      activeStream = null;
      try { stream.close(); } catch (Exception ignored) {}
    }
    String tail = thinkStripper.flush();
    if (!tail.isEmpty()) {
      answer.append(tail);
      events.token(id, tail);
    }
    long elapsedMs = Math.max(1, (System.nanoTime() - started) / 1_000_000);
    String text = answer.toString().trim();
    if (text.isEmpty()) throw new IOException("The phone model produced an empty reply.");

    JSONObject benchmark = new JSONObject();
    benchmark.put("modelId", entry.id);
    benchmark.put("loadMs", loadMs);
    benchmark.put("ttftMs", firstTokenMs);
    benchmark.put("tokens", tokens);
    benchmark.put("elapsedMs", elapsedMs);
    benchmark.put("tokensPerSecond",
        Math.round(PhoneBrainRules.tokensPerSecond(tokens, elapsedMs) * 100) / 100.0);
    benchmark.put("contextTokens", PhoneBrainRules.CONTEXT_TOKENS);
    benchmark.put("threads", PhoneBrainRules.threadsFor(Runtime.getRuntime().availableProcessors()));
    benchmark.put("at", System.currentTimeMillis());
    prefs().edit().putString("benchmark", benchmark.toString()).apply();

    JSONObject reply = new JSONObject();
    reply.put("text", text);
    reply.put("modelId", entry.id);
    reply.put("benchmark", benchmark);
    return reply;
  }

  /** Token count of system + turns by the loaded model's tokenizer,
   *  plus template overhead margin. */
  private int promptTokens(List<String[]> turns) {
    StringBuilder text = new StringBuilder(SYSTEM_PROMPT);
    for (String[] turn : turns) text.append('\n').append(turn[0]).append(": ").append(turn[1]);
    int[] encoded = model.encode(text.toString());
    return (encoded == null ? 0 : encoded.length) + 32;
  }

  /** Loads the model if needed; returns this ask's load time, or -1 when
   *  the model was already resident (the benchmark must not claim a load
   *  that did not happen for this answer). */
  private long ensureLoaded(PhoneBrainRules.Model entry) throws Exception {
    if (model != null && entry.id.equals(loadedModelId)) return -1;
    long started = System.nanoTime();
    unload();
    // SHA-256 before load: full check unless this exact file already passed.
    if (!stampMatches(entry)) {
      if (!verifyFile(entry)) {
        throw new IOException("The model file failed its SHA-256 checksum, so it was not loaded. "
            + "Delete it and download again to repair.");
      }
      writeStamp(entry);
    }
    events.stopSpeech();
    ModelParameters params = new ModelParameters()
        .setModel(modelFile(entry).getAbsolutePath())
        .setCtxSize(PhoneBrainRules.CONTEXT_TOKENS)
        .setThreads(PhoneBrainRules.threadsFor(Runtime.getRuntime().availableProcessors()))
        .setThreadsBatch(PhoneBrainRules.threadsFor(Runtime.getRuntime().availableProcessors()))
        .setGpuLayers(0)
        .setOffline(true);
    if (cancelRequested.get()) throw new CancelledException();
    model = new LlamaModel(params);
    loadedModelId = entry.id;
    return (System.nanoTime() - started) / 1_000_000;
  }

  private void unloadIf(String modelId) {
    if (modelId.equals(loadedModelId)) unload();
  }

  private void unload() {
    if (model != null) {
      try { model.close(); } catch (Exception ignored) {}
      model = null;
      loadedModelId = null;
    }
  }

  // ---- Cancel / close ----------------------------------------------------------

  public void cancel() {
    cancel(null);
  }

  /**
   * Cancel only the named holder's work (null = whatever is running).
   * A Desk stop or an ask timeout must never kill a background model
   * download, and a download timeout must never kill an answer.
   */
  public void cancel(PhoneBrainRules.Arbiter.Holder expected) {
    if (expected != null && arbiter.current() != expected) return;
    cancelRequested.set(true);
    HttpURLConnection conn = activeConnection;
    if (conn != null) conn.disconnect();
    LlamaIterable stream = activeStream;
    if (stream != null) {
      try { stream.close(); } catch (Exception ignored) {}
    }
  }

  /**
   * Android memory pressure: drop the resident model when idle so the
   * system recogniser, read-aloud and other apps are not competing with
   * gigabytes of weights. The next ask reloads (and re-verifies only if
   * the stamp no longer matches). Never interrupts running work: the
   * unload queues on the same single worker, so a later ask simply
   * reloads after it.
   */
  public void trimMemory() {
    if (arbiter.busy() || model == null) return;
    try {
      worker.execute(this::unload);
    } catch (RuntimeException ignored) {}
  }

  public void close() {
    cancel();
    try {
      worker.execute(this::unload);
    } catch (RuntimeException ignored) {}
    worker.shutdown();
  }

  private String busyMessage() {
    switch (arbiter.current()) {
      case DOWNLOAD: return "A model download is already running. Wait for it, or cancel it first.";
      case GENERATE: return "The phone brain is already answering. Wait for it, or stop it first.";
      case DELETE: return "A model is being deleted. Try again in a moment.";
      default: return "The phone brain is busy. Try again in a moment.";
    }
  }

  private static String honest(Throwable e, String fallback) {
    String message = e.getMessage();
    if (message != null && message.length() >= 12 && message.length() <= 300
        && message.indexOf('/') < 0 && message.indexOf('\\') < 0) {
      return message;
    }
    return fallback;
  }

  private static final class CancelledException extends Exception {}
}
