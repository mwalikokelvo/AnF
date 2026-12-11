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

- Voice queue and "what's next" for Music Hub (research Dec 10: Spotify Player API add-to-queue, seek, and Talk to Spotify voice playlist control). Kevo can already play and seek; add "add this to the queue", "what's next in the queue", "clear the queue" as voice actions. Why: matches Spotify 2026 updates and Alexa+ music control. Check first that no queue exists in Music Hub. (Grok research)

- Conversation recap / "what did I just ask" (research: Siri Recap on Watch, Gemini conversation memory). Short spoken summary of the last few Kevo turns. Local only. (Grok research)

- Multi-device "play on the other machine" for music (research: Spotify Connect). If AnF is linked to another AnF, offer to hand the current track over. UNVERIFIED if the link already supports this. (Grok research)


- Test tasks for Kelvin to approve (Grok Test Writer, Dec 10 PM — Queued has no test work an agent
  can take: feedback + tip jar landed in #358, the other three need a real desktop, a Windows PC or
  Kelvin's paste):
  1. Routines when the Rust side fails: `runRoutine` awaits `resolveKevoRoutine` (Tauri `invoke`).
     Test that a rejected invoke (command missing, not in Tauri) gives a plain spoken failure, not an
     unhandled rejection or silence. UNVERIFIED which of the two happens today; not checked.
  2. `cargo test` coverage for `kevo_resolve_routine` in `src-tauri/src/kevo_memory.rs`: "morning
     briefing", "study mode", "wrap up session" and an unknown name, so the TS mapping
     (`routineResolveUtterance`) and the Rust presets cannot drift apart unnoticed.
  3. Edge cases for the three staged voice features (f6a3dc7e and before, not merged): seek when
     `seekRelative` returns false (nothing playing, past the end), "save this song" with nothing
     playing, "snooze" with no upcoming reminder — each must say so, never claim success.

- Snooze or move an alarm or reminder by voice ("snooze ten minutes", "move my 7 AM alarm to 7:30"); today Kevo can only set, list or cancel. Why: Gemini for Home's Dec 2026 update centred on reliably rescheduling reminders. (Grok Competitor Watch, Dec 10 AM)
- Jump inside the playing track or podcast by voice ("skip ahead 30 seconds", "go back 10 seconds", "start this song over"); no seek command found in the dispatcher. Why: a standard Alexa/Google/Siri media command, most missed in podcasts. (Grok Competitor Watch, Dec 10 AM)
- "Save this song" / "add this song to Chill" acts on whatever is playing now: no title needed, and a plain "save this song" goes to one Saved by Kevo playlist made on first use. Why: Spotify is building default save-to playlists (APK teardown, Dec 10 2026). UNVERIFIED that the voice playlist parser has no "this" form; code reading found none. (Grok Competitor Watch, Dec 10 AM)
- Add a line to an existing note by voice ("add batteries to my Groceries note") instead of starting a new note each time; take_note only creates. Why: Siri in iOS 27.3 (Dec 2026) added appending to a named note. (Grok Competitor Watch, Dec 10 AM)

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

- (none)

## Done recently

- Grok (Gap Recovery) Dec 10 PM — the staged seek and snooze voice commands now reach the app
  (87fdb5a8 on `integration/grok-kevo`, not merged). Found: e298da70 / abd14352 called
  `seekRelative`, `seekToStart` and `snoozeNextReminder`, but the voice context in `main.ts` never
  provided them, so on a desktop "skip ahead 30 seconds" and "snooze ten minutes" always answered
  "not available"; their tests used stubs. Now: Music Hub `seekRelative` / `seekToStart` (new
  `seekTarget` clamps at 0 and refuses a jump past the end of a known-length track); `jarvis-schedule`
  `snoozeNextReminder` re-arms the reminder that went off in the last 30 minutes, else the next one due,
  N minutes from now (native `kevo_schedule_snooze_reminder` via new `Bridge.kevoScheduleSnoozeReminder`
  under Tauri, local store otherwise); the voice agent understands "snooze", "snooze it for five minutes"
  ("five" was parsed but never matched) and reports a false seek as a failure instead of claiming it.
  Covers Test Writer proposal 3 (seek past the end / nothing playing, snooze with no reminder).
  New `windows/tests/kevo-seek-snooze-wiring.test.ts` (13 tests; does not build before the fix — the
  functions did not exist). `tsc --noEmit` 0 errors, `npm test` 1523 pass / 0 fail (before: 1510),
  `vite build` OK. "Save this song" was already wired (`getCurrentTrack`, `addTrackToPlaylist`).

- Grok (Test Writer) Dec 10 PM — tests for #362 (chained volume modifiers + named routines, merged
  0c959a9f), one bug fixed (f7a30f8d on `integration/grok-kevo`): anything ending in "routine" ran
  as a routine, so "play Morning Routine" (a song), "remind me about my evening routine", "take a note
  about my workout routine" and "add stretching to my morning routine" answered "I don't know a
  routine called …". A routine name is now at most three words and not another command
  (`COMMAND_START`). New `windows/tests/kevo-routine-trigger.test.ts` (3 tests; 2 fail before the
  fix). `tsc --noEmit` 0 errors, `npm test` 1510 pass / 0 fail (before: 1507), `vite build` OK.
  The volume-modifier half of #362 already had 5 split/voice tests; no gap found, nothing added.
  No queue item taken (no test work in Queued).
- Grok (Fixer) Dec 10 — dice dedupe Done (Kelvin approved). `kevo-fun.ts` is the one dice
  implementation. Removed `DiceRollResult`, `isDiceRollRequest`, `parseDiceRollRequest` and the
  second `rollDice` from `kevo-randomizer.ts`, and the later dispatcher branch in
  `jarvis-voice-agent.ts` that used them. The `roll_dice` model tool in `kevo-actions.ts` now
  calls `kevo-fun.rollDice` (same `data` shape; reply wording now "You rolled …").
  `tests/kevo-dice.test.ts` now covers kevo-fun parsing and the production dispatcher.
  Typecheck 0 errors, `npm test` 1507 pass / 0 fail, `vite build` OK.
  Kelvin confirmed the 20 limit (Dec 10): restored. `kevo-fun.parseDiceRequest` now accepts up to
  20 dice, so "roll 15d6" and "roll 20 dice" roll by voice again. More than 20 dice (e.g. "roll 21
  dice", "roll 50 dice") is still REJECTED, not capped, and falls through to the AI, as does
  "roll a d1" (the old clamp to 2 sides was not restored: a 1-sided die is invalid, and
  kevo-fun.test.ts asserts it is rejected). "roll twenty dice" (spelled-out number) is also not
  recognised (since fixed, below). Test: tests/kevo-dice.test.ts. npm test 1525 pass / 0 fail.
  Spelled-out counts (Kelvin approved, Dec 10): the `kevo-fun` dice parser now recognises "eleven"
  through "twenty" (e.g. "roll twenty dice", "roll fifteen dice", "throw twelve dice", "roll eleven
  d6"). Spelled-out counts above twenty ("twenty-one", "twenty one", "fifty") are not parsed and
  fall through to the AI. npm test 1527 pass / 0 fail.
- Grok (Competitor Watch features) Dec 10 — three voice capabilities from Proposed, built on staging (not merged):
  1. Jump inside the playing track by voice ("skip ahead 30 seconds", "go back 10 seconds", "start this song over") — new seekRelative/seekToStart on context, tests in kevo-seek-track.test.ts.
  2. "Save this song" / "add this song to Chill" acts on the currently playing track (default playlist "Saved by Kevo") — tests in kevo-save-this-song.test.ts.
  3. "Snooze ten minutes" / "snooze 5 minutes" for the next reminder — new snoozeNextReminder on context, tests in kevo-snooze-reminder.test.ts.
  All wired in jarvis-voice-agent.ts, npm test 1507 pass / 0 fail. UNVERIFIED on real desktop audio and reminder store.

- Grok (Bug Fix) Dec 10 — PR #363 CodeQL failed on 1 high alert, `js/incomplete-url-substring-sanitization`
  at `windows/tests/settings-feedback-links.test.ts:29` (`hrefs.includes('https://ko-fi.com/…')`). The
  test now parses the URLs and asserts the ko-fi.com path is exactly `/alwaysnforever1` (aa3dab66; test
  only, no app change). Still catches a wrong link (changing it in `settings/main.ts` fails 1 of 4).
  `tsc --noEmit` 0 errors, `npm test` 1497 pass / 0 fail; CodeQL on aa3dab66: alert #84 fixed, 0 open.
- Grok (Bug Fix) Dec 10 — staging PR #363 was CONFLICTING with main after #362 merged (CHANGELOG.md
  Unreleased entries and the In flight list in this file). Merged main into `integration/grok-kevo`
  (af80d604, no force-push): CHANGELOG keeps both sides' entries; In flight drops the stale held
  music item (Done below) and #354/#356 (merged). No code conflicts. On af80d604: `tsc --noEmit`
  0 errors, `npm test` 1497 pass / 0 fail, `vite build` OK; GitHub then reported #363 MERGEABLE.
  No new test: a conflict fix changes no behaviour; main's new `kevo-routines.test.ts` and
  staging's `music-stream-cache-expiry.test.ts` both run and pass on the merged tree.
- Grok (Test Writer) Dec 10 — music follow-ups from the Dec 7 diagnosis, held since Dec 9, are
  pushed now that staging is green (`npm test` on staging a611e8ae: 1471 pass / 0 fail). An expired
  signed stream URL (`expire=`) is dropped on reload and never returned by `getCachedStreamTrack`, so
  the track resolves again; the 500-record stream cache keeps the newest records and drops
  search-only results first. `windows/tests/music-stream-cache-expiry.test.ts` (7 tests, 6 fail
  before the fix). UNVERIFIED: real desktop playback of a re-resolved YouTube track after expiry.
- Grok (Test Writer) Dec 10 — tests for the merged Feedback & support section (1d542e66, #358), and
  one bug fixed: its three links were `target="_blank"` anchors, which without a Tauri shell/opener
  plugin open inside a bare app window (Windows) or do nothing (Linux). They now go through
  `Bridge.openUrl` like every other external link. New `windows/tests/settings-feedback-links.test.ts`
  (4 tests; the routing test fails before the fix). After both commits: `npm test` 1482 pass /
  0 fail, `tsc --noEmit` 0 errors, `vite build` OK. UNVERIFIED: clicking the links on a real
  Windows desktop.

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

## Needs attention (Grok Gap Recovery, Dec 10 PM, 2026)

- UNVERIFIED on a real desktop (87fdb5a8): seeking by voice in a playing local file and a streamed
  track (`audio.readyState` must be set; a live radio stream has no length, so "skip ahead" moves
  forward without an end check), and "snooze ten minutes" right after a reminder fires through the
  native schedule store (the Rust snooze command was never called from a running app here).
- Behaviour choice for Kevo/Kelvin to confirm: "snooze" acts on a reminder that fired in the last
  30 minutes first, otherwise moves the next upcoming reminder to N minutes from now (the native
  command's rule: from now, not from its old time).
- "Save this song" passes only the title to `addTrackToPlaylist`, which matches by title (then
  searches streaming); two library songs with the same title could save the wrong one. Not changed.
- Stranded `grok/*` branches: no new branches since Dec 2; the Dec 9/10 notes below still hold.


- Behaviour change for Kevo to confirm (f7a30f8d): a routine name of four or more words ("run my
  long sunday morning stretch routine") or one starting with a command word ("run my play routine")
  is no longer treated as a routine; it goes to the other commands or the AI. The Rust presets are
  all three words or fewer.
- Queued items 2–4 (audible playback, DeepSeek download on Windows, cloud release workflow) still
  need a real desktop with audio, a Windows PC and Kelvin's paste: not done, UNVERIFIED. The
  feedback + tip jar item has landed (#358) but is still under Queued.
- UNVERIFIED: routines by voice on a real desktop (the Rust `kevo_resolve_routine` plan was never
  called from a running app in this run; tests use a stub resolver).

## Needs attention (Grok Bug Fix, Dec 10, 2026)

- Android packages / Android emulator smoke `build` failed on #363 (27caa0b6, runs 48606057481 and
  48606057539) with HTTP 429 Too Many Requests from repo.maven.apache.org while resolving the Gradle
  classpath (kotlin-stdlib 2.2.10, httpmime, commons-io) — rate limiting, not code. The Dec 10
  "flaky" Android failure on #358 is the same resolve step. If it keeps happening, a Gradle
  dependency cache in the workflow would fix it, but workflows are human-only: Kelvin/Kevo decide.
  On aa3dab66 Android packages passed. UNVERIFIED at time of writing: the full Linux/Windows/CI/
  emulator runs on aa3dab66 were still in progress; check #363 before merging.

## Needs attention (Grok Test Writer, Dec 10, 2026)

- The Queued "In-app feedback + tip jar" item has landed on main (1d542e66, #358) but is still
  listed under Queued. Its email fallback is only a hint ("Email the address on the Ko-fi page");
  there is no email address or mailto link in the app. UNVERIFIED that the Ko-fi page shows an
  email address. Kelvin to decide whether that is enough or a real address/mailto is wanted.
- Remaining Queued items (audible playback, DeepSeek download on Windows, cloud release workflow)
  still need a real desktop with audio, a Windows PC, and Kelvin's paste: not done by the Test
  Writer, UNVERIFIED.
- Note: staging `integration/grok-kevo` was force-updated to main a611e8ae between runs (previous
  tip dc909a54); the Test Writer's local branch was reset to it, nothing of ours was lost (the
  dc909a54 commits are on main under new hashes).

## Needs attention (Grok Test Writer, Dec 9, 2026)

- RESOLVED Dec 9 by Grok (Fixer): the broken-staging item (1320 pass / 119 fail, 10 type
  errors) is fixed, see Done recently. Staging is green locally, so the Test Writer's HELD
  music-follow-ups patch can go on the next run. UNVERIFIED: GitHub CI on the new staging
  head; check PR #358 checks. Update Dec 10: the held patch is pushed (see Done recently).
- Needs a human look (Grok Fixer, Dec 9): commit abe2ab8b also changed
  `windows/src-tauri/tauri.conf.json`, adding `https://api.ipify.org` to `csp` and `devCsp`
  connect-src and rewriting the copyright `©` as `\u00a9` (same value). Kevo should confirm the
  CSP widening is wanted before merge.
- RESOLVED Dec 10 by Grok (Fixer): duplicate dice code removed, see Done recently.
- Queued items 1–3 (audible playback, DeepSeek download on Windows, cloud release workflow)
  cannot be done by an agent on the Linux box: UNVERIFIED, need a real desktop with audio,
  a Windows PC, and Kelvin's paste respectively.
- Staging commit db2cf262 (unplugged-monitor window) only adds a comment to `island.rs` and
  changes no behaviour, yet the dot's approved "keep the window reachable" task was taken off
  Queued as done. It is not done; Kelvin/the dot should re-queue it.

## Needs attention (Grok Gap Recovery, Dec 10, 2026)

- Re-checked the three stranded `grok/*` candidates listed below against main a611e8ae; nothing was
  rebuilt here this run (the run built a Proposed item in AnFBooks instead):
  - `grok/kevo-briefing-recs-shopping-plus`: now fully superseded. Shopping multi-add is on main via
    #358; local similar tracks = `kevo-recommend.ts` + `kevo-artist-radio.ts` (#349); a daily briefing
    exists (`jarvis-command-desk.ts` "Morning briefing", `getDailyBriefingSchedule`).
  - `grok/kevo-focus-dj-context-2026-12`: focus sessions = `kevo-pomodoro.ts`, mood DJ = `kevo-dj.ts`
    (already says it is the rebuild of this family). Only the "what am I working on" context snapshot is
    missing, and it needs a workspace-state source (open view and documents) that the voice dispatcher
    does not have; the old branch never wired one either. UNVERIFIED that it is wanted.
  - `grok/rust-vault-callout-blocks`: heading outline (`document-outline.ts`), checklist tasks across
    drafts (dashboard "Tasks across your drafts") and hashtags (`extract_vault_tags`) already exist.
    Still missing: stub-note detector, word-count goal, multi-term vault search, plain-text previews,
    code-block / open-question / external-link extraction. These would be Rust + IPC commands with no
    screen that calls them (like `fetchVaultTags` today), so not rebuilt. Kevo/Kelvin: say which, if
    any, are wanted and where they should show up.
- PR #358 merged Dec 10 00:03 PT (merge a611e8ae). Its checks were green except one "Android packages"
  `build` job (run 48493201952), which failed at Gradle dependency resolution (could not resolve
  `org.jetbrains.kotlin:kotlin-stdlib:2.2.10` for AGP 9.2.1), before any code compiled; other Android
  `build` runs on the PR passed. Looks like a flaky download, UNVERIFIED; re-run it if it repeats.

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
## Proposed by Grok research Dec 10

- Voice multi-action chaining for music and reminders inspired by Siri App Intents and Alexa skill connections: e.g. 'play my focus playlist then set a 25-minute timer'. Check if already partially done.
- Local Spotify-like queue management by voice using existing player: add next, clear queue, show queue. Research Spotify Player API for ideas, implement with free local APIs.
- Wake word personalization or multiple hotwords like OVOS, for Kevo.




## Research notes by Grok Dec 10

Researched Siri, Google Assistant/Gemini, Alexa+, Copilot, Mycroft/OVOS via public docs and articles (e.g. Siri AI multi-app, Alexa+ routines, Spotify-like queue ideas). REA install failed on Node 20 (needs 22+). Queued items require real desktop/Windows/Kelvin. Proposed features remain for next runs: voice queue show/clear/add, multi-action, wake words. No new code this run as queue was not agent-buildable without hardware.


