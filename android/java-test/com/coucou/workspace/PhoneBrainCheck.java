package com.coucou.workspace;

import java.util.List;

/** Plain-JVM check of the phone-brain rules. Run: javac PhoneBrainRules.java PhoneBrainCheck.java, then java com.coucou.workspace.PhoneBrainCheck */
public class PhoneBrainCheck {
  static void ok(boolean value, String what) { if (!value) throw new AssertionError(what); }

  public static void main(String[] args) {
    // Catalogue: pinned, verified entries only.
    ok(PhoneBrainRules.CATALOG.size() == 2, "catalogue size");
    PhoneBrainRules.Model main = PhoneBrainRules.byId(PhoneBrainRules.DEFAULT_MODEL_ID);
    PhoneBrainRules.Model small = PhoneBrainRules.byId(PhoneBrainRules.FALLBACK_MODEL_ID);
    ok(main != null && small != null, "catalogue ids");
    ok(main.sizeBytes == 2489758112L, "4B size pinned");
    ok("4996030242583a40aa151ff93f49ed787ac8c25e4120c3ae4588b2e2a7d1ae94".equals(main.sha256), "4B sha pinned");
    ok(small.sizeBytes == 806058496L, "1B size pinned");
    ok("12bf0fff8815d5f73a3c9b586bd8fee8e7b248c935de70dec367679873d0f29d".equals(small.sha256), "1B sha pinned");
    ok(small.sizeBytes < main.sizeBytes, "fallback is smaller");
    ok(main.downloadUrl().startsWith("https://huggingface.co/bartowski/"), "download url");
    ok(main.downloadUrl().contains(main.fileName), "download url file");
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

    // Prompt limits.
    ok(PhoneBrainRules.promptWithinLimit("hello"), "prompt ok");
    ok(!PhoneBrainRules.promptWithinLimit("  "), "blank prompt");
    ok(!PhoneBrainRules.promptWithinLimit(null), "null prompt");
    ok(!PhoneBrainRules.promptWithinLimit("x".repeat(PhoneBrainRules.MAX_PROMPT_CHARS + 1)), "long prompt");

    System.out.println("Phone brain rules passed: catalogue pins, checksum, resume, benchmark, arbiter, sentence splitter.");
  }
}
