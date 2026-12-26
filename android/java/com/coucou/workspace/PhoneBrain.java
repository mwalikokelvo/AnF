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
  private LlamaModel model;
  private String loadedModelId;
  private long lastLoadMs = -1;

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
        int read = in.read(raw);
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
      root.put("threads", PhoneBrainRules.THREADS);
      JSONArray models = new JSONArray();
      String ready = null;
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
        item.put("downloaded", downloaded);
        item.put("damaged", damaged);
        item.put("verified", downloaded && stampMatches(entry));
        item.put("partialBytes", partial.isFile() ? partial.length() : 0);
        models.put(item);
        if (downloaded && ready == null) ready = entry.id;
      }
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
    if (!arbiter.tryAcquire(PhoneBrainRules.Arbiter.Holder.DOWNLOAD)) {
      events.result(id, "", busyMessage());
      return;
    }
    cancelRequested.set(false);
    worker.execute(() -> {
      try {
        downloadModel(id, entry);
        events.result(id, statusJson(), "");
      } catch (CancelledException e) {
        events.result(id, statusJson(),
            "Download paused. The partial file is kept — download again to resume where it stopped.");
      } catch (Exception e) {
        events.result(id, statusJson(), honest(e, "Download failed. Check the connection and try again; it will resume."));
      } finally {
        arbiter.release(PhoneBrainRules.Arbiter.Holder.DOWNLOAD);
      }
    });
  }

  private void downloadModel(String id, PhoneBrainRules.Model entry) throws Exception {
    if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Could not create model storage.");
    File target = modelFile(entry);
    if (target.isFile() && target.length() == entry.sizeBytes && verifyFile(entry)) {
      writeStamp(entry);
      return; // already downloaded and verified — nothing to do
    }
    if (target.isFile()) {
      // Repair: a wrong-size or wrong-checksum file is never loaded.
      unloadIf(entry.id);
      if (!target.delete()) throw new IOException("Could not remove the damaged model file.");
      stampFile(entry).delete();
    }
    File partial = partialFile(entry);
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
      HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
      activeConnection = conn;
      conn.setInstanceFollowRedirects(false);
      conn.setConnectTimeout(30_000);
      conn.setReadTimeout(60_000);
      conn.setRequestProperty("User-Agent", "AnF-Android");
      String range = PhoneBrainRules.rangeHeader(offset);
      if (range != null) conn.setRequestProperty("Range", range);
      int code = conn.getResponseCode();
      if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
        String location = conn.getHeaderField("Location");
        conn.disconnect();
        if (location == null || !location.startsWith("https://")) {
          throw new IOException("The model server sent an unsafe redirect.");
        }
        url = location;
        continue;
      }
      if (code == 416 && offset > 0) { // partial no longer resumable
        conn.disconnect();
        partial.delete();
        offset = 0;
        continue;
      }
      if (code != 200 && code != 206) {
        conn.disconnect();
        throw new IOException("Model server answered " + code + ". Try again later.");
      }
      boolean append = code == 206 && offset > 0;
      if (!append) offset = 0;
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
            JSONObject progress = new JSONObject();
            progress.put("modelId", entry.id);
            progress.put("doneBytes", done);
            progress.put("totalBytes", entry.sizeBytes);
            progress.put("percent", PhoneBrainRules.percent(done, entry.sizeBytes));
            events.progress(id, progress.toString());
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
      // Verify before the file earns its final name.
      if (!verifyFile(partial, entry)) {
        partial.delete();
        throw new IOException("The downloaded file failed its SHA-256 checksum and was discarded. Download it again.");
      }
      if (!partial.renameTo(target)) throw new IOException("Could not finish saving the model.");
      writeStamp(entry);
      return;
    }
    throw new IOException("Too many redirects from the model server.");
  }

  private boolean verifyFile(PhoneBrainRules.Model entry) throws IOException {
    return verifyFile(modelFile(entry), entry);
  }

  private boolean verifyFile(File file, PhoneBrainRules.Model entry) throws IOException {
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
      while ((read = in.read(buffer)) >= 0) digest.update(buffer, 0, read);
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
    worker.execute(() -> {
      try {
        unloadIf(entry.id);
        boolean ok = true;
        for (File file : new File[] {modelFile(entry), partialFile(entry), stampFile(entry)}) {
          if (file.exists() && !file.delete()) ok = false;
        }
        events.result(id, statusJson(), ok ? "" : "Some model files could not be deleted.");
      } finally {
        arbiter.release(PhoneBrainRules.Arbiter.Holder.DELETE);
      }
    });
  }

  // ---- Ask -------------------------------------------------------------------

  public void ask(String id, String prompt) {
    if (!PhoneBrainRules.promptWithinLimit(prompt)) {
      events.result(id, "", "Ask a question of up to " + PhoneBrainRules.MAX_PROMPT_CHARS + " characters.");
      return;
    }
    if (!supportedAbi()) {
      events.result(id, "", "The on-phone brain is unavailable on this processor.");
      return;
    }
    PhoneBrainRules.Model entry = readyModel();
    if (entry == null) {
      events.result(id, "", "NO_MODEL: No phone model is downloaded yet.");
      return;
    }
    if (!arbiter.tryAcquire(PhoneBrainRules.Arbiter.Holder.GENERATE)) {
      events.result(id, "", busyMessage());
      return;
    }
    cancelRequested.set(false);
    worker.execute(() -> {
      try {
        JSONObject reply = generate(id, entry, prompt.trim());
        events.result(id, reply.toString(), "");
      } catch (CancelledException e) {
        events.result(id, "", "Stopped. The phone brain was cancelled.");
      } catch (Exception | LinkageError e) {
        events.result(id, "", honest(e, "The phone brain could not answer. The model file is kept; try again, or delete and re-download it if this repeats."));
      } finally {
        arbiter.release(PhoneBrainRules.Arbiter.Holder.GENERATE);
      }
    });
  }

  private PhoneBrainRules.Model readyModel() {
    for (PhoneBrainRules.Model entry : PhoneBrainRules.CATALOG) {
      File file = modelFile(entry);
      if (file.isFile() && file.length() == entry.sizeBytes) return entry;
    }
    return null;
  }

  private JSONObject generate(String id, PhoneBrainRules.Model entry, String prompt) throws Exception {
    // Speech output stops before load/generate; finished sentences are
    // spoken by the caller as they stream, after generation has begun.
    events.stopSpeech();
    ensureLoaded(entry);
    List<Pair<String, String>> messages = new ArrayList<>();
    messages.add(new Pair<>("user", prompt));
    InferenceParameters params = new InferenceParameters("")
        .withMessages(SYSTEM_PROMPT, messages)
        .withNPredict(PhoneBrainRules.MAX_PREDICT_TOKENS)
        .withTemperature(0.7f)
        .withTopP(0.9f);

    StringBuilder answer = new StringBuilder();
    long started = System.nanoTime();
    long firstTokenMs = -1;
    long tokens = 0;
    LlamaIterable stream = model.generateChat(params);
    activeStream = stream;
    try {
      for (LlamaOutput output : stream) {
        if (cancelRequested.get()) throw new CancelledException();
        String text = output == null ? "" : output.text;
        if (text == null || text.isEmpty()) continue;
        if (firstTokenMs < 0) firstTokenMs = (System.nanoTime() - started) / 1_000_000;
        tokens++;
        answer.append(text);
        events.token(id, text);
      }
    } finally {
      activeStream = null;
      try { stream.close(); } catch (Exception ignored) {}
    }
    long elapsedMs = Math.max(1, (System.nanoTime() - started) / 1_000_000);
    String text = answer.toString().trim();
    if (text.isEmpty()) throw new IOException("The phone model produced an empty reply.");

    JSONObject benchmark = new JSONObject();
    benchmark.put("modelId", entry.id);
    benchmark.put("loadMs", lastLoadMs);
    benchmark.put("ttftMs", firstTokenMs);
    benchmark.put("tokens", tokens);
    benchmark.put("elapsedMs", elapsedMs);
    benchmark.put("tokensPerSecond",
        Math.round(PhoneBrainRules.tokensPerSecond(tokens, elapsedMs) * 100) / 100.0);
    benchmark.put("contextTokens", PhoneBrainRules.CONTEXT_TOKENS);
    benchmark.put("threads", PhoneBrainRules.THREADS);
    benchmark.put("at", System.currentTimeMillis());
    prefs().edit().putString("benchmark", benchmark.toString()).apply();

    JSONObject reply = new JSONObject();
    reply.put("text", text);
    reply.put("modelId", entry.id);
    reply.put("benchmark", benchmark);
    return reply;
  }

  private void ensureLoaded(PhoneBrainRules.Model entry) throws Exception {
    if (model != null && entry.id.equals(loadedModelId)) return;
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
    long started = System.nanoTime();
    ModelParameters params = new ModelParameters()
        .setModel(modelFile(entry).getAbsolutePath())
        .setCtxSize(PhoneBrainRules.CONTEXT_TOKENS)
        .setThreads(PhoneBrainRules.THREADS)
        .setThreadsBatch(PhoneBrainRules.THREADS)
        .setGpuLayers(0)
        .setOffline(true);
    model = new LlamaModel(params);
    loadedModelId = entry.id;
    lastLoadMs = (System.nanoTime() - started) / 1_000_000;
  }

  private void unloadIf(String modelId) {
    if (modelId.equals(loadedModelId)) unload();
  }

  private void unload() {
    if (model != null) {
      try { model.close(); } catch (Exception ignored) {}
      model = null;
      loadedModelId = null;
      lastLoadMs = -1;
    }
  }

  // ---- Cancel / close ----------------------------------------------------------

  public void cancel() {
    cancelRequested.set(true);
    HttpURLConnection conn = activeConnection;
    if (conn != null) conn.disconnect();
    LlamaIterable stream = activeStream;
    if (stream != null) {
      try { stream.close(); } catch (Exception ignored) {}
    }
  }

  public void close() {
    cancel();
    worker.execute(this::unload);
    worker.shutdown();
  }

  private String busyMessage() {
    switch (arbiter.current()) {
      case DOWNLOAD: return "A model download is already running. Wait for it, or cancel it first.";
      case GENERATE: return "The phone brain is already answering. Wait for it, or stop it first.";
      case LOAD: return "The phone model is loading. Try again in a moment.";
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
