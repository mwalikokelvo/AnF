## Summary

<!-- Briefly describe what this pull request changes, fixes, or adds. -->

## Motivation & Context

<!-- Why is this change necessary? Fixes #(issue-number) -->

## Prompt Pyramid (AGENTS.md §16 — required, `none — reason` beats blank)

- **Outcome** (finished thing, not steps):
- **Pass / fail** (observable acceptance + non-goals):
- **Research evidence** (repo/prior study/source cited; mark `UNVERIFIED`):
- **Interview** (what was asked, or `none — nothing material unclear`):
- **Examples / taste** (real example/anti-example, or `none — mechanical`):

<!-- Massive prompts, ALL-CAPS/IMPORTANT pressure, "think hard" / "don't be lazy" do not substitute for any line above. -->

## Platform(s) Affected

- [ ] Windows (Tauri)
- [ ] macOS (NotchBuddy)
- [ ] Linux (Tauri / Layer-shell)
- [ ] Android
- [ ] Core Engine / Crates (`_core`, `anf-vault`, `contracts`)

## Proof pack (review reads this first, not only the diff)

<!-- Token-lean: core journey only. Paste the actual output, not a claim. -->

- **Test output** (command + result lines):
- **Core journey** (what was run end-to-end, or `none — no user surface, reason`):
- **Screenshot** (UI changes: before/after; else `none — no UI change`):
- **UNVERIFIED** (anything not proven here, named plainly):
- **Proof-pack manifest** (UI/core-journey changes: fresh `proof-pack/manifest.json` + artifact in this PR, or explicit waiver in the manifest; the gate fails a checkbox alone):

## Verification Steps

<!-- How did you test your changes? Include commands, tests run, or visual confirmation. -->

1. 
2. 

## Screenshots / Video (if applicable)

<!-- Add before/after screenshots or GIFs for UI changes -->

## Checklist

- [ ] My code builds cleanly (`npm run build` in `windows/` or `xcodegen && xcodebuild` on macOS)
- [ ] Existing and new unit tests pass (`cargo test` / test suites)
- [ ] I haven't added telemetry, trackers, or plain-text secrets
- [ ] Documentation / comments updated if necessary
- [ ] Prompt Pyramid lines above are filled (no blanks, no pressure-as-evidence)
- [ ] Proof pack above is filled with real output; corrections in this PR became a lint rule/type/test, not only prose
- [ ] Ban config / escape hatch / baseline changes (if any) have independent non-author review
