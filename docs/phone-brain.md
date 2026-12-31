# Phone brain — on-device GGUF slice

Original AnF design, grounded in a measured device proof (2026-12-25):
Samsung SM-G998U1, Android 35, 10.1 GB RAM, SM8350. A 4B GGUF on CPU at
ctx 2048 generated **6.26 tok/s** with **1351 ms** TTFT, alongside
Whisper Small (STT) and Kokoro/Kitten (TTS). Code:
`shared/domain/phone-brain.ts` (tiers, receipt, escalation, API gate),
`windows/src/workspace/phone-brain-panel.ts` (benchmark screen),
`windows/tests/phone-brain.test.ts`.

## Tier table (total RAM → default)

| RAM | Model | Ctx | Threads | STT | TTS |
|---|---|---|---|---|---|
| <4 GB | 1B Q4_K_M | 1024 | 2 | Whisper tiny | Kitten |
| 4 GB+ | 2B Q4_K_M | 1536 | 3 | Whisper base | Kitten |
| 6 GB+ | 3B Q4_K_M | 2048 | 4 | Whisper small | Kitten |
| **8 GB+ (proof phone)** | **4B Q4_K_M** | **2048** | **4** | **Whisper small** | **Kokoro** |
| 12 GB+ | 4B Q5_K_M | 4096 | 4 | Whisper small | Kokoro |
| 16 GB+ | 8B Q4_K_M | 4096 | 6 | Whisper medium | Kokoro |

Threads = performance cores only, capped by tier (SM8350: 1 prime +
3 gold = 4). Efficiency cores add heat/jitter, not tokens.

## Benchmark receipt

Every claim ships a receipt: device (model, Android, RAM, SoC), model
(name, quant, ctx, threads, backend), PP tok/s (when the runner reports
it), TG tok/s, TTFT ms, date, source — and a computed verdict:
`usable` (TG ≥ 5 and TTFT ≤ 2000 ms), `slow` (TG ≥ 3, TTFT ≤ 4000),
else `too-slow`. The proof receipt verdicts **usable**.

Escalation: `slow`/`too-slow` step down automatically (halve context,
then smaller tier) and re-benchmark. A step *up* is only ever offered
when TG ≥ 8 with RAM headroom — never auto-downloaded; the user taps.

## Voice allocation (10 GB tier)

LLM ~2.9 GB resident + Whisper Small ~0.6 GB + Kokoro ~0.4 GB ≈
3.9 GB, leaving OS/app headroom on a 10.1 GB phone. Peaks are
sequential: Whisper transcribes → generation runs → TTS speaks
sentence-by-sentence as tokens stream. Kitten is the low-RAM TTS
fallback on smaller tiers.

## Local API server (design, gated off)

Off by default. No LAN mode. Starting requires all of: loopback bind
(`127.0.0.1`/`::1`), a ≥32-char bearer token from the OS credential
store (never in config files or logs), port 1024–65535 (default
11435). `localApiBlockers()` / `localApiAuthorized()` in the shared
module are the gate every host must pass before binding.

Planned surface (OpenAI-shaped, loopback only):

- `GET /health` — tier, model, receipt verdict; no prompt data.
- `POST /v1/chat/completions` — streams tokens from the resident GGUF.
- `POST /v1/audio/transcriptions` — Whisper Small, audio in, text out.
- `POST /v1/audio/speech` — Kokoro/Kitten, text in, audio out.

This slice ships the gate and the screen, not a listening socket:
binding a server is a host decision that must pass the gate above and
a device test. Device proof for AnF itself: UNVERIFIED until the
receipt is re-measured inside AnF on the phone.
