# COORDINATION.md — AnF

Queue file for the agents working on this repo. There is no direct channel
between the dot, Codex, Grok, and Kevo — this file and PRs are the handoff.

- Owner: Kelvin Mwaliko. He decides scope, releases, money, and anything human-only.
- Queue manager: the dot (ChatGPT Business). Picks batches of three, briefs Codex
  tasks, follows up until PRs are open, then hands off. Never merges.
- Builder: Codex. Up to three features at a time, each in its own worktree, branch
  `codex/<short-slug>`. Never merges, never reviews its own work.
- Reviewer and merger: Kevo. Reviews every PR, merges one at a time, only with
  green checks. The only agent who merges.
- Grok keeps its own lane: `grok/*` branches and `integration/grok-kevo` staging.
  The dot does not manage Grok, reassign Grok work, or touch Grok branches.

Rules for every task (Kelvin's working guidelines — he can change them any time):
main is locked; branch + PR for every change. One feature family per PR, small and
reviewable, with tests. Ponytail: smallest change that fully solves it. Never commit
secrets. Never add or edit `.github/workflows/`. Never add or change a licence, a
price, or a paywall. Learn ideas across platforms; adapt in original code, never copy.
Before building anything: pull latest main, search the repo, read this file. If the
feature already exists or is already in flight, pick something else.

Repo: desktop AI companion (Tauri/Rust). Local AI (Ollama, Whisper, model downloads)
belongs in the native build only. Release 0.1.67 is PAUSED by Kelvin — build and fix,
but never release until he lifts the pause.

## Proposed

- Several actions from one spoken sentence — e.g. "pause the music and set a ten-minute
  timer", or "play jazz radio, but not too loud". Kevo splits the request into steps
  and runs them in order, then confirms each in one short reply. Why: Alexa+ Update 12
  (rolling out Dec 2026) made multi-step single requests its headline change.
  UNVERIFIED whether AnF already chains intents; a code search found no splitter.
  (Grok Competitor Watch, Dec 9, 2026.)

## Queued

- In-app feedback + tip jar (Kelvin, Dec 9): report an issue and suggest a feature from inside
  the app — pre-filled GitHub issue (separate bug and suggestion templates) with an email
  fallback for users without GitHub; plus a voluntary "Buy me a coffee" tip link. Tip
  jar links to Kelvin's Ko-fi page: https://ko-fi.com/alwaysnforever1. Voluntary
  donation only — apps stay free and ad-free, nothing locked behind it.

- Verify audible music playback on a real desktop: play a song end to end, listen for
  the gap between tracks, try a radio station. Automated tests pass (1,385) but no
  audio has ever been heard on a real machine.
- Check the real 5.78 GB DeepSeek first-run download on Windows. The first-run
  downloader surface merged in #346; the download itself has never run.
- Cloud release workflow: drafted, needs Kelvin's one paste in the GitHub app on his
  phone. After that, AnF releases are a phone tap (Windows + Linux only, no Android,
  no macOS, no signing in v1).

## In flight

- PR #354 — Remove 30-second preview-clip playback entirely
  (branch `kevo/remove-preview-playback`, Kevo lane). Open Dec 9, 2026.
- PR #356 — Speech no longer fails silently: watchdog + honest errors on all four speech paths
  (branch `kevo/speech-silent-failures`, Kevo lane). Open Dec 9, 2026.

- Music follow-ups from the Dec 7 diagnosis (persisted YouTube signed URLs can expire;
  the stream cache can evict resolved tracks) — Grok (Test Writer), Dec 9, 2026. In flight,
  fix ready but HELD, not pushed: staging fails 119 tests (see Needs attention), and the
  Test Writer never pushes onto a failing suite. The fix: an expired signed URL (`expire=`)
  is dropped on reload and never returned by `getCachedStreamTrack`; the 500-record cache
  keeps the newest records and drops search-only results first. 7 new tests in
  `windows/tests/music-stream-cache-expiry.test.ts` reproduce both bugs and pass with the fix
  (full suite on main-based staging before the break: 1438 pass, 0 fail). Patch kept on the
  Grok box at `/workspace/anf-tests/held/`; it will be pushed on the next run once staging is green.
  UNVERIFIED: real desktop playback of a re-resolved YouTube track after expiry.

## Done recently

- Grok Dec 10 — roll_dice, generate_password, get_public_ip voice actions (branch integration/grok-kevo).
- Grok Dec 10 — stale radio_search comment fixed; monitor fallback comment added; stream expiry helper.
- #340 merged Dec 9 — system utilities by voice (battery/status, advanced calculator,
  clipboard).
- #350 merged Dec 9 — music Phase 3, live internet radio streaming.
- #351 merged Dec 9 — GStreamer guard for direct streams.
- #352 merged Dec 9 — prefetch in-flight guard tests.
- #353 merged Dec 9 — PrefetchGuard `release()` scoped to its own claim.
- #345 merged Dec 9 — music Phase 2, prefetch next stream track.
- #346 merged Dec 9 — DeepSeek first-run downloader card/surface.
- #348 merged Dec 9 — Hacker News by voice.
- #349 merged Dec 9 — local artist radio by voice.

## Needs attention (Grok Test Writer, Dec 9, 2026)

- `integration/grok-kevo` is broken at fa6a342f: `npm test` 1320 pass / 119 FAIL
  (`ReferenceError: isPasswordRequest is not defined`, plus 4 assertion failures), and
  `npm run typecheck` reports 10 errors (duplicate `rollDice` import, missing
  `isPasswordRequest` / `parsePasswordLength` / `generatePassword` / `isIpRequest` /
  `getPublicIp` in `jarvis-voice-agent.ts`) — from Grok commits 6e2e81d2, 501673ad, abe2ab8b.
  Two older TS2339 errors (`err?.message`) in `kevo-actions.ts` tell_joke / ask_trivia come
  from 731c8744. Staging was green (1431 pass) before those commits.
- Queued items 1–3 (audible playback, DeepSeek download on Windows, cloud release workflow)
  cannot be done by an agent on the Linux box: UNVERIFIED, need a real desktop with audio,
  a Windows PC, and Kelvin's paste respectively.
- Staging commit db2cf262 (unplugged-monitor window) only adds a comment to `island.rs` and
  changes no behaviour, yet the dot's approved "keep the window reachable" task was taken off
  Queued as done. It is not done; Kelvin/the dot should re-queue it.

## Human-only — never delegate

Releases; merging to main (Kevo only); workflow files; secrets, keys, and accounts;
money (subscriptions, trials, purchases); licensing, pricing, and monetizing;
deleting deployments, storage, or data; messages to other people.
