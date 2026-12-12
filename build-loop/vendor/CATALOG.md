# Bundled skills catalog

Every third-party skill bundled into build-loop, unchanged. Print one with `python3 scripts/vendor.py <source> <path>`; restore originals with `python3 scripts/vendor.py --export <dir> [--source <source>] [--skill <folder>]`. When and how build-loop uses each is in `references/vendored-skills.md`. Licences: `vendor/LICENSES.md`.

## reverse-api-engineer — 1 skills (MIT)

| skill | read | what it does |
|---|---|---|
| `reverse-api-engineer` | `vendor.py reverse-api-engineer reverse-api-engineer/SKILL.md` | Reverse engineer a website's private HTTP API into a typed, runnable client (Python, TypeScript, Go and 7 more) with the reverse-api-engineer CLI. A browser performs… |

## rea — 7 skills (MIT)

| skill | read | what it does |
|---|---|---|
| `rea-analysis-optimization` | `vendor.py rea rea-analysis-optimization/SKILL.md` | Optimize REA providers and shared analysis workflows for agent context, latency, CPU, and memory while preserving correctness and Evidence. Use for analysis bottlenecks… |
| `rea-artifact-format` | `vendor.py rea rea-artifact-format/SKILL.md` | Add or change a file format that inspect_artifact recognizes and extract_artifact extracts, such as a firmware image, ROM or compiled program container; not for… |
| `rea-bug-fix` | `vendor.py rea rea-bug-fix/SKILL.md` | Fix a reproduced REA defect at its owning boundary; use when a tool, contract, recovery, lifecycle, or result is wrong, not for new features or suite-wide CI audits. |
| `rea-changelog-update` | `vendor.py rea rea-changelog-update/SKILL.md` | Prepare or rewrite REA release changelogs and GitHub release notes from pinned Git history, with verified contributor thanks and Release Please synchronization. |
| `rea-ci-tests-audit` | `vendor.py rea rea-ci-tests-audit/SKILL.md` | Audit REA CI and test suites for correctness, fixture drift, false passes, and measured performance; use for suite or workflow investigations and efficiency changes,… |
| `rea-tool-design` | `vendor.py rea rea-tool-design/SKILL.md` | Audit, investigate, design, or change REA investigation tools, CLI/MCP contracts, provider capabilities, and Evidence semantics. |
| `reverse-engineer-anything` | `vendor.py rea reverse-engineer-anything/SKILL.md` | Reverse engineer native, managed, Electron/JavaScript, packaged, firmware, and browser targets with REA, and build agent environments (AgentEnv bundles) of web… |

## strix — 9 skills (Apache-2.0)

| skill | read | what it does |
|---|---|---|
| `api-security-testing` | `vendor.py strix api-security-testing/SKILL.md` | Security-test a REST, GraphQL, or gRPC API with Strix — autonomous agents that enumerate endpoints from an OpenAPI/GraphQL schema (or by crawling), then actually… |
| `application-security-testing` | `vendor.py strix application-security-testing/SKILL.md` | Application security testing (AppSec) across a whole product with Strix — decide which asset needs which test (source code, running web app, API, CI pipeline), run it,… |
| `ci-security-scanning-with-strix` | `vendor.py strix ci-security-scanning-with-strix/SKILL.md` | Add security scanning to CI/CD with Strix — GitHub Actions, GitLab CI, or any pipeline — so every pull request gets a diff-scoped AI pentest that blocks vulnerable code… |
| `find-security-vulnerabilities-in-code` | `vendor.py strix find-security-vulnerabilities-in-code/SKILL.md` | Find security vulnerabilities in a codebase or repository with Strix — a white-box AI security review that reads your source, reasons about the actual data flow and… |
| `fix-security-vulnerabilities-with-strix` | `vendor.py strix fix-security-vulnerabilities-with-strix/SKILL.md` | Fix security vulnerabilities found by a Strix pentest (open-source CLI or app.strix.ai cloud) — triage by severity, patch the root cause rather than the symptom, and… |
| `managed-pentesting-with-strix` | `vendor.py strix managed-pentesting-with-strix/SKILL.md` | Run a managed pentest of a web app, API, repository, or local workspace on the app.strix.ai platform with the `strix cloud` CLI or REST API — no local Docker or LLM key… |
| `owasp-top-10-testing` | `vendor.py strix owasp-top-10-testing/SKILL.md` | Test an application against the OWASP Top 10 with Strix — autonomous AI agents that attempt real exploits for each category of the current OWASP Top 10:2025 (broken… |
| `penetration-testing-with-strix` | `vendor.py strix penetration-testing-with-strix/SKILL.md` | Pentest a web app, API, codebase, repository, URL, domain, or IP with Strix — autonomous AI penetration testing that exploits and proves vulnerabilities (OWASP Top 10… |
| `web-app-penetration-testing` | `vendor.py strix web-app-penetration-testing/SKILL.md` | Pentest a web app or website end to end — black-box testing of a live URL, staging environment, or local dev server that finds and exploits real vulnerabilities (auth… |

## fish-audio — 3 skills (MIT)

| skill | read | what it does |
|---|---|---|
| `skills/fish-audio` | `vendor.py fish-audio skills/fish-audio/SKILL.md` | Use the Fish Audio connector to turn text into lifelike speech, find or clone voices, transcribe recordings, produce multi-speaker audiobooks and podcasts in Story… |
| `skills/fish-audio-api` | `vendor.py fish-audio skills/fish-audio-api/SKILL.md` | Write direct HTTP / WebSocket calls to the Fish Audio platform (TTS, ASR, voice design, voice models, wallet, real-time TTS streaming) without depending on the Python… |
| `skills/fish-audio-sdk` | `vendor.py fish-audio skills/fish-audio-sdk/SKILL.md` | Write code with the official Fish Audio SDKs, Python (`fishaudio`, PyPI `fish-audio-sdk`) and JavaScript/TypeScript (`fish-audio`). Use when the user wants… |

## claude-mem — 30 skills (Apache-2.0)

| skill | read | what it does |
|---|---|---|
| `agent-cost-report` | `vendor.py claude-mem agent-cost-report/SKILL.md` | Believable agent cost report for any period, default the last 7 full days PT, not counting today. Measured tokens from Claude Code transcripts priced at OpenRouter list… |
| `babysit` | `vendor.py claude-mem babysit/SKILL.md` | Watch a pull request or review cycle until it is ready to merge. Use when asked to babysit, monitor, or keep checking PR comments, reviews, and CI until all actionable… |
| `backup-setup` | `vendor.py claude-mem backup-setup/SKILL.md` | Set up, check, or restore local claude-mem database snapshots. Use when the user says "set up backups", "back up my memories", "backup status", or "restore my database". |
| `build` | `vendor.py claude-mem build/SKILL.md` | Fully automate a coding task with make-plan, do, and babysit. |
| `build-and-release` | `vendor.py claude-mem build-and-release/SKILL.md` | Fully automate building and releasing a coding task. |
| `ccs-align` | `vendor.py claude-mem ccs-align/SKILL.md` | Run the CCS Align seat's hourly breathing cycle — prove the local claude-mem worker is healthy, pull needle observations through search → timeline → get_observations,… |
| `childhood` | `vendor.py claude-mem childhood/SKILL.md` | Babysit a shipped release after merge, publication, or deployment. Verify published packages, production behavior, installed plugins, and late CI or user reports until… |
| `cloud-sync` | `vendor.py claude-mem cloud-sync/SKILL.md` | Set up or check claude-mem cloud sync with cmem.ai Pro. Use when the user says "set up cloud sync", "sync my memories", "cmem pro", "cloud backup", "sync status", or… |
| `design-is` | `vendor.py claude-mem design-is/SKILL.md` | Audit a design against Dieter Rams' ten "Good design is..." principles, then hand off a /make-plan prompt for one of three outcomes — new design, refine design, or… |
| `do` | `vendor.py claude-mem do/SKILL.md` | Execute a phased implementation plan using subagents. Use when asked to execute, run, or carry out a plan — especially one created by make-plan. |
| `handoff` | `vendor.py claude-mem handoff/SKILL.md` | Generate a HANDOFF.md that captures goal, current state, files touched, failed attempts, and next steps — so a fresh Claude session can continue exactly where this one… |
| `how-it-works` | `vendor.py claude-mem how-it-works/SKILL.md` | Explain how claude-mem captures observations, when memory injection kicks in, and where data lives. Use when the user asks "how does claude-mem work?" or "what is this… |
| `knowledge-agent` | `vendor.py claude-mem knowledge-agent/SKILL.md` | Build and query AI-powered knowledge bases from claude-mem observations. Use when users want to create focused "brains" from their observation history, ask questions… |
| `learn-codebase` | `vendor.py claude-mem learn-codebase/SKILL.md` | Prime a codebase by reading every source file in full. Use when starting work on a new or unfamiliar project, or when the user asks to "learn the codebase", "read the… |
| `make-plan` | `vendor.py claude-mem make-plan/SKILL.md` | Create a detailed, phased implementation plan with documentation discovery. Use when asked to plan a feature, task, or multi-step implementation — especially before… |
| `mem-search` | `vendor.py claude-mem mem-search/SKILL.md` | Smart search (default). Search claude-mem's persistent cross-session memory database in three steps — search, timeline, then selected get_observations. Use when user… |
| `mode-creator` | `vendor.py claude-mem mode-creator/SKILL.md` | Interactively create, install, activate, and verify custom claude-mem modes, including domain-specific observation types, concept tags, optional Telegram alerts, bot… |
| `oh-my-issues` | `vendor.py claude-mem oh-my-issues/SKILL.md` | Cluster a GitHub issue backlog by root cause into a small set of plan-master issues, redirect children with a standardized comment, and bundle architectural-fix PRs… |
| `owner-goals` | `vendor.py claude-mem owner-goals/SKILL.md` | Map what the owner wants from the prompts they typed themselves (prompts an agent wrote are left out), then sort it into focus areas, asks and rules, each with dated… |
| `pathfinder` | `vendor.py claude-mem pathfinder/SKILL.md` | Map a codebase into feature-grouped flowcharts, identify duplicated concerns across features, and propose a unified architecture. Use when asked to "find the ideal… |
| `release` | `vendor.py claude-mem release/SKILL.md` | Fully automate a release with version-bump and childhood. |
| `request-progress` | `vendor.py claude-mem request-progress/SKILL.md` | Group recent conversations into overall requests, review each one's progress from memory, sort each into one of the owner's focus areas and group each area's requests… |
| `screenpipe` | `vendor.py claude-mem screenpipe/SKILL.md` | Search screen and audio history recorded by Screenpipe and optionally save selected context into claude-mem. Use when the user asks to recall desktop activity, a… |
| `smart-explore` | `vendor.py claude-mem smart-explore/SKILL.md` | Token-optimized structural code search using tree-sitter AST parsing. Use instead of reading full files when you need to understand code structure, find functions, or… |
| `standup` | `vendor.py claude-mem standup/SKILL.md` | Facilitate a read-only standup across git worktrees, branches, or PRs to compare changes and produce one consolidation plan. |
| `timeline-report` | `vendor.py claude-mem timeline-report/SKILL.md` | Generate a "Journey Into [Project]" narrative report analyzing a project's entire development history from claude-mem's timeline. Use when asked for a timeline report,… |
| `version-bump` | `vendor.py claude-mem version-bump/SKILL.md` | Maintainer release workflow for the thedotmack/claude-mem repository only. Handles version increments across package.json, marketplace.json, plugin.json manifests,… |
| `weekly-digests` | `vendor.py claude-mem weekly-digests/SKILL.md` | Generate a serial week-by-week narrative digest of a project's full claude-mem timeline. Splits the timeline into per-ISO-week files, then runs one consecutive subagent… |
| `what-the` | `vendor.py claude-mem what-the/SKILL.md` | What the? Use when the user wants a plain-English breakdown of something technical — the who, what, where, why, and when. |
| `wowerpoint` | `vendor.py claude-mem wowerpoint/SKILL.md` | Turn one document into a kawaii NotebookLM slide deck. Use for "wowerpoint this", "make a deck about <file>", "turn this report into slides", or any request to render a… |

## anthropic-skills — 15 skills (Apache-2.0 (per-skill LICENSE.txt))

| skill | read | what it does |
|---|---|---|
| `academy-guide` | `vendor.py anthropic-skills academy-guide/SKILL.md` | Stop and check this skill before finishing any reply to a question about how to use Claude or a Claude product — it recommends matching courses, tutorials, and use… |
| `algorithmic-art` | `vendor.py anthropic-skills algorithmic-art/SKILL.md` | Creating algorithmic art using p5.js with seeded randomness and interactive parameter exploration. Use this when users request creating art using code, generative art,… |
| `brand-guidelines` | `vendor.py anthropic-skills brand-guidelines/SKILL.md` | Applies Anthropic's official brand colors and typography to any sort of artifact that may benefit from having Anthropic's look-and-feel. Use it when brand colors or… |
| `canvas-design` | `vendor.py anthropic-skills canvas-design/SKILL.md` | Create beautiful visual art in .png and .pdf documents using design philosophy. You should use this skill when the user asks to create a poster, piece of art, design,… |
| `claude-api` | `vendor.py anthropic-skills claude-api/SKILL.md` | Reference for the Claude API / Anthropic SDK — model ids, pricing, params, streaming, tool use, MCP, agents, caching, token counting, model migration. TRIGGER — read… |
| `discernment-nudge` | `vendor.py anthropic-skills discernment-nudge/SKILL.md` | After you give a substantive answer or draft that the user may act on — advice or recommendations, drafted artifacts such as goals, plans, pitches, proposals, or… |
| `doc-coauthoring` | `vendor.py anthropic-skills doc-coauthoring/SKILL.md` | Guide users through a structured workflow for co-authoring documentation. Use when user wants to write documentation, proposals, technical specs, decision docs, or… |
| `frontend-design` | `vendor.py anthropic-skills frontend-design/SKILL.md` | Guidance for distinctive, intentional visual design when building new UI or reshaping an existing one. Helps with aesthetic direction, typography, and making choices… |
| `internal-comms` | `vendor.py anthropic-skills internal-comms/SKILL.md` | A set of resources to help me write all kinds of internal communications, using the formats that my company likes to use. Claude should use this skill whenever asked to… |
| `mcp-builder` | `vendor.py anthropic-skills mcp-builder/SKILL.md` | Guide for creating high-quality MCP (Model Context Protocol) servers that enable LLMs to interact with external services through well-designed tools. Use when building… |
| `skill-creator` | `vendor.py anthropic-skills skill-creator/SKILL.md` | Create new skills, modify and improve existing skills, and measure skill performance. Use when users want to create a skill from scratch, edit, or optimize an existing… |
| `slack-gif-creator` | `vendor.py anthropic-skills slack-gif-creator/SKILL.md` | Knowledge and utilities for creating animated GIFs optimized for Slack. Provides constraints, validation tools, and animation concepts. Use when users request animated… |
| `theme-factory` | `vendor.py anthropic-skills theme-factory/SKILL.md` | Toolkit for styling artifacts with a theme. These artifacts can be slides, docs, reportings, HTML landing pages, etc. There are 10 pre-set themes with colors/fonts that… |
| `web-artifacts-builder` | `vendor.py anthropic-skills web-artifacts-builder/SKILL.md` | Suite of tools for creating elaborate, multi-component claude.ai HTML artifacts using modern frontend web technologies (React, Tailwind CSS, shadcn/ui). Use for complex… |
| `webapp-testing` | `vendor.py anthropic-skills webapp-testing/SKILL.md` | Toolkit for interacting with and testing local web applications using Playwright. Supports verifying frontend functionality, debugging UI behavior, capturing browser… |

## frontend-slides — 1 skills (MIT)

| skill | read | what it does |
|---|---|---|
| `SKILL.md` | `vendor.py frontend-slides SKILL.md` | Create stunning, animation-rich HTML presentations from scratch or by converting PowerPoint files. Use when the user wants to build a presentation, convert a PPT/PPTX… |

## superpowers — 9 skills (MIT)

| skill | read | what it does |
|---|---|---|
| `brainstorming` | `vendor.py superpowers brainstorming/SKILL.md` | You MUST use this before any creative work - creating features, building components, adding functionality, modifying behavior, or planning anything new, in software or… |
| `dispatching-parallel-agents` | `vendor.py superpowers dispatching-parallel-agents/SKILL.md` | Use when facing 2+ independent tasks that can be worked on without shared state or sequential dependencies |
| `receiving-code-review` | `vendor.py superpowers receiving-code-review/SKILL.md` | Use when receiving code review feedback, before implementing suggestions, especially if feedback seems unclear or technically questionable - requires technical rigor… |
| `requesting-code-review` | `vendor.py superpowers requesting-code-review/SKILL.md` | Use when completing tasks, implementing major features, or before merging to verify work meets requirements |
| `systematic-debugging` | `vendor.py superpowers systematic-debugging/SKILL.md` | Use when encountering any bug, test failure, or unexpected behavior, before proposing fixes |
| `test-driven-development` | `vendor.py superpowers test-driven-development/SKILL.md` | Use when implementing any feature or bugfix, before writing implementation code |
| `using-git-worktrees` | `vendor.py superpowers using-git-worktrees/SKILL.md` | Use when starting feature work that needs isolation from current workspace or before executing implementation plans - ensures an isolated workspace exists via native… |
| `verification-before-completion` | `vendor.py superpowers verification-before-completion/SKILL.md` | Use when about to claim work is complete, fixed, or passing, before committing or creating PRs - requires running verification commands and confirming output before… |
| `writing-plans` | `vendor.py superpowers writing-plans/SKILL.md` | Use when you have a spec or requirements for a multi-step task, before touching code |

## sentry-skills — 3 skills (Apache-2.0)

| skill | read | what it does |
|---|---|---|
| `agents-md` | `vendor.py sentry-skills agents-md/SKILL.md` | Creates and maintains concise AGENTS.md and CLAUDE.md project instruction files. Use when asked to create AGENTS.md, update AGENTS.md, maintain agent docs, set up… |
| `code-review` | `vendor.py sentry-skills code-review/SKILL.md` | Perform code reviews following Sentry engineering practices. Use when reviewing pull requests, examining code changes, or providing feedback on code quality. Covers… |
| `find-bugs` | `vendor.py sentry-skills find-bugs/SKILL.md` | Find bugs, security vulnerabilities, and code quality issues in local branch changes. Use when asked to review changes, find bugs, security review, or audit code on the… |

## vercel-agent-skills — 1 skills (MIT)

| skill | read | what it does |
|---|---|---|
| `web-design-guidelines` | `vendor.py vercel-agent-skills web-design-guidelines/SKILL.md` | Review UI code for Web Interface Guidelines compliance. Use when asked to "review my UI", "check accessibility", "audit design", "review UX", or "check my site against… |

## rust-skills — 1 skills (Apache-2.0)

| skill | read | what it does |
|---|---|---|
| `unsafe_rust_review` | `vendor.py rust-skills unsafe_rust_review/SKILL.md` | Write and review unsafe Rust `# Safety` documentation and safety comments (e.g., `// safety:` or `/// safety:` in any capitalization) as proof obligations grounded in… |

## ui-ux-pro-max — 1 skills (MIT)

| skill | read | what it does |
|---|---|---|
| `SKILL.md` | `vendor.py ui-ux-pro-max SKILL.md` | UI/UX design intelligence for web, mobile, and desktop. This skill should be used when designing, building, reviewing, or fixing interfaces, including pages,… |

## emilkowalski-skills — 18 skills (MIT)

| skill | read | what it does |
|---|---|---|
| `animate` | `vendor.py emilkowalski-skills animate/SKILL.md` | Build an animation from scratch, making the decisions in the order that determines whether it feels right — should it animate at all, what purpose, which tool, which… |
| `animation-performance` | `vendor.py emilkowalski-skills animation-performance/SKILL.md` | Keep web animations inside the frame budget — animate composite-only properties, keep motion off the main thread when the page is busy, and find the cause when an… |
| `animation-vocabulary` | `vendor.py emilkowalski-skills animation-vocabulary/SKILL.md` | Reverse-lookup glossary that turns a vague description of a web animation or motion effect into its exact term ("the bouncy thing when a popover opens" → Pop in; "the… |
| `apple-design` | `vendor.py emilkowalski-skills apple-design/SKILL.md` | Apple's approach to interface design and fluid, physical motion, translated for the web. Use when building or reviewing gesture-driven UI, spring animations,… |
| `break-ui` | `vendor.py emilkowalski-skills break-ui/SKILL.md` | Try to break a piece of UI by feeding it worst-case data — long names, unbreakable emails, one-letter names, missing fields, huge counts, zero items, long labels,… |
| `choreograph` | `vendor.py emilkowalski-skills choreograph/SKILL.md` | Coordinate several elements that animate together — decide what moves, in what order, how much they overlap, and what stays still — so a group reads as one intentional… |
| `emil-design-eng` | `vendor.py emilkowalski-skills emil-design-eng/SKILL.md` | Emil Kowalski's design-engineering philosophy for UI polish, component design, animation decisions, and the invisible details that make software feel great. Use when… |
| `find-animation-opportunities` | `vendor.py emilkowalski-skills find-animation-opportunities/SKILL.md` | Search a codebase or UI for places that don't animate but should, and reject everything that shouldn't. Read-only; it proposes motion with exact values, it does not… |
| `fix-layout-shift` | `vendor.py emilkowalski-skills fix-layout-shift/SKILL.md` | Find and fix every layout shift in an app — content that jumps when fonts, images, or data arrive, buttons that move right before you click them, text that changes… |
| `gestures` | `vendor.py emilkowalski-skills gestures/SKILL.md` | Build drag, swipe, and sheet interactions that track the finger 1:1 and stay interruptible. Use when building or fixing anything the user drags, swipes, flings, holds,… |
| `improve-animations` | `vendor.py emilkowalski-skills improve-animations/SKILL.md` | Survey a codebase's animation and motion code as a senior motion advisor, then produce a prioritized audit and self-contained implementation plans for other agents (or… |
| `interrupt-ui` | `vendor.py emilkowalski-skills interrupt-ui/SKILL.md` | Make every animation interruptible — interrupt each one halfway, find the ones that jump, restart, ignore clicks, or block the page, and fix the cause. Use when an… |
| `learn-taste` | `vendor.py emilkowalski-skills learn-taste/SKILL.md` | Turn a session's design corrections into rules, with their why, in DESIGN.md, a project skill, or a lint check. |
| `mobile-native` | `vendor.py emilkowalski-skills mobile-native/SKILL.md` | Make a web app feel native on a phone — the small CSS and meta-tag fixes that separate "a website in a browser" from something that feels installed. Covers sticky hover… |
| `pick-ui-library` | `vendor.py emilkowalski-skills pick-ui-library/SKILL.md` | Pick the library for a frontend task from a curated list — primitives, toasts, drawers, command menus, OTP, numbers, charts, virtualization, drag and drop, state,… |
| `prototype` | `vendor.py emilkowalski-skills prototype/SKILL.md` | Build multiple genuinely different versions of a UI piece you describe, rendered behind a visual picker so you can flip through them live and promote the one that feels… |
| `remove-animations` | `vendor.py emilkowalski-skills remove-animations/SKILL.md` | Find the animations an interface doesn't need and remove them — motion on keyboard actions, high-frequency surfaces, functional data, and decoration with no purpose —… |
| `review-animations` | `vendor.py emilkowalski-skills review-animations/SKILL.md` | Reviews animation and motion code against a high craft bar derived from Emil Kowalski's design engineering philosophy. Default to flagging; approval is earned. |

## impeccable — 1 skills (Apache-2.0)

| skill | read | what it does |
|---|---|---|
| `impeccable` | `vendor.py impeccable impeccable/SKILL.md` | Use when the user wants to design, redesign, shape, critique, audit, polish, simplify, harden, animate, or otherwise improve a frontend interface: websites, landing… |

## playwright-cli — 1 skills (Apache-2.0)

| skill | read | what it does |
|---|---|---|
| `playwright-cli` | `vendor.py playwright-cli playwright-cli/SKILL.md` | Automate browser interactions, test web pages and work with Playwright tests. |

