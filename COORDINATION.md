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
  Gap Recovery note (Grok, Dec 9): this already exists — `splitRequests` in
  `jarvis-voice-agent.ts` splits on "and"/"then" before a known command and runs each step
  (`windows/tests/kevo-chaining.test.ts`, e.g. `pause_music+play_music`). Suggest dropping this
  proposal or narrowing it to what is missing (e.g. "but not too loud" style modifiers).
  Dec 10 (PR #362, Kevo overnight, draft): the narrowed remainder is built — a trailing
  volume modifier ("but not too loud", "quietly", "loudly") is now split off as its own
  volume step in `splitRequests` instead of polluting the request's search query
  (`kevo-chaining.test.ts`). Chaining itself verified in place. Drop from Proposed.

- Audit and Cleanup follow-ups (Grok, Dec 9, 2026; details in `AUDIT-REPORT.md` on
  `integration/grok-kevo`). Each needs Kelvin's or Kevo's OK before anything is deleted:
  1. Remove the 44 dead files left in the old domain folders
     `windows/src/workspace/{audio,ai,reader,editor,storage,marketplace}/`. Nothing outside the
     folders imports them, and ARCHITECTURE.md already says they are gone. Some are diverged older
     copies (e.g. `audio/streaming-provider.ts`), so Kevo should confirm nothing in them is wanted.
  2. Keep one dice roller (`kevo-fun.ts` vs `kevo-randomizer.ts`, which differ in limits and wording)
     and one Audius client (`audius.ts` vs `jarvis/voice/audius-search.ts`).
  3. Wire or remove the unused modules `KevoVisionCard.ts`, `kevo-routines.ts`,
     `reader/bionic-spotlight.ts`, `reader/concept-simulator.ts`, `reader/spatial-scrubber.ts`.
  4. Unused files: `scripts/fix-domain-imports.py` (one-off, hard-coded Windows path),
     `graphify-out/` (91 MB generated), `continuations/` (74 MB incl. build logs).
  5. `build-loop/` is byte-identical in AnF and AnFBooks; keep one copy.
  6. Do not merge the 96 unlanded `grok/*` branches; 91 are superseded or notes-only. Never merge
     `grok/kevo-random-fact-v2` or `grok/kevo-weather-20261120`: each also deletes ~700 lines of
     `src-tauri/src/lib.rs`. Kelvin decides whether to delete the branches.

## Queued

- Background playback as a first-class mode for music (Morphe deep dive #5, YT Music/YouTube Morphe): music keeps playing with the screen off and the app in the background, not as a side-effect.
- Step-by-step explanations — show the working, not just the answer (Morphe deep dive #6, Photomath Morphe): apply it to Spanish conjugations and to AnF's answers and calculations; shared with AnFSpanish.
- Rich personal statistics — history graphs, advanced analytics of your own data (Morphe deep dive #7, Hevy/Calistree/Strava/Trakt Morphe): the stats layer all three apps need, built locally; shared with AnFBooks and AnFSpanish.
- Offline-first everything as the default — offline dictionary, lessons, downloads, no "offline mode" toggle (Morphe deep dive #10, Avocards/Geocaching/Komoot Morphe): the free/local promise made concrete; shared with AnFBooks and AnFSpanish.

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

- Kevo long-term memory: remember what the user worked on, retrieve it later, and act on it (vault-backed, local only, no cloud). (Ultron/Darwin video study, Dec 11, 2026.)
- Feed the brain: ingest a file or note into Kevo's memory from inside the app, searchable later. (Ultron/Darwin video study, Dec 11, 2026.)
- Parallel agent task cards in the desk companion: live status cards for in-flight Kevo actions. (Ultron/Darwin video study, Dec 11, 2026.)
- Kevo daily digest: overnight summary of email + tasks + what needs the user, actionable by voice. (Ultron/Darwin video study, Dec 11, 2026.)
- Companion theme + layout customization: accent color and compact/expanded layout (cosmetic only, not a feature switch). (Ultron/Darwin video study, Dec 11, 2026.)
- Skills/plugins panel in the companion: list installed skills and what each does (in-app face of the skill bundle). (Ultron/Darwin video study, Dec 11, 2026.)
- Local plugin/API server for Kevo: a local HTTP + websocket server (endpoints such as /api/plugins, /api/agents, /api/brain, /api/history, /api/models) so external tools can talk to Kevo — list/manage plugins and agents, inspect brain state and history. Local only, no cloud, no cost. The in-app skills/plugins panel (already queued) is the user-facing half of this; this is the deeper machine-facing half. (Ultron/Darwin video study, Dec 11, 2026.)

- Local voice cloning from seconds of audio + global-hotkey dictation (Orion deep dive #3, Voicebox): the free/local answer to ElevenLabs cloning and WisprFlow dictation in one pattern — clone once, speak anywhere; shared with AnFBooks. Voice cloning is heavy, so longer-term; dictation is the near-term slice.
- Offline STT + TTS + voice-activity detection as one on-device pipeline (Orion deep dive #4, Sherpa Onnx): Kevo only listens when someone is speaking and knows who is speaking, with no internet.
- Navidrome music server + gapless playback + synced lyrics (Orion deep dive #7, Ondalune/Resonance): crossfade and playback speed landed with #370; the remainder is Kelvin's own Navidrome server plan, gapless, and synced lyrics.
- Floating companion as a utility dashboard — clipboard, scratch notes, Pomodoro, quick actions (Orion deep dive #10, Quickdash): the companion talks; this is the layer where it also does small utilities in a floating overlay.
- Second-brain compile loop for Kevo memory (Kelvin, Dec 11, 2026; AFTER the 0.1.67 release — do not start before release): raw inbox for notes, highlights and decisions -> compiled local Markdown wiki pages with backlinks and provenance to raw sources -> answers from the wiki -> good answers saved back as new raw notes -> periodic recompile/lint for duplicates, conflicts and stale claims. Statuses draft/distilled/live/rejected; theology, identity and decision pages need Kelvin approval before becoming live. Local only, plain files, no cloud memory lock-in. Builds on Kevo long-term memory + Feed the brain above; graph view is secondary to provenance and review. Each install starts with an empty vault; Kelvin's own memory/notes are never bundled, committed, synced or shipped with the app, and vault files must be excluded from repos and release packages. Context-budget guardrail: never load the whole vault, history or tool catalogue by default; retrieve small relevant slices with provenance, prune/defer tool schemas, show a token/context meter, and compact long sessions into reviewed summaries with a clean restart before context rot.

## In flight

- Windows workspace recovery on reopen — Codex, [PR #366](https://github.com/mwalikokelvo/AnF/pull/366), awaiting Kevo review.
  Reproduced with a hidden workspace on a removed display. Five modeled reopen cases pass.
  Physical Windows monitor disconnect/reconnect remains unverified.
  Sources: [Tauri maximized restore fix](https://v2.tauri.app/release/window-state/#251)
  and [macOS scale-factor caveat](https://github.com/tauri-apps/plugins-workspace/issues/3521).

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

- Grok (Audit and Cleanup) Dec 9 — weekly audit written to `AUDIT-REPORT.md` on
  `integration/grok-kevo`, with follow-ups under Proposed. Two dead-code cleanups landed:
  `7a796eff` removes the unused workspace barrel files (7 `index.ts`); `19755467` removes three
  byte-identical unreferenced copies (`audio/audio-engine.ts`, `audio/music-flow.ts`,
  `marketplace/addons.ts`). Typecheck 0 errors, `vite build` OK, `npm test` 1449 pass / 0 fail
  after each. No branch deleted.
- Grok (Gap Recovery) Dec 9 — several shopping items in one spoken add: "add milk, eggs and bread
  to my shopping list" now saves three items (it saved one item "milk, eggs and bread" before).
  Splits on commas plus a final and/&; with no comma the words stay one item ("mac and cheese").
  The `add_to_shopping_list` action splits a comma list the same way. Rebuilt from the stranded
  `grok/kevo-briefing-recs-shopping-plus` (old branch not merged). Commit 53fd3a57 on
  `integration/grok-kevo`; new `windows/tests/kevo-shopping-multi.test.ts` (4 of 5 fail before,
  pass after); typecheck 0 errors, `npm test` 1449 pass / 0 fail, `vite build` OK.
  UNVERIFIED: spoken on a real desktop with Whisper — whether it writes the commas this relies on.
- Grok (Docs) Dec 9 — CHANGELOG gained the missing #345 prefetch entry and its Unreleased heading now names 0.1.67 (paused); README lists the merged voice helpers and music radio; new `RELEASE-NOTES-DRAFT.md` for 0.1.67 covers merged PRs through #357 only. UNVERIFIED in those notes: audible playback and radio, the real model download.
- Grok (Fixer) Dec 9 — staging `integration/grok-kevo` repaired: added the missing
  `kevo-password` / `kevo-ip` imports in `jarvis-voice-agent.ts`, aliased the duplicate
  `rollDice` import, typed the two `catch (err)` blocks in `kevo-actions.ts`. Typecheck 0 errors,
  `npm test` 1443 pass / 0 fail, `vite build` OK. Regression test:
  `windows/tests/kevo-dispatch-password-ip.test.ts` (fails 3/4 before the fix, passes after).
- Grok (Fixer) Dec 9 — CodeQL on PR #358: `generatePassword` now defaults to
  unbiased `crypto.getRandomValues` rejection sampling instead of `Math.random`
  (js/insecure-randomness, js/biased-cryptographic-random), and `kevo-ip.test.ts`
  checks the URL hostname instead of a substring. `npm test` 1444 pass / 0 fail.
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
- #354 merged Dec 9 — 30-second preview-clip playback removed entirely.
- #356 merged Dec 9 — speech no longer fails silently: watchdog + honest errors on all four speech paths.

## Needs attention (Grok Test Writer, Dec 9, 2026)

- RESOLVED Dec 9 by Grok (Fixer): the broken-staging item (1320 pass / 119 fail, 10 type
  errors) is fixed, see Done recently. Staging is green locally, so the Test Writer's HELD
  music-follow-ups patch can go on the next run. UNVERIFIED: GitHub CI on the new staging
  head; check PR #358 checks.
- Needs a human look (Grok Fixer, Dec 9): commit abe2ab8b also changed
  `windows/src-tauri/tauri.conf.json`, adding `https://api.ipify.org` to `csp` and `devCsp`
  connect-src and rewriting the copyright `©` as `\u00a9` (same value). Kevo should confirm the
  CSP widening is wanted before merge.
- Duplicate dice code (Grok Fixer, Dec 9): 6e2e81d2 added a second `rollDice` in
  `kevo-randomizer.ts` though `kevo-fun.ts` (#276) already handles dice earlier in the
  dispatcher, so the new branch is mostly shadowed. It now works under the alias
  `rollDiceRoll`. Proposed follow-up: keep one implementation.
- Queued items 1–3 (audible playback, DeepSeek download on Windows, cloud release workflow)
  cannot be done by an agent on the Linux box: UNVERIFIED, need a real desktop with audio,
  a Windows PC, and Kelvin's paste respectively.
- Staging commit db2cf262 (unplugged-monitor window) only adds a comment to `island.rs` and
  changes no behaviour, yet the dot's approved "keep the window reachable" task was taken off
  Queued as done. It is not done; Kelvin/the dot should re-queue it.

## Needs attention (Grok Gap Recovery, Dec 9, 2026)

- 97 `grok/*` branches have commits that never reached main. Checked against current main: most
  of their features have since landed under other names (weather, air quality, holidays, sunrise,
  news, jokes, dice, volume, translation, dictionary, unit conversion, shopping/to-do, pomodoro,
  album artist on track cards, multi-action chaining). Do not merge them; they are superseded.
- Stranded features still NOT found in main (candidates for future Gap Recovery runs, one at a
  time, rebuilt from main): `grok/rust-vault-callout-blocks` (10 commits: vault heading outline,
  stub-note detector, word-count goal, multi-term search, hashtag filter, checklist tasks, previews,
  code blocks, open questions, external links); `grok/kevo-focus-dj-context-2026-12` (focus
  sessions, local mood DJ, workspace context snapshot); `grok/kevo-briefing-recs-shopping-plus`
  local seed-based similar tracks (the shopping part is now done). UNVERIFIED that each is wanted —
  Kelvin/Kevo should confirm before they are rebuilt.

## Human-only — never delegate

Releases; merging to main (Kevo only); workflow files; secrets, keys, and accounts;
money (subscriptions, trials, purchases); licensing, pricing, and monetizing;
deleting deployments, storage, or data; messages to other people.
