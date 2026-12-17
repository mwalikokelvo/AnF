# Model hub

Shared core: `shared/domain/model-hub.ts` (zero dependencies, no I/O).
UI wiring and any real download/runner are host work and are UNVERIFIED
until tested on a device. This slice downloads and installs nothing.

## Rules the code enforces

- **Hardware-aware refusal.** A blocked model is refused by
  `planDownload` and by the overnight queue, not just labelled, with a
  plain reason naming the estimated need versus the machine's memory.
  There is no override flag. Integrated-GPU VRAM is shared RAM and is
  never counted twice.
- **Estimates are estimates.** RAM = resident weights + KV cache for the
  chosen context + runtime overhead; KV and overhead are planning
  estimates, not device measurements. Download size is reported
  separately. Fits = at most 75% of memory, tight = up to 95%, above
  that blocked (the rest stays for the OS).
- **SSD offload is honest.** Only an engram table can be offloaded
  (llama.cpp mmap, lazy `-ot per_layer_token_embd=CPU`, about 16 rows
  looked up per token). Download size is unchanged, resident RAM drops
  by the engram size, and every token pays an SSD lookup. Models
  without an engram refuse the toggle.
- **Trending never outranks fitting.** Downloads carry source, date and
  an aggregate-count warning, order models only within a fit band, and
  are never a trust or safety score.
- **Wi-Fi-off badge** only when the model is downloaded locally, runs on
  a local engine, and has no cloud dependency.
- **Overnight jobs** are local and reversible only (summarize, index,
  embed, transcribe, draft — no send, spend or release), one at a time,
  inside the user's window, on a comfortably fitting, already
  downloaded model. Nothing auto-downloads. The meter says $0 API cost
  (local) and that electricity is not counted.

## Catalog facts (verified 2026-12-17)

Qwen4-35B-A3B is Apache-2.0: 35B + 20B engram + 2B MTP. Unsloth
RAM+VRAM with the engram on SSD: 1-bit 10-11 GB, 2-bit 12-16 GB,
3-bit 17-19 GB, 4-bit 21-25 GB. UD-IQ3_XXS downloads about 28.7 GB
(17.2 GB resident + 11.52 GB engram IQ4_NL, about 18 GB total at short
context); UD-IQ1_S is 9.75 + 11.52 = 21.27 GB; UD-Q4_K_M is
23.66 + 11.52 = 35.18 GB. Ollama builds are 36-37 GB and load the whole
model including the engram. The official Hugging Face repo had about
269k downloads on 2026-12-13; "26M/30M+" figures aggregate quants and
variants and are not a trust signal.

On an 8.3 GB integrated-GPU laptop Qwen4 is impossible at every quant,
even 1-bit with SSD offload. Qwen3.5-4B UD-Q4_K_XL (2.99 GB) fits as the
routine brain; the 9B heretic Q4_K_M (5.78 GB) is tight/marginal, and
the code says so instead of calling it a fit.
