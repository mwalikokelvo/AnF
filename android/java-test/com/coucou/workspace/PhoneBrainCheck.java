package com.coucou.workspace;

import java.util.List;

/** Plain-JVM check of the phone-brain rules. Run: javac PhoneBrainRules.java PhoneBrainCheck.java, then java com.coucou.workspace.PhoneBrainCheck */
public class PhoneBrainCheck {
  static void ok(boolean value, String what) { if (!value) throw new AssertionError(what); }

  public static void main(String[] args) {
    // Catalogue: pinned, verified entries only.
    ok(PhoneBrainRules.CATALOG.size() == 3, "catalogue size");
    PhoneBrainRules.Model main = PhoneBrainRules.byId(PhoneBrainRules.DEFAULT_MODEL_ID);
    PhoneBrainRules.Model small = PhoneBrainRules.byId(PhoneBrainRules.FALLBACK_MODEL_ID);
    ok(main != null && small != null, "catalogue ids");
    ok(main.sizeBytes == 2489758112L, "4B size pinned");
    ok("4996030242583a40aa151ff93f49ed787ac8c25e4120c3ae4588b2e2a7d1ae94".equals(main.sha256), "4B sha pinned");
    ok(small.sizeBytes == 806058496L, "1B size pinned");
    ok("12bf0fff8815d5f73a3c9b586bd8fee8e7b248c935de70dec367679873d0f29d".equals(small.sha256), "1B sha pinned");
    ok(small.sizeBytes < main.sizeBytes, "fallback is smaller");
    // Qwen3 option: half-size, pinned like the rest, default unchanged.
    PhoneBrainRules.Model qwen = PhoneBrainRules.byId(PhoneBrainRules.QWEN_MODEL_ID);
    ok(qwen != null, "qwen catalogue id");
    ok(PhoneBrainRules.CATALOG.get(0) == main, "gemma 4B stays catalogue first/default");
    ok(qwen.sizeBytes == 1282439584L, "qwen size pinned");
    ok("72c5c3cb38fa32d5256e2fe30d03e7a64c6c79e668ad84057e3bd66e250b24fb".equals(qwen.sha256), "qwen sha pinned");
    ok("dcb19155b962dbb6389f4691a982043a8e651022".equals(qwen.revision), "qwen revision pinned");
    ok(qwen.downloadUrl().equals("https://huggingface.co/bartowski/Qwen_Qwen3-1.7B-GGUF/resolve/"
        + qwen.revision + "/Qwen_Qwen3-1.7B-Q4_K_M.gguf?download=true"), "qwen url pinned revision");
    ok("Apache-2.0".equals(qwen.licence), "qwen licence disclosed");
    ok("Gemma Terms of Use".equals(main.licence), "gemma licence disclosed");
    ok(qwen.sizeBytes * 2 < main.sizeBytes + 100_000_000L, "qwen about half the 4B size");
    ok("1.28 GB".equals(qwen.sizeLabel()), "qwen size label: " + qwen.sizeLabel());
    ok(main.downloadUrl().startsWith("https://huggingface.co/bartowski/"), "download url");
    ok(main.downloadUrl().contains(main.fileName), "download url file");
    ok("71506238f970075ca85125cd749c28b1b0eee84e".equals(main.revision), "4B revision pinned");
    ok("116f76234503685a98f572982177b11d44ec8ff1".equals(small.revision), "1B revision pinned");
    ok(main.downloadUrl().contains("/resolve/" + main.revision + "/"), "url uses pinned revision");
    ok(!main.downloadUrl().contains("/resolve/main/"), "url never uses moving main");
    ok(PhoneBrainRules.byId("nope") == null && PhoneBrainRules.byId(null) == null, "unknown model");
    ok(PhoneBrainRules.CONTEXT_TOKENS == 2048 && PhoneBrainRules.THREADS == 4, "proven ctx/threads");

    // Checksums.
    ok(PhoneBrainRules.validSha256(main.sha256), "valid sha");
    ok(!PhoneBrainRules.validSha256(main.sha256.substring(1)), "short sha");
    ok(!PhoneBrainRules.validSha256("g".repeat(64)), "non-hex sha");
    ok(!PhoneBrainRules.validSha256(null), "null sha");
    byte[] abc = PhoneBrainRules.utf8("abc");
    ok(PhoneBrainRules.matchesSha256(abc,
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"), "sha256(abc)");
    ok(!PhoneBrainRules.matchesSha256(abc, main.sha256), "wrong sha rejected");

    // Resume arithmetic.
    ok(PhoneBrainRules.resumeOffset(0, 100) == 0, "resume fresh");
    ok(PhoneBrainRules.resumeOffset(40, 100) == 40, "resume partial");
    ok(PhoneBrainRules.resumeOffset(100, 100) == 0, "resume complete restarts");
    ok(PhoneBrainRules.resumeOffset(140, 100) == 0, "resume oversized restarts");
    ok("bytes=40-".equals(PhoneBrainRules.rangeHeader(40)), "range header");
    ok(PhoneBrainRules.rangeHeader(0) == null, "no range header fresh");
    ok(PhoneBrainRules.percent(50, 200) == 25, "percent");
    ok(PhoneBrainRules.percent(300, 200) == 100, "percent clamped");
    ok(PhoneBrainRules.percent(1, 0) == 0, "percent unknown total");

    // Download redirect hosts and resume range validation.
    ok(PhoneBrainRules.allowedDownloadHost("huggingface.co"), "hf host");
    ok(PhoneBrainRules.allowedDownloadHost("cdn-lfs.huggingface.co"), "hf cdn host");
    ok(PhoneBrainRules.allowedDownloadHost("cas-bridge.xethub.hf.co"), "hf xet host");
    ok(!PhoneBrainRules.allowedDownloadHost("evil.example"), "foreign host refused");
    ok(!PhoneBrainRules.allowedDownloadHost("huggingface.co.evil.example"), "lookalike host refused");
    ok(!PhoneBrainRules.allowedDownloadHost(null), "null host refused");
    ok(PhoneBrainRules.validContentRange("bytes 40-99/100", 40, 100), "content range ok");
    ok(!PhoneBrainRules.validContentRange("bytes 0-99/100", 40, 100), "content range wrong start");
    ok(!PhoneBrainRules.validContentRange("bytes 40-99/200", 40, 100), "content range wrong total");
    ok(!PhoneBrainRules.validContentRange("bytes 40-100/100", 40, 100), "content range end past total");
    ok(!PhoneBrainRules.validContentRange(null, 40, 100), "content range missing");
    ok(!PhoneBrainRules.validContentRange("bytes */100", 40, 100), "content range star refused");

    // Benchmark arithmetic.
    ok(Math.abs(PhoneBrainRules.tokensPerSecond(626, 100_000) - 6.26) < 0.001, "tok/s");
    ok(PhoneBrainRules.tokensPerSecond(0, 100) == 0, "tok/s zero tokens");
    ok(PhoneBrainRules.tokensPerSecond(10, 0) == 0, "tok/s zero time");

    // Arbiter: one heavy holder at a time.
    PhoneBrainRules.Arbiter arbiter = new PhoneBrainRules.Arbiter();
    ok(!arbiter.busy(), "arbiter starts free");
    ok(arbiter.tryAcquire(PhoneBrainRules.Arbiter.Holder.GENERATE), "acquire generate");
    ok(!arbiter.tryAcquire(PhoneBrainRules.Arbiter.Holder.DOWNLOAD), "download blocked while generating");
    ok(!arbiter.tryAcquire(PhoneBrainRules.Arbiter.Holder.GENERATE), "second generate blocked");
    arbiter.release(PhoneBrainRules.Arbiter.Holder.DOWNLOAD);
    ok(arbiter.busy(), "wrong release keeps holder");
    arbiter.release(PhoneBrainRules.Arbiter.Holder.GENERATE);
    ok(!arbiter.busy(), "arbiter free after release");
    ok(arbiter.tryAcquire(PhoneBrainRules.Arbiter.Holder.DOWNLOAD), "acquire download");
    ok(!arbiter.tryAcquire(PhoneBrainRules.Arbiter.Holder.DELETE), "delete blocked while downloading");
    arbiter.release(PhoneBrainRules.Arbiter.Holder.DOWNLOAD);

    // Sentence splitter over a token stream.
    PhoneBrainRules.SentenceSplitter splitter = new PhoneBrainRules.SentenceSplitter();
    ok(splitter.feed("Hello").isEmpty(), "no sentence yet");
    List<String> first = splitter.feed(" world. How are");
    ok(first.size() == 1 && "Hello world.".equals(first.get(0)), "first sentence: " + first);
    List<String> second = splitter.feed(" you? Pi is 3.14 roughly! Wait...");
    ok(second.size() == 2 && "How are you?".equals(second.get(0)), "question sentence: " + second);
    ok("Pi is 3.14 roughly!".equals(second.get(1)), "decimal kept together: " + second);
    ok("Wait...".equals(splitter.flush()), "flush remainder");
    ok(splitter.flush().isEmpty(), "flush empty");
    PhoneBrainRules.SentenceSplitter lines = new PhoneBrainRules.SentenceSplitter();
    List<String> line = lines.feed("First line\nSecond");
    ok(line.size() == 1 && "First line".equals(line.get(0)), "newline sentence: " + line);
    PhoneBrainRules.SentenceSplitter quoted = new PhoneBrainRules.SentenceSplitter();
    List<String> quote = quoted.feed("Dr. Smith said \"go now.\" Then J. R. left. Done");
    ok(quote.size() == 2 && "Dr. Smith said \"go now.\"".equals(quote.get(0)), "title+quote sentence: " + quote);
    ok("Then J. R. left.".equals(quote.get(1)), "initials kept together: " + quote);

    // Prompt limits.
    ok(PhoneBrainRules.promptWithinLimit("hello"), "prompt ok");
    ok(!PhoneBrainRules.promptWithinLimit("  "), "blank prompt");
    ok(!PhoneBrainRules.promptWithinLimit(null), "null prompt");
    ok(!PhoneBrainRules.promptWithinLimit("x".repeat(PhoneBrainRules.MAX_PROMPT_CHARS + 1)), "long prompt");
    ok(PhoneBrainRules.promptWithinLimit("hello", PhoneBrainRules.MAX_HISTORY_CHARS), "history at limit");
    ok(!PhoneBrainRules.promptWithinLimit("hello", PhoneBrainRules.MAX_HISTORY_CHARS + 1), "history over limit");
    ok(PhoneBrainRules.MAX_PROMPT_CHARS + PhoneBrainRules.MAX_HISTORY_CHARS <= 5000,
        "prompt+history fit the 2048-token context with room to answer");

    // Threads and RAM floors.
    ok(PhoneBrainRules.threadsFor(8) == 4, "threads capped at proven 4");
    ok(PhoneBrainRules.threadsFor(2) == 2, "threads follow small phones");
    ok(PhoneBrainRules.threadsFor(0) == 1, "threads unknown cores");
    ok(PhoneBrainRules.modelFitsRam(PhoneBrainRules.DEFAULT_MODEL_ID, 12000), "4B fits 12 GB");
    ok(PhoneBrainRules.modelFitsRam(PhoneBrainRules.DEFAULT_MODEL_ID, 5600), "4B fits marketed 6 GB");
    ok(!PhoneBrainRules.modelFitsRam(PhoneBrainRules.DEFAULT_MODEL_ID, 3700), "4B refused on 4 GB");
    ok(PhoneBrainRules.modelFitsRam(PhoneBrainRules.FALLBACK_MODEL_ID, 3700), "1B fits 4 GB");
    ok(!PhoneBrainRules.modelFitsRam(PhoneBrainRules.FALLBACK_MODEL_ID, 1900), "1B refused on 2 GB");
    ok(PhoneBrainRules.modelFitsRam(PhoneBrainRules.DEFAULT_MODEL_ID, 0), "unknown RAM not refused");
    ok(PhoneBrainRules.modelFitsRam(PhoneBrainRules.QWEN_MODEL_ID, 3700), "qwen fits marketed 4 GB");
    ok(!PhoneBrainRules.modelFitsRam(PhoneBrainRules.QWEN_MODEL_ID, 3000), "qwen refused under floor");
    ok(PhoneBrainRules.modelFitsRam(PhoneBrainRules.QWEN_MODEL_ID, 0), "qwen unknown RAM not refused");
    ok(!PhoneBrainRules.modelFitsRam("nope", 12000), "unknown model never fits");
    ok(!PhoneBrainRules.modelFitsRam("nope", 0), "unknown model never fits, unknown RAM too");
    ok(PhoneBrainRules.modelFitsRam(PhoneBrainRules.QWEN_MODEL_ID, 3400), "qwen at RAM floor");
    ok(!PhoneBrainRules.modelFitsRam(PhoneBrainRules.QWEN_MODEL_ID, 3399), "qwen under RAM floor");
    ok(PhoneBrainRules.smallerModelSuggestion(PhoneBrainRules.DEFAULT_MODEL_ID, 3700).contains("Qwen3"),
        "4B refusal on 4 GB phone names Qwen");
    ok(!PhoneBrainRules.smallerModelSuggestion(PhoneBrainRules.DEFAULT_MODEL_ID, 3000).contains("Qwen3"),
        "4B refusal under Qwen floor does not name Qwen");
    ok(PhoneBrainRules.smallerModelSuggestion(PhoneBrainRules.QWEN_MODEL_ID, 3000).contains("1B"),
        "qwen refusal names 1B");
    ok(PhoneBrainRules.smallerModelSuggestion(PhoneBrainRules.FALLBACK_MODEL_ID, 1900).isEmpty(),
        "1B refusal names nothing smaller");
    ok(PhoneBrainRules.smallerModelSuggestion(PhoneBrainRules.QWEN_MODEL_ID, 1900).isEmpty(),
        "qwen refusal under 1B floor names nothing");
    ok(PhoneBrainRules.smallerModelSuggestion(PhoneBrainRules.DEFAULT_MODEL_ID, 1900).isEmpty(),
        "4B refusal under every floor names nothing");

    // Thinking honesty: /no_think only for Qwen; think blocks stripped
    // from the stream across chunk boundaries, never shown or spoken.
    ok(" /no_think".equals(PhoneBrainRules.promptSuffixFor(PhoneBrainRules.QWEN_MODEL_ID)), "qwen no_think suffix");
    ok("".equals(PhoneBrainRules.promptSuffixFor(PhoneBrainRules.DEFAULT_MODEL_ID)), "gemma no suffix");
    PhoneBrainRules.ThinkStripper strip = new PhoneBrainRules.ThinkStripper();
    String visible = strip.feed("<thi") + strip.feed("nk>secret reasoning. More")
        + strip.feed(" thought</thi") + strip.feed("nk>Real answer. Second")
        + strip.feed(" sentence.") + strip.flush();
    ok("Real answer. Second sentence.".equals(visible), "think block stripped across chunks: " + visible);
    PhoneBrainRules.ThinkStripper empty = new PhoneBrainRules.ThinkStripper();
    ok("Direct.".equals(empty.feed("<think>\n\n</think>Direct.") + empty.flush()), "empty think block stripped");
    PhoneBrainRules.ThinkStripper plain = new PhoneBrainRules.ThinkStripper();
    ok("Plain <b>text</b> stays.".equals(plain.feed("Plain <b>te") + plain.feed("xt</b> stays.") + plain.flush()),
        "non-think markup untouched");
    PhoneBrainRules.ThinkStripper stray = new PhoneBrainRules.ThinkStripper();
    ok("Answer.".equals(stray.feed("</think>Answer.") + stray.flush()), "stray close tag dropped");
    PhoneBrainRules.ThinkStripper unclosed = new PhoneBrainRules.ThinkStripper();
    ok("".equals(unclosed.feed("<think>never closed") + unclosed.flush()), "unclosed think never shown");
    PhoneBrainRules.ThinkStripper nested = new PhoneBrainRules.ThinkStripper();
    ok("d".equals(nested.feed("<think>a<think>b</think>c</think>d") + nested.flush()),
        "nested think never leaks");
    PhoneBrainRules.ThinkStripper nestedSplit = new PhoneBrainRules.ThinkStripper();
    ok("Shown.".equals(nestedSplit.feed("<think>x<thi") + nestedSplit.feed("nk>y</think>hidden</thi")
        + nestedSplit.feed("nk>Shown.") + nestedSplit.flush()), "nested think split across chunks");
    PhoneBrainRules.ThinkStripper two = new PhoneBrainRules.ThinkStripper();
    ok("AB".equals(two.feed("<think>1</think>A<think>2</think>B") + two.flush()), "two think blocks");
    PhoneBrainRules.ThinkStripper falsePartial = new PhoneBrainRules.ThinkStripper();
    ok("a<thinks>b".equals(falsePartial.feed("a<thi") + falsePartial.feed("nks>b") + falsePartial.flush()),
        "false partial tag passes through");

    // Stateless history normalisation: start with user, alternate, merge.
    java.util.List<String[]> turns = PhoneBrainRules.normalizeTurns(java.util.Arrays.asList(
        new String[] {"assistant", "orphan reply"},
        new String[] {"user", "saved question"},
        new String[] {"user", "new question"},
        new String[] {"assistant", "answer"},
        new String[] {"user", "follow-up"}));
    ok(turns.size() == 3, "normalised turn count: " + turns.size());
    ok("user".equals(turns.get(0)[0]) && turns.get(0)[1].contains("saved question")
        && turns.get(0)[1].contains("new question"), "consecutive user turns merged");
    ok("assistant".equals(turns.get(1)[0]) && "user".equals(turns.get(2)[0]), "turns alternate");

    // Private speech: only a verified installed non-network voice may
    // speak generated text; network, not-installed and unknown fail closed.
    ok(PhoneBrainRules.isLocalInstalledVoice(false, java.util.Collections.emptySet()),
        "installed local voice allowed");
    ok(PhoneBrainRules.isLocalInstalledVoice(false,
        new java.util.HashSet<>(java.util.Arrays.asList("embeddedSynth"))),
        "local voice with other features allowed");
    ok(!PhoneBrainRules.isLocalInstalledVoice(true, java.util.Collections.emptySet()),
        "network voice refused for private text");
    ok(!PhoneBrainRules.isLocalInstalledVoice(false,
        new java.util.HashSet<>(java.util.Arrays.asList(PhoneBrainRules.VOICE_NOT_INSTALLED))),
        "not-installed voice refused for private text");
    ok(!PhoneBrainRules.isLocalInstalledVoice(true,
        new java.util.HashSet<>(java.util.Arrays.asList(PhoneBrainRules.VOICE_NOT_INSTALLED))),
        "network not-installed voice refused");
    ok(!PhoneBrainRules.isLocalInstalledVoice(false, null),
        "unknown voice features refused");

    System.out.println("Phone brain rules passed: catalogue pins (Gemma 4B default, Qwen3 1.7B, Gemma 1B), checksum, resume, benchmark, arbiter, think stripper, sentence splitter, RAM/threads, history, local-voice rule.");
  }
}
