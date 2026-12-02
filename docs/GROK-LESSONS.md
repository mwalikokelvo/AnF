# Grok lessons — recurring defects in bot PRs

Read this before any task in this repo. It is the memory of what past
Grok (and other bot) PRs got wrong, with the concrete fix each time. The
landing checklist in `AGENTS.md` §8 is the short version; this file is why
each box exists. If you hit a new recurring defect, add it here with the
PR number and the fix — do not just fix your own PR and move on.

## The pattern

Grok PRs arrive about once every 2 days, in bursts. The usual shape is a
small additive "Ponytail" module plus one isolated test that passes on its
own — and the module is never wired into the production path, uses the
wrong runner, the wrong data shape, or the wrong toolchain. Codex then
flags it as a P1, and no fix pass follows. Fixing in place, one PR at a
time, is the only thing that has worked.

## AnF #310 — Kevo weather / news / recommendations (merged 2026-12-02)

Branch `grok/kevo-weather-news-recs-20261201`. What broke, and the fix:

- **Test imported vitest, which is not installed.** `windows/package.json`
  has no vitest and no lockfile entry, so the `gates` check failed and the
  `kevo-test` job was skipped. Fix: rewrote the test to the repo's
  `node:test` + `node:assert/strict` conventions.
- **Modules not wired in.** The new weather/news/recommendation modules
  were never called from the voice dispatcher. Fix: wired them into
  `jarvis-voice-agent.ts` / `kevo-actions.ts`, with the Music Hub library
  threaded through `jarvis-command-desk.ts` → `main.ts`. A duplicate
  `kevo-weather.ts` was deleted because the dispatcher already had a full
  Open-Meteo weather implementation — check for an existing implementation
  first.
- **BBC feed not in the Tauri CSP.** Fix: added
  `https://feeds.bbci.co.uk` to `connect-src` in both `csp` and `devCsp`
  in `tauri.conf.json`.
- **Fetch with no timeout.** Fix: `fetchHeadlines` now uses the shared
  `onlineGet` 8-second timeout.
- **RSS parsing read headlines from the wrong place** and entities were
  decoded twice (a CodeQL finding). Fix: read headlines from inside each
  `<item>` and decode entities in a single pass.
- **Recommend trigger too broad.** Bare "recommend" matched anything and
  an empty album scored as a match. Fix: narrowed to music requests only.

## AnFBooks #28 — voice style helpers (merged by the owner 2026-12-02)

Branch `grok/library-style-voice-20261201`. What broke, and the fix:

- **Wrong data shape.** `timeLeftEstimate` read `book.progress.pages`
  while real books store `book.pages`. Fix: read `book.pages` first,
  then legacy `book.progress.pages`, fall back to 300 only when no count
  exists.
- **Not wired into the shipped app.** The helpers live in their own
  module, referenced only by their own test; production `app.js` already
  has `whatWasIReading()` / `estimatedTimeLeft()` with different
  signatures. The owner merged the helpers as unshipped scaffolding on
  2026-12-02; wiring them into `app.js` is a separate redesign decision
  for the owner, not a defect to re-fix here.
- **Duplicate changelog section.** The PR added a second
  `## Unreleased` section. Fix: removed it; exactly one remains.
- **Hint named a control that does not exist.** The night-mode hint told
  users to use a "larger text" command. Fix: it now names the real
  controls (Theme → Dark slate, Text size).

## AnF #303 / AnFBooks #27 — CI + release drafter (still open, red)

Branch `grok/ci-release-pipeline` in both repos. What broke:

- **Wrong Rust action**: `dtolnay/rust-action@stable` instead of
  `dtolnay/rust-toolchain`. The prepared fix in
  `~/workspace/ci-release-fixes/` (not in this repo) uses rust-toolchain.
- **Clippy run from the repo root** instead of the crate / app directory.
- **Release-drafter config errors**: unsupported `tagPattern` and
  `$PREV_TAG`; the fixed config uses `tag-template: 'v$RESOLVED_VERSION'`
  and `$PREVIOUS_TAG...v$RESOLVED_VERSION`. (Fixed on the branches
  already: AnF commit `dbab75a8`, AnFBooks commit `adf90d07`.)
- **Repo-specific CI gaps** in the prepared files: AnF's Ubuntu package
  list and bundle-resource prep; AnFBooks' Node 22, npm cache path,
  Python prep step, Windows-only SpeechBridge compile, and the
  release-draft collision (delete only a draft with the same tag before
  `gh release create`).
- **Workflow files are blocked, not forgotten.** Writing anything under
  `.github/workflows/` returns 403 until the owner grants the Muse
  GitHub App the `workflows` permission (last retry 2026-12-01 20:18
  CST). Do not retry the write; do not work around it. The prepared
  files stay in `~/workspace/ci-release-fixes/` until the permission
  lands. Release Drafter v6 pins to commit
  `6a93d829887aa2e0748befe2e808c66c0ec6e4c7` (v6.4.0).

## Rules that follow from the above

- One PR at a time, open as a draft until green; never merge your own PR.
- Run the repo's own verification before opening the PR and paste the
  result in it — a PR with no verification run stays a draft.
- A review comment never triggers an automatic commit, and bots never
  answer bots.
