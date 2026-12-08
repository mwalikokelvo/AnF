# sentry-skills (bundled skills)

Source: https://github.com/getsentry/skills at commit `a582c51`, path `skills/`. Licence: Apache-2.0 (see `vendor/LICENSES.md`).
5 files bundled unchanged. Read one with `python3 scripts/vendor.py sentry-skills <path>`; restore them with `python3 scripts/vendor.py --export <dir> --source sentry-skills`.

Not bundled: `blog-writing-guide/SKILL.md (excluded)`, `brand-guidelines/SKILL.md (excluded)`, `browse-local-sentry/SKILL.md (excluded)`, `browse-local-sentry/SOURCES.md (excluded)`, `browse-local-sentry/SPEC.md (excluded)`, `browse-local-sentry/references/troubleshooting.md (excluded)`, `claude-settings-audit/SKILL.md (excluded)`, `code-simplifier/SKILL.md (excluded)`, `commit/SKILL.md (excluded)`, `create-branch/SKILL.md (excluded)`, `django-access-review/SKILL.md (excluded)`, `django-access-review/references/django-orm.md (excluded)`, `django-access-review/references/django-views.md (excluded)`, `django-access-review/references/drf-permissions.md (excluded)`, `django-access-review/references/tenant-isolation.md (excluded)`, `django-perf-review/LICENSE (excluded)`, `django-perf-review/SKILL.md (excluded)`, `doc-coauthoring/SKILL.md (excluded)`, `document-api-endpoint/SKILL.md (excluded)`, `gh-review-requests/SKILL.md (excluded)`, `gh-review-requests/scripts/fetch_review_requests.py (excluded)`, `gha-security-review/SKILL.md (excluded)`, `gha-security-review/references/ai-prompt-injection-via-ci.md (excluded)`, `gha-security-review/references/comment-triggered-commands.md (excluded)`, `gha-security-review/references/credential-escalation.md (excluded)`, `gha-security-review/references/expression-injection.md (excluded)`, `gha-security-review/references/permissions-and-secrets.md (excluded)`, `gha-security-review/references/pwn-request.md (excluded)`, `gha-security-review/references/real-world-attacks.md (excluded)`, `gha-security-review/references/runner-infrastructure.md (excluded)`, `gha-security-review/references/supply-chain.md (excluded)`, `iterate-pr/SKILL.md (excluded)`, `iterate-pr/SPEC.md (excluded)`, `iterate-pr/agents/openai.yaml (excluded)`, `iterate-pr/scripts/fetch_pr_checks.py (excluded)`, `iterate-pr/scripts/fetch_pr_feedback.py (excluded)`, `iterate-pr/scripts/monitor_pr_checks.py (excluded)`, `iterate-pr/scripts/reply_to_thread.py (excluded)`, `pr-link-issue/SKILL.md (excluded)`, `pr-screenshots/SKILL.md (excluded)`, `pr-screenshots/SPEC.md (excluded)`, `pr-writer/EVAL.md (excluded)`, `pr-writer/SKILL.md (excluded)`, `pr-writer/SPEC.md (excluded)`, `pr-writer/evals/axis.config.json (excluded)`, `pr-writer/evals/scenarios/concise-docs-pr.json (excluded)`, `presentation-creator/SKILL.md (excluded)`, `presentation-creator/references/chart-patterns.md (excluded)`, `presentation-creator/references/design-system.md (excluded)`, `presentation-creator/references/sentry-glyph.svg (excluded)`, `presentation-creator/references/sentry-logo.svg (excluded)`, `prompt-optimizer/SKILL.md (excluded)`, `prompt-optimizer/SOURCES.md (excluded)`, `prompt-optimizer/SPEC.md (excluded)`, `prompt-optimizer/references/core-patterns.md (excluded)`, `prompt-optimizer/references/meta-optimization-loop.md (excluded)`, `prompt-optimizer/references/model-family-notes.md (excluded)`, `prompt-optimizer/references/transformed-examples.md (excluded)`, `secret-serialization/SKILL.md (excluded)`, `secret-serialization/SOURCES.md (excluded)`, `secret-serialization/SPEC.md (excluded)`, `secret-serialization/references/javascript-typescript.md (excluded)`, `secret-serialization/references/python.md (excluded)`, `security-model/SKILL.md (excluded)`, `security-model/SOURCES.md (excluded)`, `security-model/SPEC.md (excluded)`, `security-model/agents/openai.yaml (excluded)`, `security-model/references/consuming-policy.md (excluded)`, `security-model/scripts/resolve_security_model.py (excluded)`, `security-model/scripts/selftest_resolve_security_model.py (excluded)`, `security-review/LICENSE (excluded)`, `security-review/SKILL.md (excluded)`, `security-review/SPEC.md (excluded)`, `security-review/infrastructure/docker.md (excluded)`, `security-review/languages/javascript.md (excluded)`, `security-review/languages/python.md (excluded)`, `security-review/references/api-security.md (excluded)`, `security-review/references/authentication.md (excluded)`, `security-review/references/authorization.md (excluded)`, `security-review/references/business-logic.md (excluded)`, `security-review/references/cryptography.md (excluded)`, `security-review/references/csrf.md (excluded)`, `security-review/references/data-protection.md (excluded)`, `security-review/references/deserialization.md (excluded)`, `security-review/references/error-handling.md (excluded)`, `security-review/references/file-security.md (excluded)`, `security-review/references/injection.md (excluded)`, `security-review/references/logging.md (excluded)`, `security-review/references/misconfiguration.md (excluded)`, `security-review/references/modern-threats.md (excluded)`, `security-review/references/ssrf.md (excluded)`, `security-review/references/supply-chain.md (excluded)`, `security-review/references/xss.md (excluded)`, `skill-scanner/SKILL.md (excluded)`, `skill-scanner/references/dangerous-code-patterns.md (excluded)`, `skill-scanner/references/permission-analysis.md (excluded)`, `skill-scanner/references/prompt-injection-patterns.md (excluded)`, `skill-scanner/scripts/scan_skill.py (excluded)`, `skill-writer/EVAL.md (excluded)`, `skill-writer/SKILL.md (excluded)`, `skill-writer/SOURCES.md (excluded)`, `skill-writer/SPEC.md (excluded)`, `skill-writer/evals/axis.config.json (excluded)`, `skill-writer/evals/scenarios/iteration-from-bad-output.json (excluded)`, `skill-writer/evals/scenarios/reference-backed-integration.json (excluded)`, `skill-writer/evals/scenarios/small-inline-workflow.json (excluded)`, `skill-writer/references/authoring-path.md (excluded)`, `skill-writer/references/claude-argument-substitutions.md (excluded)`, `skill-writer/references/claude-dynamic-context.md (excluded)`, `skill-writer/references/claude-frontmatter-invocation.md (excluded)`, `skill-writer/references/claude-hook-backed.md (excluded)`, `skill-writer/references/claude-subagent-fork.md (excluded)`, `skill-writer/references/description-optimization.md (excluded)`, `skill-writer/references/design-principles.md (excluded)`, `skill-writer/references/example-documentation-skill.md (excluded)`, `skill-writer/references/example-hook-backed-skill.md (excluded)`, `skill-writer/references/example-router-skill.md (excluded)`, `skill-writer/references/example-subagent-fork-skill.md (excluded)`, `skill-writer/references/example-workflow-process-skill.md (excluded)`, `skill-writer/references/execution-shapes.md (excluded)`, `skill-writer/references/iteration-evidence.md (excluded)`, `skill-writer/references/iteration-path.md (excluded)`, `skill-writer/references/layout-argument-driven-skill.md (excluded)`, `skill-writer/references/layout-asset-template-skill.md (excluded)`, `skill-writer/references/layout-inline-skill.md (excluded)`, `skill-writer/references/layout-reference-backed-skill.md (excluded)`, `skill-writer/references/layout-script-backed-workflow.md (excluded)`, `skill-writer/references/mode-selection.md (excluded)`, `skill-writer/references/output-contracts.md (excluded)`, `skill-writer/references/reference-architecture.md (excluded)`, `skill-writer/references/registration-validation.md (excluded)`, `skill-writer/references/skill-evals.md (excluded)`, `skill-writer/references/source-adaptation.md (excluded)`, `skill-writer/references/source-discovery.md (excluded)`, `skill-writer/references/spec-template.md (excluded)`, `skill-writer/references/structure-troubleshooting.md (excluded)`, `skill-writer/references/synthesis-path.md (excluded)`, `skill-writer/references/workflow-orchestrator-workers.md (excluded)`, `skill-writer/references/workflow-parallel.md (excluded)`, `skill-writer/references/workflow-plan-validate-execute.md (excluded)`, `skill-writer/references/workflow-prompt-chaining.md (excluded)`, `skill-writer/references/workflow-routing.md (excluded)`, `skill-writer/references/workflow-validation-loops.md (excluded)`, `skill-writer/scripts/quick_validate.py (excluded)`, `sred-project-organizer/SKILL.md (excluded)`, `sred-project-organizer/references/SRED.md (excluded)`, `sred-project-organizer/references/project-template.md (excluded)`, `sred-work-summary/SKILL.md (excluded)`, `triage-frontend-issues/SKILL.md (excluded)`, `triage-frontend-issues/SPEC.md (excluded)`, `triage-frontend-issues/references/archive-criteria.md (excluded)`, `typing-exclusion-worker/SKILL.md (excluded)`

<!-- vendor-file: agents-md/SKILL.md -->
---
name: agents-md
description: Creates and maintains concise AGENTS.md and CLAUDE.md project instruction files. Use when asked to create AGENTS.md, update AGENTS.md, maintain agent docs, set up CLAUDE.md, document repository agent conventions, or keep coding-agent instructions minimal and reference-backed.
---

# Maintaining AGENTS.md

Goal: concise, actionable agent instructions. Target under 60 lines; never exceed 100.

## Workflow

1. Inspect before writing:
   - package manager: lock files and manifests
   - commands: `package.json`, `Makefile`, task runners, CI workflows
   - docs/specs/policies: `README.md`, `CONTRIBUTING.md`, `docs/`, `specs/`, `policies/`, `SECURITY.md`, `.github/`
   - conventions: current code patterns, test layout, generated files, legacy areas to avoid
2. Choose scope:
   - root `AGENTS.md`: repo-wide defaults
   - nested `AGENTS.md`: only when a subtree has different commands or rules
   - closest instruction file wins; keep narrower files shorter than root files
3. Write the smallest useful file.
4. Verify exact paths and commands exist.

## File Setup

- Create `AGENTS.md` at the repository root.
- If a Claude-compatible entrypoint is required, symlink `CLAUDE.md` to `AGENTS.md`.
- Do not maintain divergent `AGENTS.md` and `CLAUDE.md` copies.

## Default Sections

Use only sections that add non-obvious value.

````markdown
# Agent Instructions

## Package Manager
- Use **pnpm**: `pnpm install`

## Commands
| Task | Command |
|------|---------|
| Test file | `pnpm vitest run path/to/file.test.ts` |
| Lint file | `pnpm eslint path/to/file.ts` |

## External References
| Need | File |
|------|------|
| Setup | `CONTRIBUTING.md` |
| Architecture | `docs/architecture.md` |
| Security policy | `SECURITY.md` |

## Key Conventions
- Generated files: update with `pnpm generate`; do not edit by hand.

## Commit Attribution
AI commits MUST include:
```
Co-Authored-By: (the agent's name and attribution byline)
```
````

## Writing Rules

- Use headings, bullets, and tables; avoid paragraphs.
- Use repo-relative paths; avoid vague references like "see docs".
- Reference existing docs/specs/policies instead of copying them.
- List exact external files for setup, architecture, API specs, security, release, and policy docs when they exist.
- Prefer file-scoped test/lint/typecheck commands; include full builds only when no narrower command exists.
- Put commands in tables when there is more than one.
- Keep one rule per bullet.
- Keep rationale out unless it prevents a likely mistake.
- Do not restate linter, formatter, or typechecker config.
- Do not list installed skills or plugins.
- Do not include generic quality slogans.

## External Reference Rules

Good:

```markdown
## External References
| Need | File |
|------|------|
| API contract | `docs/api.md` |
| Release process | `docs/releasing.md` |
```

## Anti-Patterns

- welcome text, intros, conclusions, or pleasantries
- long prose explaining why instructions matter
- duplicated content from `README.md`, `CONTRIBUTING.md`, or policy docs
- project-wide commands when file-scoped commands are available
- nested `AGENTS.md` files that repeat root instructions

<!-- /vendor-file -->

<!-- vendor-file: agents-md/SOURCES.md -->
# Sources

This file tracks material synthesized into `agents-md`.

## Selected profile

- `skills/skill-writer/references/examples/workflow-process-skill.md`

Why: this skill is a repeatable authoring workflow with pre-inspection, scoped output, validation, and failure controls.

## Current source inventory

| Source | Type | Trust tier | Retrieved | Confidence | Contribution | Usage constraints | Notes |
|---|---|---|---|---|---|---|---|
| `AGENTS.md` | repo policy | canonical | 2026-05-04 | high | Requires `skill-writer`, concise prose, exact registration expectations | local repository authority | Highest-priority local instruction source |
| `README.md` | repo policy | canonical | 2026-05-04 | high | Skill layout, `SPEC.md` convention, public inventory style | local repository authority | Confirms canonical `skills/` tree |
| `CONTRIBUTING.md` | repo policy | canonical | 2026-05-04 | high | Local testing and contribution workflow | local repository authority | Used for validation expectations |
| `skills/skill-writer/SKILL.md` and references | local canonical | canonical | 2026-05-04 | high | Skill update workflow, source capture, authoring, validation | local repository authority | Primary authoring workflow |
| `https://agents.md/` | official format guide | canonical | 2026-05-04 | high | AGENTS.md purpose, common sections, nested files, closest-file precedence | public format guidance | Supports path-backed and scoped instructions |
| `https://developers.openai.com/codex/guides/agents-md` | official product docs | canonical | 2026-05-04 | high | Codex discovery order, global/project scopes, nested precedence, size cap, verification commands | OpenAI-specific behavior | Used only for compatibility guidance |
| `https://agentskills.io/specification` | official spec | canonical | 2026-05-04 | high | Skill frontmatter, progressive disclosure, focused references | skill format guidance | Supports concise runtime file shape |

## Decisions

1. Make external file enumeration a default AGENTS.md section when docs/specs/policies exist.
   Status: adopted
   Why: AGENTS.md should point agents to exact source files instead of copying policy or asking them to scan vague directories.

2. Prefer concise root files plus nested overrides.
   Status: adopted
   Why: official AGENTS.md and Codex docs both describe hierarchical instructions where narrower files override broader guidance.

3. Keep `CLAUDE.md` as a compatibility symlink when needed.
   Status: adopted
   Why: one canonical instruction file avoids divergent provider-specific copies.

4. Treat OpenAI `AGENTS.override.md` behavior as compatibility guidance, not a shared-repo default.
   Status: adopted
   Why: it is useful for Codex-specific overrides but can surprise other tools and humans if used as the main repo contract.

5. Cut prose and examples to a compact template.
   Status: adopted
   Why: instruction-following and truncation risks grow with long agent docs; the user explicitly requested minimal prose.

## Coverage matrix

| Dimension | Coverage status | Evidence |
|---|---|---|
| Repo inspection before writing | complete | local repo policy, `skill-writer` workflow |
| External docs/specs/policies enumeration | complete | user concern, AGENTS.md format guidance |
| Nested scope and precedence | complete | official AGENTS.md guide, OpenAI Codex docs |
| Prose minimization | complete | user concern, Agent Skills progressive disclosure |
| Command precision | complete | AGENTS.md examples, repo contribution conventions |
| CLAUDE.md compatibility | complete | existing skill behavior, local repo convention |
| Provider-specific variance | partial | OpenAI Codex docs covered; other tools deferred until a concrete repo need |

## Open gaps

1. Add provider-specific discovery notes only when a concrete repository or tool requires them.
2. Add durable before/after examples only if future changes regress into long prose or vague references.

## Stopping rationale

Further retrieval is currently low-yield. The source pack covers local repo policy, the official AGENTS.md format guide, OpenAI Codex discovery behavior, and the Agent Skills specification.

## Changelog

- 2026-05-04: Added source-backed external reference guidance, nested-scope rules, `SPEC.md`, and provenance.

<!-- /vendor-file -->

<!-- vendor-file: agents-md/SPEC.md -->
# AGENTS.md Specification

## Intent

`agents-md` creates and maintains compact repository instruction files for coding agents.

It should turn scattered repo norms into a short `AGENTS.md` index: commands, non-obvious conventions, and exact links to existing docs/specs/policies.

## Scope

In scope:

- Root `AGENTS.md` files.
- Nested `AGENTS.md` files for subtree-specific overrides.
- `CLAUDE.md` compatibility symlinks when needed.
- Concise command tables, external reference tables, and commit attribution rules.
- Removing duplicated prose from existing agent docs.

Out of scope:

- Rewriting the referenced docs themselves.
- Replacing `README.md`, `CONTRIBUTING.md`, policy docs, or architecture docs.
- Listing installed skills/plugins.
- Encoding linter or formatter rules already enforced by config.
- Maintaining divergent tool-specific copies of the same instructions.

## Users And Trigger Context

- Primary users: engineers and agents maintaining repository-level agent instructions.
- Should trigger for: create AGENTS.md, update AGENTS.md, maintain agent docs, set up CLAUDE.md, document repo agent conventions, reduce agent instruction prose.
- Should not trigger for: general docs writing, PR descriptions, code review, or creating reusable agent skills.

## Runtime Contract

- Inspect repo commands, configs, docs, specs, and policies before writing.
- Prefer exact repo-relative paths and command tables.
- Enumerate external files for setup, architecture, API specs, security, release, and policy docs when present.
- Keep root guidance broad and nested guidance narrow.
- Keep `AGENTS.md` under 60 lines when practical and under 100 lines always.
- Preserve the commit attribution section when the repo requires AI co-authorship.
- Use a `CLAUDE.md` symlink only for compatibility; avoid divergent copies.

## Source And Evidence Model

Authoritative sources:

- Repository instructions, especially root `AGENTS.md`.
- `README.md`, `CONTRIBUTING.md`, package manifests, CI workflows, and settings files.
- Existing project docs, specs, security docs, and policy files.
- Official AGENTS.md format guidance and OpenAI Codex discovery behavior.

Useful improvement sources:

- Repositories with concise, path-backed agent docs.
- Review feedback about stale commands, duplicated docs, or overlong instructions.
- Agent failures caused by missing exact file paths, command ambiguity, or nested instruction conflicts.

Do not store secrets, private customer data, or long copied policy text in examples.

## Reference Architecture

- `SKILL.md` contains the runtime checklist, template, and anti-patterns.
- `SPEC.md` contains this maintenance contract.
- `SOURCES.md` stores provenance, decisions, coverage, and gaps.
- `references/`, `scripts/`, and `assets/` are unused until repeated failures require focused lookup material.

## Evaluation

- Lightweight validation: check the generated file for line count, exact commands, exact external paths, no duplicated policy prose, and no vague "see docs" references.
- Trigger QA: verify create/update/CLAUDE.md requests trigger this skill, while generic docs and skill-authoring tasks do not.
- Holdout examples: one simple single-package repo, one monorepo with nested overrides, one repo with existing docs/specs/policies to enumerate.
- Acceptance gates: the resulting `AGENTS.md` is short, command-backed, path-backed, and free of redundant style rules.

## Known Limitations

- The skill relies on local file inspection; it cannot know private policy docs that are not present or supplied.
- Some agent tools have provider-specific discovery behavior; keep compatibility notes concise and avoid making one provider the default.
- Very large monorepos may need several nested files instead of a longer root file.

## Maintenance Notes

- Update `SKILL.md` when runtime sections, templates, or anti-patterns change.
- Update `SPEC.md` when scope, evaluation, or evidence policy changes.
- Update `SOURCES.md` when AGENTS.md discovery behavior or source-backed decisions change.
- Add focused references only when repeated failures cannot be fixed with the compact runtime checklist.

<!-- /vendor-file -->

<!-- vendor-file: code-review/SKILL.md -->
---
name: code-review
description: Perform code reviews following Sentry engineering practices. Use when reviewing pull requests, examining code changes, or providing feedback on code quality. Covers security, performance, testing, and design review.
---

# Sentry Code Review

Follow these guidelines when reviewing code for Sentry projects.

## Review Checklist

### Identifying Problems

Look for these issues in code changes:

- **Runtime errors**: Potential exceptions, null pointer issues, out-of-bounds access
- **Performance**: Unbounded O(n²) operations, N+1 queries, unnecessary allocations
- **Side effects**: Unintended behavioral changes affecting other components
- **Backwards compatibility**: Breaking API changes without migration path
- **ORM queries**: Complex Django ORM with unexpected query performance
- **Security vulnerabilities**: Injection, XSS, access control gaps, secrets exposure

### Design Assessment

- Do component interactions make logical sense?
- Does the change align with existing project architecture?
- Are there conflicts with current requirements or goals?

### Test Coverage

Every PR should have appropriate test coverage:

- Functional tests for business logic
- Integration tests for component interactions
- End-to-end tests for critical user paths

Verify tests cover actual requirements and edge cases. Avoid excessive branching or looping in test code.

### Long-Term Impact

Flag for senior engineer review when changes involve:

- Database schema modifications
- API contract changes
- New framework or library adoption
- Performance-critical code paths
- Security-sensitive functionality

## Feedback Guidelines

### Tone

- Be polite and empathetic
- Provide actionable suggestions, not vague criticism
- Phrase as questions when uncertain: "Have you considered...?"

### Approval

- Approve when only minor issues remain
- Don't block PRs for stylistic preferences
- Remember: the goal is risk reduction, not perfect code

## Common Patterns to Flag

### Python/Django

```python
# Bad: N+1 query
for user in users:
    print(user.profile.name)  # Separate query per user

# Good: Prefetch related
users = User.objects.prefetch_related('profile')
```

### TypeScript/React

```typescript
// Bad: Missing dependency in useEffect
useEffect(() => {
  fetchData(userId);
}, []);  // userId not in deps

// Good: Include all dependencies
useEffect(() => {
  fetchData(userId);
}, [userId]);
```

### Security

```python
# Bad: SQL injection risk
cursor.execute(f"SELECT * FROM users WHERE id = {user_id}")

# Good: Parameterized query
cursor.execute("SELECT * FROM users WHERE id = %s", [user_id])
```

## References

- [Sentry Code Review Guidelines](https://develop.sentry.dev/engineering-practices/code-review/)

<!-- /vendor-file -->

<!-- vendor-file: find-bugs/SKILL.md -->
---
name: find-bugs
description: Find bugs, security vulnerabilities, and code quality issues in local branch changes. Use when asked to review changes, find bugs, security review, or audit code on the current branch.
---

# Find Bugs

Review changes on this branch for bugs, security vulnerabilities, and code quality issues.

## Phase 1: Complete Input Gathering

1. Get the FULL diff: `git diff $(gh repo view --json defaultBranchRef --jq '.defaultBranchRef.name')...HEAD`
2. If output is truncated, read each changed file individually until you have seen every changed line
3. List all files modified in this branch before proceeding

## Phase 2: Attack Surface Mapping

For each changed file, identify and list:

* All user inputs (request params, headers, body, URL components)
* All database queries
* All authentication/authorization checks
* All session/state operations
* All external calls
* All cryptographic operations

## Phase 3: Security Checklist (check EVERY item for EVERY file)

* [ ] **Injection**: SQL, command, template, header injection
* [ ] **XSS**: All outputs in templates properly escaped?
* [ ] **Authentication**: Auth checks on all protected operations?
* [ ] **Authorization/IDOR**: Access control verified, not just auth?
* [ ] **CSRF**: State-changing operations protected?
* [ ] **Race conditions**: TOCTOU in any read-then-write patterns?
* [ ] **Session**: Fixation, expiration, secure flags?
* [ ] **Cryptography**: Secure random, proper algorithms, no secrets in logs?
* [ ] **Information disclosure**: Error messages, logs, timing attacks?
* [ ] **DoS**: Unbounded operations, missing rate limits, resource exhaustion?
* [ ] **Business logic**: Edge cases, state machine violations, numeric overflow?

## Phase 4: Verification

For each potential issue:

* Check if it's already handled elsewhere in the changed code
* Search for existing tests covering the scenario
* Read surrounding context to verify the issue is real

## Phase 5: Pre-Conclusion Audit

Before finalizing, you MUST:

1. List every file you reviewed and confirm you read it completely
2. List every checklist item and note whether you found issues or confirmed it's clean
3. List any areas you could NOT fully verify and why
4. Only then provide your final findings

## Output Format

**Prioritize**: security vulnerabilities > bugs > code quality

**Skip**: stylistic/formatting issues

For each issue:

* **File:Line** - Brief description
* **Severity**: Critical/High/Medium/Low
* **Problem**: What's wrong
* **Evidence**: Why this is real (not already fixed, no existing test, etc.)
* **Fix**: Concrete suggestion
* **References**: OWASP, RFCs, or other standards if applicable

If you find nothing significant, say so - don't invent issues.

Do not make changes - just report findings. I'll decide what to address.

<!-- /vendor-file -->

