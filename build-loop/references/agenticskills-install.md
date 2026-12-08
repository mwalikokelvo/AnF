# Agent skills — install sheet (agenticskills.io picks, Dec 7 2026)

Fourteen new skills from agenticskills.io, vetted and vendored into `build-loop/` (see
`build-loop/references/vendored-skills.md` for when the loop uses each one, and
`vendor/CATALOG.md` / `vendor/LICENSES.md` for the full list and licences). Two more the
catalog lists are already in the bundle — no action needed.

## How any agent in a repo uses them

The vendored copies are the source of truth inside the repos. Read one with:

```bash
python3 build-loop/scripts/vendor.py <source> <skill>/SKILL.md
```

Install one natively (e.g. into `~/.claude/skills`) with:

```bash
python3 build-loop/scripts/vendor.py --export <dir> --source <source> --skill <skill>
```

Export never overwrites unless `--force`. Precedence: project rules → build-loop →
bundled skill. A bundled skill never grants a permission build-loop withholds.

## The picks

### obra/superpowers (MIT) — source `superpowers`

| Skill | What it does | `npx skills add` |
|---|---|---|
| brainstorming | Structured brainstorming before designing a new feature or flow. Its frontmatter says "MUST use before any creative work" — that over-triggers; use it for design work only. | `npx skills add obra/superpowers@brainstorming` |
| dispatching-parallel-agents | Run independent work in parallel subagents and fold the results back. | `npx skills add obra/superpowers@dispatching-parallel-agents` |
| receiving-code-review | Take in a code review: fix what is right, push back only where it is wrong. | `npx skills add obra/superpowers@receiving-code-review` |
| requesting-code-review | Ask for a review with the right context and scope. | `npx skills add obra/superpowers@requesting-code-review` |
| systematic-debugging | Debug methodically: reproduce, isolate, fix, verify. | `npx skills add obra/superpowers@systematic-debugging` |
| test-driven-development | Write the failing test first, then the smallest code that passes. | `npx skills add obra/superpowers@test-driven-development` |
| using-git-worktrees | Isolate work in git worktrees instead of stashing or switching branches. | `npx skills add obra/superpowers@using-git-worktrees` |
| verification-before-completion | Verify the work actually works before saying it is done. | `npx skills add obra/superpowers@verification-before-completion` |
| writing-plans | Write an implementation plan before building. | `npx skills add obra/superpowers@writing-plans` |

### getsentry/skills (Apache-2.0) — source `sentry-skills`

| Skill | What it does | `npx skills add` |
|---|---|---|
| agents-md | Keep agent instruction files (AGENTS.md and friends) accurate and current. | `npx skills add getsentry/skills@agents-md` |
| code-review | Review a change or PR thoroughly before it lands. | `npx skills add getsentry/skills@code-review` |
| find-bugs | Hunt for bugs in a codebase systematically. | `npx skills add getsentry/skills@find-bugs` |

### vercel-labs/agent-skills (MIT) — source `vercel-agent-skills`

| Skill | What it does | `npx skills add` |
|---|---|---|
| web-design-guidelines | Review UI code against 100+ web interface guidelines (accessibility, performance, UX). | `npx skills add vercel-labs/agent-skills@web-design-guidelines` |

### google/rust-skills (Apache-2.0) — source `rust-skills`

| Skill | What it does | `npx skills add` |
|---|---|---|
| unsafe_rust_review | Strict `# Safety` proof discipline for `unsafe` Rust. Triggers only on unsafe work; runs nothing, makes no network calls. | `npx skills add google/rust-skills@unsafe_rust_review` |

### Already in the bundle — no install needed

| Skill | What it does |
|---|---|
| anthropic-skills `webapp-testing` | Drive a local web app with Playwright: screenshots, console logs, interactions. |
| anthropic-skills `frontend-design` | UI direction and visual design for web apps. |

## Per-partner install paths

| Partner | Where a skill lives | Notes |
|---|---|---|
| Claude Code / Kevo agents | `~/.claude/skills/<skill>/` | `npx skills add owner/repo@skill` installs here; or `vendor.py --export ~/.claude/skills`. |
| Codex | `~/.codex/skills/<skill>/` | Same `npx skills add` command; Codex reads `~/.codex/skills/`. |
| Cursor | `.cursor/skills/<skill>/` (per project) | Or `~/.cursor/skills/` for a global install. |
| GitHub Copilot | `.github/skills/<skill>/` (per repo) | Copilot reads repo-local skills. |
| Gemini CLI / Antigravity | `~/.gemini/skills/<skill>/` | Same `npx skills add` command. |
| Grok | No skill directory | Grok works from the repo's AGENTS.md rulebook plus the prompt the owner pastes. It reads the vendored copies in `build-loop/vendor/` when working in a repo; see the Grok-prompt note the owner pastes. |
| Hermes | No skill directory | Reads the vendored copies in `build-loop/vendor/` when working in a repo. |

## Vetting note

Every pick was read (SKILL.md plus any scripts/hooks) before vendoring. Rejected
picks and why: see the PR description. The short version: anything that
pre-approves broad shell commands, runs code on load, registers a persistent hook,
phones home, or comes from an uncheckable source was left out. A skill that is
useful but risky is left out rather than vendored with a warning.
