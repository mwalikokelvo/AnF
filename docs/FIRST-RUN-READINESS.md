# First-run readiness — 0.1.67 release gate

The user's rule (Dec 11, 2026): downloading AnF must result in a fully
functioning app. 0.1.67 does not ship until this gate passes on a fresh
profile and user gives the release tap.

## Why

On the user's laptop (8.3 GB RAM, integrated Vulkan) the 9B model download and
SHA-256 verification passed, but the model could not start as launched:
Vulkan offload ran out of device memory, and even CPU mode still allocated
Vulkan compute buffers. A download that verifies but cannot run is not
"fully functioning", so readiness is proven on the machine, not assumed.

## Desktop gate (this PR)

1. **Hardware profile** — diagnostics reports total/free RAM, free disk on
   the data volume, Vulkan presence, runtime and OCR completeness
   (`workspace_diagnostics`, via `sysinfo`; 0 = unmeasured, never guessed).
2. **Hardware-aware brain choice** — deterministic and unit-tested:
   unknown RAM or ≤ 12 GB → always-on Qwen3.5 4B
   (`unsloth/Qwen3.5-4B-GGUF`, `Qwen3.5-4B-UD-Q4_K_XL.gguf`,
   2,912,109,728 bytes, SHA-256
   `b252c5610a42ca82d20fe2a12813e9d069eed89292907e26c783eeb0bc961bc7`,
   revision-pinned URL); more RAM → DeepSeek 9B. Routine profiles
   (`fast`/`balanced`) run the 4B; the 9B remains the escalation brain for
   hard/open/multi-step work and is never silently swapped — the setup card
   states which brain was chosen, why, and whether the other is downloaded.
   4B quality is not claimed proven until measured on the user's laptop with
   AnF's own traces (`~/workspace/brain-benchmark/`).
3. **One setup flow** — the first-run card is the single action: download
   (progress, resume from `.part`, pinned SHA-256, installed only on match),
   disk-space check before starting, and repair that re-verifies /
   re-downloads only the missing or corrupt piece. Verifying one brain never
   deletes the other brain or its resumable partial.
4. **Self-test before Ready** — `workspace_self_test` checks runtime,
   verified model, a real structured model reply through the engine path
   (so a model that cannot start fails here, with CPU fallback from the
   startup fix), and OCR `.rten` models. Each check shows pass/fail; Ready
   only when every required check passes. Offline neural voice
   (Piper/Kokoro) is reported honestly as not bundled yet and is not
   required; the system voice is used.
5. **Fresh-profile proof** — unit tests walk clean profile → setup →
   partial → installed → self-test fail → Ready
   (`windows/tests/first-run-setup.test.ts`,
   `windows/tests/kevo-hardware-profile.test.ts`), and the TS catalog is
   cross-checked against the Rust manifest
   (`windows/tests/local-ai-download.test.ts`).

Dependency: the Vulkan-failure → CPU fallback (`--device none
--no-op-offload`) and the extended startup wait land in their own PR; this
gate's self-test is what proves that fix on real hardware.

## Manual laptop retest (the user's 8.3 GB machine)

1. Install the fresh portable build; use a clean profile (rename the old
   `AppData\Local\Coucou` folder aside, do not delete it).
2. Open AnF: the setup card must name the 4B brain, the 8.3 GB RAM reason,
   and the 2.91 GB download. Diagnostics must show RAM, disk free, Vulkan.
3. Download: progress moves, Cancel keeps the partial, Resume continues,
   SHA-256 verifies, then the self-test runs by itself.
4. Ready only when runtime, model, reply and OCR checks all show ✓; voice
   shows ✗ (not required). Ask Kevo a routine question and a long/hard one.
   With both brains downloaded the routine question must stay on the 4B
   (the answer notice names the serving file); the long one escalates to
   the 9B only if it is downloaded, stated honestly in the notice.
5. Break it on purpose: rename the model file, reopen AnF — setup offers
   verify/repair for that piece only, not a full reinstall.

## Phones (queued spec — does not block the desktop gate)

- **Android native**: check RAM, storage and chip, then download the
  right-sized model on Wi-Fi. Strong 12 GB+ phones: 4B class. 8 GB phones:
  a smaller tool-model class, exact model to be benchmarked before it is
  chosen — no guessed manifest. Under that: the core app and instant
  commands fully work, AI limits are stated honestly, and pairing to the
  desktop brain on the same Wi-Fi is the optional escalation.
- **iPhone web-first**: core fully works in the browser; no unreliable
  browser model download. AltStore native later uses the same tier logic.
- Same self-test before Ready on each platform.
- AnFBooks / AnFSpanish phone setup is voice, OCR and content packs, under
  the same one-flow + self-test pattern.

No on/off switches, ad-free, local AI in the native build only, and no
user memory or vault is ever bundled with the app.
