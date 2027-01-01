# AnF — the one rulebook for every assistant

Every developer and AI assistant (Claude Code, Codex, Antigravity, Gemini CLI, Cursor, Jules, Copilot, Hermes, DeepSeek, Grok, OpenCode, Aider) follows this file. `CLAUDE.md`, `GEMINI.md` and `.github/copilot-instructions.md` point here. Owner's engineering handoff of 17 Nov 2026 is folded in.

## Claim = proof

CLAIM = PROOF (user, Dec 22, 2026): no 'built/queued/merged/released/done' claim without checking the canonical source (this repo / canonical spine / filesystem) in the same breath. Never declare work missing from one unchecked location. One canonical folder per system; diverged duplicates are detected and unified, never written to in parallel. The user never follows up agent claims; agents audit their own and report false ones plainly.

## Naming and updates (owner, Dec 31, 2026)

- No owner/assistant name traces or allusions in shared surfaces (code, docs, filenames, branches, PRs, commits, artifacts). Signature is **AnF** only; the person is "the owner". Enforced by `scripts/check-name-scrub.mjs` in CI; its named functional exceptions (account username in URLs/CODEOWNERS, stable sync namespace, persisted storage keys and on-device data paths, hosted model folder, dual-read route aliases, temperature-unit dictionary use) are the only places a trace may remain, because renaming those breaks data, installs or downloads. Signing identity and git history are never rewritten.
- Updates: auto-check on app start **and** close, manual **Check for updates** click in Settings, popup with **Download now / Remind me later / Skip version** (remind/skip persisted), one-click in-app download with progress (never reroute to an external site to fetch the update), install-over preserving data. Contract: `docs/UPDATE-CONTRACT.md`.

## 1. Start here

- Read `HANDOFF.md`, `docs/BUILDER-RUNBOOK.md`, `docs/BUILDUP-STATUS.md` and `docs/GROK-LESSONS.md` before any task; append your result to `HANDOFF.md` when done.
- Check what others already did: continuation checkpoints in `continuations/` and recent branch heads (`claude/*`, `codex/*`, `integration/*`) on `origin`. Verify their tests and build forward from that state. Never discard or overwrite another assistant's working code. For Grok/AnF work, check `integration/staging` first — see §10.
- AnF: read `docs/ANF-PLAN.md`, `docs/ANF-MAP.md` and `docs/anf-autopilot/TEAM.md` first. Take only an issue assigned to you or an unclaimed `team:any` one. One brief step per pull request; nothing the brief does not name.

## 2. Where things are

- `windows/` — Tauri v2 app for Windows and Linux: Rust in `src-tauri/`, TypeScript/Vite in `src/`, the `coucou-hook` relay in `hook/`. Shared design: `windows/src/workspace/anf-design.css`. `windows/README.md` lists what differs from the Mac.
- `android/` — Android workspace. `crates/anf-vault/` — shared vault domain crate (pure Rust).
- `NotchBuddy/` — upstream macOS Coucou companion (Swift 6, SwiftUI + AppKit; XcodeGen `project.yml`, never edit the `.xcodeproj` by hand). Mochi, the notch character, is drawn in code (`Canvas` + `TimelineView`), no Rive/Lottie/images.
- `NotchBuddy/Sources/App/PillCatalog.swift` — single source of truth for every pill (ID, colour, category, subtitle).
- `docs/SPEC.md`, `docs/INTEGRATIONS.md` (French) — behaviour and integrations. `design/prototype/notch-buddy.html`, `design/captures/` — references for new work only.
- Visible branding is AnF; legacy identifiers and storage/cryptographic names (`coucou.db`, "Coucou SQLCipher vault", bundle id `fr.louisraille.NotchBuddy`) stay stable so updates keep working.

## 3. Branches and merging

- **`main` is locked** (owner, 16 Nov 2026): never push to it, never force-push. Branch, open a pull request, merge only with green checks and a review by an assistant that did not write it. Never merge your own pull request, except the AnF autopilot under `docs/anf-autopilot/AUTOPILOT.md`.
- Branch prefixes: `claude/`, `codex/`, `hermes/`, `agy/` (Antigravity/Gemini), `cursor/` or `grok/`, `copilot/`, `jules/`, `integration/`.
- Grok/AnF additions land on `integration/staging` (see §10), never as a pull request from a `grok/` feature branch.
- Commit working increments with passing tests and push before you run out of quota; write what is left in `HANDOFF.md`.
- Do not run `cargo build` or `npm run pack` while another assistant's build runs on the same machine: target folders lock.

## 4. Who works where

| Assistant | Prefix | Good for | Hard limit |
|---|---|---|---|
| Hermes (free, local) | `hermes/` | Docs, test scaffolds, simplification scripts, crate-level `cargo check` | Never a full workspace build on the 8 GB PC |
| Antigravity / Gemini | `agy/` | UI components (AnF float HUD), fixtures, artifact checks | One Rust build on the PC at a time |
| Claude Code | `claude/` | Plans, Rust lifetimes, SQLCipher migrations, UniFFI boundaries, reviews, AnF autopilot | Hand pre-PR checks to `.claude/agents/verifier.md` |
| Cursor / Grok (cloud) | `cursor/`, `grok/` | Large refactors, full Linux test and benchmark runs | 2 tries per failure |
| Codex (cloud) | `codex/` | Rust, CI, packaging; reviews every pull request | Never merges its own |
| Jules (cloud) | `jules/` | TypeScript, UI, tests, phrase list, scripts | AnF board issues only |
| Copilot (GitHub) | `copilot/` | Bounded fixes from `.github/ISSUE_TEMPLATE/copilot-task.md` | No open-ended features: named files and a test command |

- **Two strikes**: if a build, test or speed check fails twice on the same thing, stop, leave the branch and write down what failed instead of retrying.
- **Reviews**: Copilot may do a first pass automatically; `@claude` reviews only when mentioned. A review comment never triggers an automatic commit, and bots never answer bots (workflows filter `!endsWith(github.actor, '[bot]')`).

## 5. Engineering rules

1. **Ponytail**: the smallest complete change. Reuse existing components, helpers and CSS classes first. No speculative abstractions, wrappers or "for later" features. Never skip security, edge cases, tests or stated requirements.
2. **Dependencies**: no new C or native libraries that break Linux CI, `windows.yml` or Android builds. Rust networking uses `rustls` (`reqwest` with `rustls-tls`; never `native-tls`). The vault stays on SQLCipher (AES-256) via `rusqlite`'s `bundled-sqlcipher-vendored-openssl`, which compiles its crypto from source on every target; do not change the cipher or key format, which would strand existing vaults.
3. **No telemetry**: no analytics or tracking SDKs, no silent callbacks. Network calls only to services the owner configured. Spotify Connect is banned; music uses open providers (Audius, Subsonic/Navidrome, Internet Archive) and the embedded Spotube integration as built.
4. **Push, not polling**: no `setInterval`, `requestAnimationFrame` state loops or `tokio::time::sleep` loops to watch backend, audio or sync state. Use Tauri events (`app.emit` / `listen`), Tauri Channels for streaming audio and transcription, or file/SQLite write hooks. Animation frames are fine for drawing, not for checking state. 0 % CPU when the island or HUD is hidden.
5. **Replace in place**: no `*_v2` copies, compatibility shims or `#[allow(dead_code)]` kept "for later". Fix broken code where it is, update every caller in the same commit, delete what is unused. `crates/anf-vault` must pass `cargo clippy --all-targets -- -D warnings` (CI checks it); new Rust in `windows/src-tauri` must add no clippy warnings.
6. **Stable contracts**: never rename a pill ID (Keychain, UserDefaults, hook routing). Keep the bundle identifier.
7. **Shipped views stay as they are**: never restyle pills, cards, Settings or chat unless the owner asks. New views follow the existing style.
8. **Secrets** live in the OS credential store (Keychain / Windows Credential Manager), never on disk or in git. Never commit personal voice recordings beyond the pack the owner approved, signing keys or backups.
9. **Never block an agent**: if the app does not answer, the hook exits at once. Never overwrite `~/.claude/settings.json` (dated backup, merge, show the diff, write after the owner confirms). Never send an email or approve a Claude Code or Codex permission without an explicit click.
10. **Typed first, computer use when granted**: AnF prefers deterministic typed actions (Rust commands: vault search, notes, audio studio, P2P) where they exist — faster and provable. User-granted computer use is allowed (owner, Dec 24/26 2026: AnF accesses anything the user grants; privacy caution must not shrink features): clicking/typing/navigating through the OS accessibility tree or input injection, under guardrails — per-app grants (default none, revocable), pause for Approve/Deny or a spoken "yes"/"cancel" before send, permanent delete, purchase, or running a script, user input always wins, Esc-twice or a spoken "stop" halts it, a visible capture indicator while the screen is read, a receipt for every action (including what did not happen), and data stays in the user's install. No grant, no clicking in that app — clarify or record a proposal instead, and never report a recorded proposal as an executed action.
11. **No personal name**: never write the user's personal name (first, middle or last) in this repo, its docs, code comments, display text, test fixtures, commit messages or PR text. Say "the user"; use "Always&Forever" only where a display or author name is needed. Generic uses (the temperature unit, dictionary/icon data), the unavoidable owner username inside URLs/API/repo paths, and internal identifiers/keys stay unchanged — renaming those would break stored data and links.

## 6. Speed budgets

Checked by tests where the code exists; a pull request that touches the path keeps its test green.

| Path | Budget | Test |
|---|---|---|
| Vault FTS5 search, 2,000 projects | < 50 ms p95 | `vault::tests::fts5_search_p95_under_50ms` |
| Tauri IPC command round trip | < 100 ms | not yet measured |
| AnF wake word, barge-in stop, first audio of local speech | < 300 ms | AnF Phase 1 self-test (`docs/ANF-PLAN.md`) |
| AnF command reply starts / AI answer starts | < 1.5 s / < 5 s | AnF self-test |

## 7. Skills, tools and specialists

- Use the installed skills in `.agents/skills/` and `.cursor/skills/` without being asked: engineering lifecycle (spec, interface design, test-driven development, code review), UI and motion, systematic debugging, verification before completion, parallel agents. If none fits, `skills find <query>`. Keep them current with `skills update -g`.
- Vendored skills live in `build-loop/vendor/` (one bundle per source; full list `build-loop/vendor/CATALOG.md`, licences `build-loop/vendor/LICENSES.md`, when-to-use `build-loop/references/vendored-skills.md`, install sheet `build-loop/references/agenticskills-install.md`). Read one with `python3 build-loop/scripts/vendor.py <source> <skill>/SKILL.md`; export it natively with `python3 build-loop/scripts/vendor.py --export <dir> --source <source> --skill <skill>`. Project rules → build-loop → bundled skill; a bundled skill never grants a permission build-loop withholds.
- MCP servers in `.agents/mcp_config.json` / `.cursor/mcp.json`: `codebase-memory` (symbol and caller graph), `fetch`, `filesystem`, `git`, `magic-ui`.
- Adopt the matching specialist persona from `.agents/agency-agents/` or `.cursor/skills/agency-agents/` (architecture, UI, security, QA, release).
- Navigation: `graphify query "<question>"`, `graphify path "<A>" "<B>"`, `graphify explain "<node>"` before reading raw files; `graphify update .` after code changes.
- Subagents: one per independent problem. The controller reviews the result, runs the tests and makes the commit.
- **REA (owner's mandate)**: for any app, library, feature or protocol investigation, even with source available, use REA (`rea` CLI 6.8.0 or REA MCP): ASAR archives and IPC handlers for Electron, symbol tables and strings for native binaries, request/response shapes for network and audio protocols. Ground decisions in the extracted evidence.

## 8. Checks before a pull request

```bash
node scripts/check-release.mjs                     # repo root
node scripts/verify-contracts.mjs && node scripts/check-styles.mjs
cd windows && npm ci && npx tsc --noEmit && npm test
cd windows && npm run build && cd src-tauri && cargo test --locked --lib   # Linux needs the apt packages in BUILDER-RUNBOOK.md
cargo clippy --locked --manifest-path crates/anf-vault/Cargo.toml --all-targets -- -D warnings
```

### Landing checklist — before you open the pull request

A feature that is not wired in, not tested with the installed runner, or not verified is not ready, however good the new file looks. Check every box; open as a draft until all of them are green. The recurring failures behind each box are in `docs/GROK-LESSONS.md`.

1. **Wired in**: new code is called from the production path (voice dispatcher, command palette, or the app entry), not only from its own test. Search for the new symbol outside its own file.
2. **Existing implementation first**: check whether the feature already exists (`graphify query`, grep the dispatcher) and build on it instead of adding a second one.
3. **Installed test runner only**: tests use the runner already in `windows/package.json` (`node:test`); never import a runner that is not installed.
4. **Real data shapes**: read the production type or a real record first; never invent a field.
5. **CSP**: a new external host goes in `connect-src` in `tauri.conf.json` (`csp` and `devCsp`) before the PR opens.
6. **Timeouts**: every network fetch has a timeout (use the shared `onlineGet`).
7. **Verification run**: run the checks above (or hand them to the `verifier` agent) and paste the result in the PR. A PR with no verification run stays a draft.
8. **Changelog**: one entry under the existing `## Unreleased` section; never add a second one.
9. **One PR at a time**: one brief, one branch, one PR. Never merge your own PR. Grok/AnF additions are the exception: they accumulate on `integration/staging` (see §10) and the staging pull request is opened automatically when it is big enough.

Claude Code hands these to the `verifier` agent; the controller then runs `graphify update .` (it writes files, so the verifier never does). A change under `NotchBuddy/` also needs the `macos-review.yml` workflow dispatched for the branch, since Linux cannot build Swift. Say exactly what was tested: "compiled", "automated tests", "browser fixture", "audio test" and "installed on the PC" are different claims. `#[cfg(windows)]` code is compiled only by the GitHub `Windows` workflow.

## 9. Delivery

- Complete authorized build and verification work without asking again for confirmation; when outside access blocks it, name the exact missing dependency.
- Release reports lead with working download links and correct platform/version labels. A review build is not a verified release.
- Once a newer build is installed and runs, clear the older build's files from the owner's devices (`docs/BUILDER-RUNBOOK.md`, "Clearing superseded builds"). Keep the newest build, the source checkout, user data backups and signing keys.
- After a release, report it back to the primary AnF conversation.

## 10. Grok/AnF staging branch

Grok and AnF additions arrive as small drips (one voice helper, one weather module, one news feed). Each drip used to open its own pull request, and most of them landed unwired, untested with the installed runner, or with the wrong data shape. Instead, they now collect in one place and become one pull request when they are big enough.

- **The one place is `integration/staging`**, a long-lived branch off `main`. It is the only place Grok/AnF additions go.
- **Check staging first.** Before starting Grok/AnF work, read what is already on `integration/staging` (and `docs/GROK-LESSONS.md`). If the feature, or a version of it, is already there, build on it — never add a second copy.
- **One Ponytail commit per addition**, wired into the production path (voice dispatcher, command palette, or the app entry — `jarvis-voice-agent.ts` / `anf-actions.ts` for AnF work) and passing the §8 landing checklist, including the installed test runner (`node:test`) and real data shapes. A commit that is not wired in does not go on staging. Grok's standing instruction to add at least three features per run still applies — as three separate Ponytail commits on staging, each wired in and passing §8, not as one unwired bundle.
- **Never open a pull request from a `grok/` feature branch**, and never push to `main`. Small `grok/` branches are for working out an idea only; the finished commit is cherry-picked or rebased onto `integration/staging`.
- **The pull request opens automatically.** `.github/workflows/staging-auto-pr.yml` runs daily and on every push to `integration/staging`. When staging is big enough — 5 or more commits ahead of `main`, or 400 or more added lines, or the oldest unmerged commit is 7 or more days old, whichever comes first — it opens a **draft** pull request from staging to `main`. If a staging pull request is already open, it does nothing. It never merges anything: the draft stays a draft until the checks are green and an assistant that did not write it reviews it (§3).
- **After the staging pull request merges, staging starts again.** The merged staging branch is deleted and recreated from the new `main` (same name, `integration/staging`), so the next cycle collects from a clean base. If staging conflicts with `main`, rebase staging onto `main`; never force-push `main`, and never merge `main` into staging just to quiet a conflict without checking the result still passes §8.

## 11. Parallel-work checklist

When several agents work at once, the orchestrator runs this checklist before any fan-out:

- **Approve the breakdown first**: the task split is approved (by the orchestrator or the owner) before agents fan out. No agent starts work off an unapproved split.
- **One worktree / branch per task**: each agent gets its own worktree and branch; never two agents on the same branch.
- **One owner for shared files**: no two agents edit the same files at the same time. If two tasks touch the same file, the orchestrator assigns one owner and sequences the other task after it.
- **Sequence dependencies**: tasks that depend on each other's output run in order, not in parallel.
- **Verify the combined result**: the verifier checks the merged work, not just each branch alone. Merges still go one at a time, with green checks (§3).
- **Worktrees do not isolate everything**: a fresh worktree shares the machine's ports and databases — give each worktree its own port, database and environment — and a fresh worktree has no `.env`; check before running anything that needs one.

## 12. Skillify PR loop

After each merged pull request, the lesson goes back into the shared skill layer instead of dying in the PR:

- **The agent that did the work proposes the patch**: review the merged branch and the verifier feedback, and propose a patch to `build-loop` (or the relevant sub-skill) capturing the verifier's corrections and edge cases.
- **Promote only what helps another agent**: a correction goes into the shared skill only if it would help a *different* agent too. Model-specific quirks stay out — they would hobble the others.
- **Review before shipping**: the patch is reviewed before the updater ships it to the other repo and the other agents.
- Adapted prompt: "Review this merged branch and the verifier feedback, and propose a patch to build-loop capturing the corrections and edge cases."

## 13. Separate identities, narrow agents

- **One repo / task / branch per agent**: an agent gets one job, on one branch, in one repo — with only the context and tools that job needs. Strip the rest; extra context and tools make an agent less capable, not more.
- **Differentiate by task and branch, not by bespoke instructions**: do not give each agent its own private instructions or config. The skill layer — `build-loop` plus project skills plus borrowed skills — stays identical and shared across agents, so a lesson learned by one agent helps the others.

## 14. Skills are human-grounded, agent-drafted, proof-gated (user, 17 Dec 2026)

- **No skill from nothing.** Evidence: SkillsBench (arXiv:2602.12670) — curated skills +16.2pp, skills an agent wrote cold before the task -1.3pp, and even curated skills made 16 of 84 tasks worse. That refutes cold self-authoring, not drafting from real evidence, so the rule is not "a human types it" and not "a generator invents it".
- **Grounding first**: a new or substantially revised skill starts from the user's outcome and real examples (section 16), real corrections or failed traces (`sourceCaseIds`, never held-out cases), or a pinned human source. Generic scaffolds and generic generated skills do not ship.
- **An agent may draft from that grounding** — by hand or with a format tool such as Skill Creator; the tool is a formatter, never the source of the content. Exact wording that must not drift (safety, coordination, merge discipline) stays hand-written.
- **Proof gates before it counts**: `authorKind` recorded (authorship is never a pass — human, agent and vendored skills run the same frozen cases), eval on held-out cases where cases exist, independent review, green CI, and the user's batched tap on the exact text for skill/lesson promotion through the self-improvement gate (`docs/EVAL-GATED-SELF-IMPROVEMENT.md`). No approval drip; batch it.
- **Ship everywhere, once proven**: the proven portable `SKILL.md` is committed via the manifest / updater so every partner consumes the same artefact. Borrowed skills still pass section 15.

## 15. Borrowed-skills vetting discipline

- **Vet before installing**: every borrowed skill is checked by a partner agent first — read the `SKILL.md` *and* any bundled scripts, since skills can run code. Check for conflicts with `build-loop`, not just for malice (two skills giving contradictory branch / PR instructions is a real failure).
- **Pin the version**: record the commit or version vetted; install through the manifest / updater, never ad-hoc per agent.
- **Install only what a repeated task needs**: never bulk-install all 201 curated skills — unused skills are clutter and multiply the chance of conflicting instructions. Add a one-line project adaptation (e.g. this repo's Tauri / Python constraints) rather than using a borrowed skill verbatim.

## 16. Prompt Pyramid — the forever gate (owner, 13 Dec 2026)

Every task, study, build, queue item and pull request passes through the Prompt
Pyramid before work starts, and its PR shows the result. This is permanent, not
a one-round style preference. It applies prospectively: it adds no criterion to
the 0.1.67 first-run/release gate, reopens nothing already passed, and never
triggers a release by itself.

1. **Outcome first**: name the finished thing / user-visible result, not a list
   of steps. Steps are the builder's to choose.
2. **Pass / fail**: observable acceptance — what proves it works, what would
   fail it, and the non-goals/boundaries. "Done" without a check is not done.
3. **Research before building**: check this repo, prior studies/queues and
   credible outside sources first; reuse what already exists. Cite the
   evidence (file, PR, link) in the brief/PR and mark anything unproven
   `UNVERIFIED` — never present a guess as a finding.
4. **Interview when unclear**: if a material ambiguity (scope, taste, money,
   release, whose decision) would change the outcome, ask the user/the decider
   before building. If he cannot be asked, state the assumption and pick the
   reversible default; do not invent his taste.
5. **Examples / taste**: where judgement matters (UI, voice, writing, feel),
   give a real example to match and, when useful, an anti-example. For purely
   mechanical work write `Examples: none — mechanical` rather than leaving it
   blank.

Proportionality: a small, clear fix needs one line each for outcome and
pass/fail and may mark research/interview/examples `none — <reason>`. Blank is
never acceptable; `none` with a reason is.

Not a substitute, ever: a massive prompt, ALL-CAPS/`IMPORTANT` pressure,
"think hard", "keep going, don't be lazy", or step-by-step micromanagement.
Length and shouting are not evidence and do not replace any layer above. A
brief or PR missing a layer (or substituting pressure for one) is returned for
a rewrite / kept as a draft — the reviewer does not merge it and the builder
does not start from it.

## Self-learning (.learn/)

- At the start of a task, read `.learn/LESSONS.md`.
- Append raw notes to `.learn/log.md`. It is append-only and is never treated as rules.
- Keep one evidence file per lesson in `.learn/evidence/`, linking the PR, commit, failing check, test or the user's words.
- Read `.learn/skills/*` only when the task needs that how-to.
- Lessons: one principle per line; hard cap of 30 lines; one in, one out.
- Every lesson links to its evidence file. Unproven lessons are marked UNVERIFIED and are never promoted to rules.
- Promotion gate: a lesson or `.learn/skills/*` skill is promoted, changed or removed only with linked evidence, on a branch via PR, with green CI and independent review. No free self-editing: never edit `.learn/LESSONS.md`, `.learn/skills/*` or this section directly on a base branch, and never treat a `log.md` note as promoted.
- Standing rules in `AGENTS.md` are human-only (the user): agents do not add, change or remove them on their own initiative; a user-directed change still goes through branch/PR, green CI and independent review.
- `.learn/LESSONS.md` and `.learn/skills/*` never override `AGENTS.md`; on conflict `AGENTS.md` wins and the lesson/skill is returned for a gated fix or removal.
- Every promotion or removal of a lesson or skill adds a dated `.learn/CHANGELOG.md` entry in the same PR, linking its evidence.
