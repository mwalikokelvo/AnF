# Project map — what exists, where, and what is deliberately not built

One index for AnF, a local-first AI desktop companion (Tauri 2 + Rust +
TypeScript, plus Android/macOS hosts), privately sideloaded, ad-free, no
public store, no spending, no cloud migration. This file does **not** replace
the documents it points to; it stops the same document being written twice
under a new name, and it records honest reasons where a generic web-app item
does not apply to a single-user local app.

Status key: **Covered** = exists in the repo · **Filled here** = the gap is
closed by a section of this file (or `.env.example`) · **N/A** = deliberately
not applicable, with the reason · **Gated** = a real remaining gap, with the
condition that should trigger it. Step 10 of the source roadmap was not
available, so it is not assessed.

## 1. Planning documents

| Item | Status | Evidence / reason |
| --- | --- | --- |
| Product requirements | Covered | `PROJECT.md` (feature inventory, milestones, interface contracts), `docs/AF-Master-Plan.md`, `docs/ANF-PLAN.md` |
| Design | Covered | `docs/SPEC.md`, `docs/notch-island.md`, `design/` (captures, prototype, animations). UI is not "done" without screenshot proof and the user's real-device judgement |
| Tech stack | Filled here | See [Tech stack](#tech-stack) below; sources of truth stay `windows/package.json`, `windows/src-tauri/Cargo.toml`, `windows/src-tauri/tauri.conf.json` |
| Tasks | Covered | `COORDINATION.md` (gated queue: proposed / queued / in flight / done), `HANDOFF.md` |
| Architecture | Covered | `ARCHITECTURE.md`, `docs/ANF-MAP.md`, `docs/PROJECT-BOUNDARIES.md` |
| Database schema | Covered | `docs/contracts/vault-v1.md` (SQLCipher tables, FTS5, limits), `docs/contracts/sync-v1.md`, `crates/anf-vault/`, fixtures in `contracts/fixtures/` |
| API documentation | Covered | `docs/INTEGRATIONS.md`, `docs/contracts/*.md`, `PROJECT.md` interface contracts. The Tauri IPC surface is the `#[tauri::command]` set in `windows/src-tauri/src/`; a generated IPC reference is only worth adding if an external client ever exists |
| User flows | Filled here | See [Core user flows](#core-user-flows) |
| Acceptance criteria | Filled here | See [Acceptance criteria](#acceptance-criteria); the release gate itself stays `docs/FIRST-RUN-READINESS.md` |
| README | Covered | `README.md`, plus `CONTRIBUTING.md`, `CHANGELOG.md` |
| `.env.example` | Filled here | `.env.example` at the root: names only, empty values, complete for Rust `env::var`/`var_os` reads in the 16 files that contain them (indirect names resolved; build scripts and other languages not catalogued). API keys never go in env files (see §7) |

### Tech stack

- **Shell:** Tauri 2 (`windows/src-tauri/`, Windows + Linux), Android host
  (`android/`), macOS notch companion; shared domain code in `shared/` and
  `crates/anf-vault/`.
- **Frontend:** TypeScript + Vite, no UI framework; views in `windows/src/`
  (`core/`, `views/`, `workspace/`, `island/`, `notch/`, `companion/`).
- **Native:** Rust — local AI (`local_ai.rs`, `ai_tiers.rs`), vault, OCR
  (`ocrs`/`rten`), speech (`anf_ears.rs`, sherpa-onnx behind a feature),
  safe fetching (`safe_fetch/`), tray/hooks/pipe.
- **Data:** SQLCipher via `rusqlite` (bundled), OS credential store via
  `keyring`, local files under the OS app-data directory. Each install starts
  empty; the user's memory/notes/vault are never bundled or shipped.
- **AI tiers:** local model first; optional bring-your-own-key cloud through
  the user's own loopback gateway (`ai_tiers.rs` pins the endpoint native-side,
  key never reaches the front end); private work never fails over to providers
  that train on prompts.
- **Constraint that shapes everything:** an 8 GB laptop with integrated
  graphics. Hardware-aware brain choice and one model at a time are features,
  not tuning details (`docs/FIRST-RUN-READINESS.md`).

### Core user flows

1. **First run:** install → setup card names the hardware-chosen brain and why
   → SHA-256-verified, resumable download → self-test (runtime, model, real
   reply, OCR) → Ready only when required checks pass. Repair re-downloads
   only the missing/corrupt piece.
2. **Ask AnF:** type or speak → local model answers on-device → only if the
   user enabled a cloud tier and the task qualifies does it escalate, with the
   tier stated honestly. The approval card is built, not yet wired to AnF
   actions (`anf_approval.rs`: no answer in 60 s means deny; its own header
   says no AnF action uses it yet, and Phase 5 verified actions must go
   through it). Its only current caller is `desk_invoke` (`desk.rs`, HUD
   approval before a desk UI invoke) — do not assume other risky actions
   are gated by it today.
3. **Workspace:** open a project → chat, writing, reading, vault search
   (FTS5) → versions kept (newest 20 per project) → encrypted `.anfpack`
   export/restore as new copies (`backup-tools.ts`).
4. **Music / media:** owned or licensed library, radio, podcasts, M3U presets,
   official-player video; fetching goes through `safe_fetch` caps and
   allowlists. No piracy automation, no bundled third-party instances.
5. **Devices together:** local-link sync per `docs/contracts/sync-v1.md`
   (revision hash, conflict copies, document paths stripped on the wire).
6. **Coding-agent island:** local hooks/pipe report agent sessions; the user
   approves or answers from the island. Nothing is sent to a cloud service.

### Acceptance criteria

A change is done when: the core journey works **including its fallback state**
(no substitute ever labelled as the requested thing); CI required checks are
green; an independent review has happened; UI work has desktop + narrow-window
screenshot proof; unknown device behaviour is marked UNVERIFIED rather than
claimed; and no secret, personal data, or the user's name entered the repo.
A release additionally needs the first-run gate proven under the user's real
laptop load and the user's explicit release tap. Performance claims need
measured traces, not estimates.

## 2. One coding workflow

| Item | Status | Evidence / reason |
| --- | --- | --- |
| Single primary tool/workflow | Covered | The tool may vary; the workflow does not: the user decides, agents work on branches, `main` is locked, PR + green required checks + independent review, one merge at a time. Rules in `AGENTS.md`, `COORDINATION.md`, `CONTRIBUTING.md`, `.github/PULL_REQUEST_TEMPLATE.md`. A holder/assigned mark never blocks work the user sends; first merged wins |

## 3. Frontend

| Item | Status | Evidence / reason |
| --- | --- | --- |
| Responsive | Covered | Narrow-window and layout probes in `scripts/app-qa/` (e.g. `narrow-window.mjs`, `music-layout.mjs`), `windows/src/core/layout.ts` |
| Components | Covered | `windows/src/views/`, `workspace/`, `island/`, `notch/`, `companion/`, `anf-float/` — small modules, no framework lock-in |
| State | Covered | `windows/src/core/state.ts`, `windows/src/island/fsm.ts`; durable state lives native-side in the vault, not in webview storage alone |
| UI/UX | Covered | Original Always&Forever identity, `design/captures/`, accessibility probes (`controls-a11y.mjs`, `focus-visible.mjs`, `reduced-motion.mjs`, `contrast.mjs`). Real-device judgement stays the user's |

## 4. Backend and database

There is no server backend. The "backend" is the Rust native side on the
user's own machine; that is the privacy design, not a missing layer.

| Item | Status | Evidence / reason |
| --- | --- | --- |
| Schema | Covered | `docs/contracts/vault-v1.md`; unsupported schema fails open with a clear error, never auto-migrates by inventing a key |
| CRUD | Covered | `windows/src-tauri/src/vault.rs`, `projects.rs`, `workspace_commands.rs`; validation failures reject the write and leave the previous row intact |
| Auth / authz | N/A | Single user, no accounts. The real boundaries are the OS user account, the SQLCipher key in the OS credential store, Tauri capabilities (`windows/src-tauri/capabilities/`), plus the approval gate for `desk_invoke` only so far (built, not yet wired to AnF actions — see Core user flows) |
| Row-level security | N/A | No multi-tenant database exists to apply it to. Adding a cloud database to get RLS would create the risk RLS mitigates |

## 5. APIs and integrations

| Item | Status | Evidence / reason |
| --- | --- | --- |
| REST / JSON | Covered | Outbound only, through `safe_fetch/` (content-type allowlists, size caps, ≤3 redirects) and pinned native calls; CSP in `tauri.conf.json` lists every reachable origin |
| API keys | Covered | `secrets.rs`: allowlisted key names only, stored in Windows Credential Manager / Linux Secret Service, never on disk, never in the front end — the UI can only ask whether a key is present |
| OAuth | N/A | No core integration needs delegated account access; bring-your-own-key covers the optional tiers without token-refresh machinery. Revisit only if a chosen integration offers nothing else |
| Webhooks | N/A | No public endpoint exists to receive them. Local equivalents are hooks/pipe (`hooks.rs`, `pipe.rs`, `windows/hook/`) and the local link |
| AI integration | Covered | `local_ai.rs`, `ai_tiers.rs`, `docs/MODEL-HUB.md`; local first, loopback-pinned cloud tier, honest tier labels |
| Email | N/A | Not a core journey; an optional key slot exists in the allowlist, but AnF does not need to send mail to function and should not grow a mail stack |
| Storage | Covered | Local vault + files, encrypted export, optional user-chosen backup destination (`cloud-backup.ts`); no default cloud storage |

## 6. Testing

Existing tooling, no new dependency added by this map: 251 TypeScript test
files under `windows/tests/`, Rust unit/integration tests, a 4-tier E2E suite,
and Playwright-core browser QA.

| Item | Status | Evidence / reason |
| --- | --- | --- |
| Unit | Covered | `windows/tests/*.test.ts` via `npm test` (`windows/scripts/test.mjs`); Rust `#[cfg(test)]` modules |
| Integration | Covered | `windows/src-tauri/tests/workspace_reopen.rs`, `crates/anf-vault/tests/stress.rs`, contract round-trip `scripts/verify-contracts.mjs` |
| E2E | Covered | `windows/tests/e2e/` (feature coverage, boundary, pairwise, real-world workloads), `TEST_INFRA.md`, `TEST_READY.md`, `npm run test:e2e`; Android emulator smoke workflow |
| Playwright / Vitest | Covered | Playwright-core is already the browser QA driver (`scripts/app-qa/`, 38 probes). Vitest is not used; the existing Node test runner covers the same ground without another dependency |
| API tests | Covered | `safe_fetch` policy is pure and unit-tested; contract fixtures verified in CI (`contracts.yml`); `tests/fake_local_llm.py` for model-path tests |
| Auth tests | Covered | Equivalent boundaries are tested: approval-gate timeout/deny (the gate itself; AnF actions are not wired through it yet), CSP (`csp.test.ts`), secret allowlist. There is no login to test |
| Edge cases | Covered | E2E tier 2 (boundary/corrupt/stress), first-run fresh-profile walks (`first-run-setup.test.ts`) |
| DevTools / manual QA | Covered | `scripts/app-qa/` probes plus screenshot proof; `docs/verifier-browser-guide.md` |
| AI review | Covered | Independent review before merge is a standing rule (§2); CodeQL (`codeql.yml`) and `audit.yml` run in CI |

Gated, not hidden: a true on-device E2E of first-run download → self-test →
Ready on the user's 8 GB laptop cannot run in CI and stays a manual gate
(`docs/FIRST-RUN-READINESS.md`). Do not fake it with an emulator pass.

## 7. Security

| Item | Status | Evidence / reason |
| --- | --- | --- |
| Input validation | Covered | Contract limits enforced on write (`vault-v1.md`), `safe_fetch` policy, allowlisted secret names, pinned cloud endpoint |
| Auth | N/A | See §4 — OS account + vault key + capabilities, and the approval gate for `desk_invoke` only so far |
| RLS | N/A | See §4 |
| SQL injection | Gated | `rusqlite` with contract-validated inputs is the design, but no dedicated audit has proven every query is parameterised. Trigger: a focused grep-and-review pass over `vault.rs`/`anf-vault` before any feature that builds SQL from user text (FTS5 query text first) |
| XSS | Covered | CSP `default-src 'self'; script-src 'self'` with named origins only (`tauri.conf.json`), `csp.test.ts`; remote content arrives through `safe_fetch`, not raw webview navigation |
| CSRF | N/A | No cookie-session web server. The local link and pipe must keep their own peer checks; if either ever gains browser-reachable HTTP, this row must be revisited first |
| Rate limiting | Gated | Outbound size/redirect caps exist; there is no general request rate limiter because there is no public endpoint. Trigger: any listening socket beyond the local link, or a provider asking for one |
| Secrets | Covered | OS credential store only (`secrets.rs`); `.gitignore` ignores `.env` / `.env.*` except `.env.example`; keys are never bundled, committed, or shown to the front end. A key pasted into chat or a repo is exposed and must be rotated |
| Privacy | Covered | No telemetry (`SECURITY.md`), local-first data, private work never fails over to train-on-prompts providers, document paths stripped on sync |
| Backups | Covered | Encrypted `.anfpack` export/restore (`backup-tools.ts`, passphrase ≥12 chars, restore as new copies), vault recovery pack bound to the vault identity, `docs/RECOVERY.md`. AnF cannot recover a lost passphrase — keep it separately, and keep at least one copy off the laptop |
| Error monitoring | Filled here | Local route only, see below. No Sentry/LogRocket-style cloud monitoring by default: it would exfiltrate exactly what local-first protects |

### Local error monitoring (the route, not a dashboard)

- `coucou.log` and AnF's event log in the OS app-data directory (the event log keeps its pre-rename on-device path so existing logs are kept)
  (`log.rs`): append-only, size/line capped, owner-only permissions on Unix,
  nothing leaves the machine; "Save log" copies it only when the user asks.
- Diagnosis flow: reproduce → read the local log lines around the timestamp →
  check diagnostics (RAM/disk/Vulkan/runtime) → fix on a branch with a test
  that fails before and passes after. Never paste raw logs into a public issue
  without checking them for paths or personal text first.
- If crash reporting is ever wanted, the acceptable shape is opt-in, local
  first, user-previewed before anything is sent — never silent telemetry.

## 8. Git

| Item | Status | Evidence / reason |
| --- | --- | --- |
| Branches / PRs | Covered | Locked `main`, required checks (CI on Ubuntu + Windows, CodeQL, release-drafter), PR template, dependabot, `BRANCH-ARCHIVE.md` |
| Rollback | Filled here | Revert the merge commit on a branch and PR it through the same green checks — never force-push `main`. For a bad private release: keep the previous installer/APK and its checksums, reinstall over the top (never uninstall first if that would drop app data), and restore data from the encrypted pack only if the vault itself is damaged. Data rollback and code rollback are separate decisions |
| `.env` / secrets | Covered | §7; `.env.example` carries names only |

## 9. Deployment (private releases)

| Item | Status | Evidence / reason |
| --- | --- | --- |
| Production build | Covered | `docs/RELEASE-BUILDS.md`, `release.yml`, `scripts/check-release.mjs`, `scripts/package-release.py`; Windows/Android/Linux artifacts with checksums, Android signed with the original key |
| Environment | Covered | No server env; build-time secrets stay in GitHub Actions secrets, runtime keys in the OS credential store, optional process env in `.env.example` |
| Test live | Covered | Release validation in `RELEASE-BUILDS.md`, upgrade baselines (`scripts/app-qa/android-upgrade*`), plus the checklist below. "Live" means the user's real devices, not a staging URL |
| Domain | N/A | Sideloaded private app; no domain, no store listing, no spending. `docs/` site pages are static information only |
| Error monitoring | Filled here | §7 local logs; a release is not "monitored" by a cloud service, it is verified by the user's use and the local log |

### Local release checklist

1. Required checks green on `main`; no red check left unfixed.
2. First-run gate (`docs/FIRST-RUN-READINESS.md`) proven for this version, or
   the release does not happen.
3. The user gives the explicit release tap. Agents never release on their own.
4. Build all platform artifacts + checksums; verify the Android signature is
   the original key and the version agrees across `package.json`,
   `tauri.conf.json`, and the workspace Cargo version.
5. Install over the existing app on a real device (never uninstall first);
   confirm data survived, the core journeys in §1 work, and the fallback
   states are honest.
6. Keep the previous release's artifacts for rollback (§8); note what is still
   UNVERIFIED in the release notes instead of implying it was tested.

## 11. Portfolio

| Item | Status | Evidence / reason |
| --- | --- | --- |
| Resume SaaS | N/A | Not built, deliberately. A hosted SaaS would need accounts, billing, and a server — the opposite of this project's rules |
| Support chatbot | Covered | In real form: AnF itself is a local AI companion with tiers, memory and voice, with an approval gate built but not yet wired to AnF actions — harder and more honest than a demo chatbot |
| E-commerce | N/A | No store, no premium upsell, no spending. The theme/addon marketplace is checksum-verified and free (`marketplace/`, `SECURITY.md`) |
| Finance tracker | N/A | Not a user need here; bolting one on for a checklist would be dead weight in a private app |

The portfolio is the real, used, private apps and the engineering record in
their repos — green CI, contracts, gates, and honest UNVERIFIED marks — not
four demo clones. Anything shown publicly must be scrubbed of the user's
name, data, and keys first.

## UNVERIFIED on real devices (as of this map)

- First-run readiness and model speed under the user's real 8 GB laptop load.
- Wake-from-sleep reliability; a phone alarm stays the backstop.
- Voice (ears/tts) quality and latency on the laptop; neural voice not bundled.
- Local-link sync, music/native playback, and OCR on the user's actual
  Windows/Android hardware for the current build.
- Cloud-tier calls with the user's own keys (never tested with real keys in CI).
