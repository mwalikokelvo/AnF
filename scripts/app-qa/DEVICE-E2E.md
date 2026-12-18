# Device E2E — one named journey, one evidence bundle, one honest verdict

Dev-only. Nothing here ships in any app, and no model drives anything: a task
spec carries a one-sentence human `intent`, the runtime executes only a fixed
step vocabulary, and the verdict comes from device state re-read **after** the
steps. Steps finishing is not a pass — a driver that navigates around a bug
and says "done" has tested nothing.

Why it exists: AnF already has emulator launch CI and an instrumentation
upgrade journey, but AnFSpanish's real Android app is never installed or
launched by any automation (its Android CI is a stub-frontend compile check)
and AnFBooks has no repeatable launch proof. That is where "device
UNVERIFIED" keeps coming from. This turns it into one command with evidence a
reviewer can judge without the device.

## Run it

```bash
python3 scripts/app-qa/device_e2e.py doctor                    # read-only, ordered fixes
python3 scripts/app-qa/device_e2e.py list
python3 scripts/app-qa/device_e2e.py run spanish-launch-relaunch
python3 scripts/app-qa/device_e2e.py run anf-launch --serial <from: adb devices>
# emulator (or .test package) only, install over the top first:
python3 scripts/app-qa/device_e2e.py run spanish-launch-relaunch \
    --apk path/to/app.apk --confirm-install
```

Needs `adb` on PATH (or `--adb <path>` / `$ADB`), Python 3.10+, no packages.
`--apk` also needs `aapt2` (Android build-tools), because the APK's own
package name is read and must match the task — a filename is not evidence.

Before a physical-device run: unlock the phone, save anything open in the app
(`relaunch` force-stops our own package, exactly like swiping it away and
more; data is kept, unsaved in-memory state may not be), and expect the app to
come to the front. Several devices attached means `--serial` is required, so
the harness can never act on the wrong one.

## Verdicts and exit codes

| Verdict | Exit | Meaning |
|---|---|---|
| `PASS` | 0 | Steps ran **and** the oracle re-read the device: our package in the foreground, process alive, named UI present, no crash/ANR since the run started. |
| `FAIL` | 1 | Something real is wrong, or a cap was hit, or the oracle could not prove its check (a logcat that fills the scan cap cannot prove "no crash"). |
| `BLOCKED_TREE` | 2 | The app exposes no named UI nodes to uiautomator (a bare WebView does this). **Not a pass**, and not a reason to tap coordinates: the next slice for that app is instrumentation tests in the AnF style. The screenshot is still in the bundle. |
| `NO_DEVICE` | 3 | Nothing attached. |
| `BLOCKED` | 4 | Preflight refusal: unauthorized, several devices, app not installed, install not allowed here, evidence path inside a git work tree. |
| invalid spec | 5 | The task file was rejected before any device was touched. |

A PASS proves this named journey on this named device and build. It proves
nothing about taste, voice quality, reading feel or whether a book sounds
right — those stay the user's ears and eyes.

## What it cannot do (enforced in code, tested)

- **Our apps only**: `com.coucou.workspace`, `com.alwaysnforever.anfspanish`,
  `com.thingsbook.library.test`. No third-party app is reachable, so no
  messaging/social/banking automation and no terms-of-service question.
- **ADB is an allowlist of exact argv patterns**, checked on every command
  including its own. No arbitrary shell, no text input, no uninstall, no
  clear-data, no permission grants, no settings writes, no keyevent but
  Back, no `logcat -c`, no serial-number property. Commands are argv lists,
  never shell strings, so spec or screen text is never interpolated anywhere.
- **No coordinates in a spec.** A tap names a node (`text` / `content_desc` /
  `resource_id`, exact match, our package only). Immediately before acting it
  takes a **fresh** dump — an earlier tree is evidence, never a targeting
  source — and requires exactly one match that is clickable, enabled, not a
  password field and not an editable. The tap point is that node's centre.
  Ambiguous or missing fails closed with the dump kept.
- **The app lock is enforced, not promised.** The foreground package is
  re-read before every observation and action, again immediately before a
  tap, and again after it. Another app in front means nothing is dumped,
  screenshotted or tapped; a tap that leaves our app fails the run instead of
  being followed.
- **Installs are narrow**: `install -r` only (over the top, data kept), only
  on an emulator or a `.test` package, only with `--confirm-install`, only
  when the APK's real package matches. A real package on a physical device
  is refused — the user installs releases himself, and never uninstall-first.
- **Caps**: 24 steps, 180 s per run by default (10–600), dump/screenshot byte
  caps, a bounded logcat scan. No action retries (one bounded re-dump if uiautomator was mid-animation), no unbounded loop, no self-healing
  around the bug we wanted caught.
- **No network at all.** The file imports no network module (a test keeps it
  that way), so a screenshot cannot be sent to a model or anywhere else by
  the harness.

## Evidence and privacy

Bundles default to `~/anf-device-evidence/<utc>-<task>/` and any path inside a
git work tree is refused. A bundle holds `manifest.json` (spec SHA-256, app
version, device model/Android, **serial as a SHA-256 hash only**, per-step
verdicts and timings, oracle results), `report.md`, step PNGs, UI XML with
password and editable-field text blanked, and `crash-excerpt.txt` filtered to
the task's package — never a full logcat. Folders are created private where
the OS allows.

Screenshots and UI trees of a real phone are private: never committed, never
a CI artifact, never pasted into a PR, never sent to a model. What may be
shared from a run is the verdict, the reason, counts, versions and timings.
Delete old bundles when they stop being useful; they are a record of a screen.

## Tasks, and adding one

`device-tasks.json` holds `spanish-launch-relaunch`, `books-test-launch` and
`anf-launch` (the control CI already proves). v1 is launch/relaunch plus
evidence only, deliberately: until a first real dump shows what nodes each
WebView/Tauri surface actually exposes, a reading or Level-0 journey would be
a guess wearing a test's clothes.

A new task is `{id, intent, package, steps, oracle}`. Steps: `launch`,
`relaunch`, `wait_foreground` (`timeout_s`), `screenshot` / `ui_dump`
(`label`), `assert_node` / `tap_node` (`by`, `equals`), `back`,
`assert_no_crash`. The oracle must check something. Write the intent as the
outcome a person cares about, keep journeys short and named, and prefer a
`resource_id` or `content_desc` over visible text that copy edits will move.
Exploratory and soak runs are a different mode and do not belong in this gate.

## Tests and CI

```bash
python3 -m unittest discover -s scripts/app-qa -p 'test_device_e2e.py'
```

Fake-ADB tests go through the real allowlist, guards and oracle; only the wire
is fake. `.github/workflows/device-e2e-unit.yml` runs exactly that, path-
filtered to these files, on a plain Ubuntu runner — no emulator, no APK, no
device, and deliberately not added to `android.yml`'s paths. **Harness green
in CI is not app green.** Until a real bundle exists, every app here is device
UNVERIFIED, and the harness's own real-device behaviour (uiautomator dump
shape, `dumpsys` foreground line, launcher resolution on each Android
version) is UNVERIFIED too.

## Queued after the first real dumps

1. Per app, from evidence: named-node journeys (Spanish Level-0 open, Books
   open-a-book) where the tree is rich, AnF-style instrumentation where it is
   not.
2. Desk post-action verification with structured verdicts; its ceiling — one
   human-approved, re-validated tap — does not move.
3. KevoRoom may later ingest verdict + counts only, never screenshots.
4. Never: a shipped cross-app agent, cloud-vision phone control, a device-
   control MCP server, coordinate specs, a self-healing gate.

Patterns studied (not copied, nothing installed) from Android test-agent
research: stale-index guards, XML-first pre-action checks, a doctor with
ordered fixes, turn caps, trace bundles — and, from its open issues, what to
refuse: an unenforced app lock, raw shell, screen text reaching a shell, and
a benchmark percentage standing in for an oracle.
