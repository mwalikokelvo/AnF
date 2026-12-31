# Verifier guide: real-browser evidence with Chrome DevTools MCP

The verifier checks a change in a real browser, not by reading code and
guessing. The tool is [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp)
(`chrome-devtools-mcp`, verified here at v1.15.0, 2026-12-07): an MCP server
that drives a live Chrome and exposes console, network, traces, heap and
Lighthouse as agent tools. One host in the research called it "the measuring
tape" and uses it in CI to fail on new warnings/errors.

## 1. Invoke it

Requirements: Node.js 22.12+ and a Chrome binary. On this VM there is no
system Chrome; use the headless Chromium from the Playwright cache:

```
~/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome
```

MCP client config (the verifier's config — pin the version you trialled;
`@latest` drifts):

```json
{
  "mcpServers": {
    "chrome-devtools": {
      "command": "npx",
      "args": [
        "-y", "chrome-devtools-mcp@1.15.0",
        "--headless",
        "--isolated",
        "--executable-path", "/home/hatch/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
        "--viewport", "1280x800",
        "--usageStatistics=false",
        "--performanceCrux=false",
        "--chromeArg=--no-sandbox",
        "--chromeArg=--disable-dev-shm-usage",
        "--workspace=<absolute path to the evidence directory>"
      ]
    }
  }
}
```

Why each non-obvious flag:

- `--isolated` — fresh temporary profile, auto-deleted when the browser
  closes. See rule 2; never verify against a reused profile.
- `--executable-path` — points at the Chromium binary above (the server
  otherwise looks for system Chrome, which is not installed here).
- `--chromeArg=--no-sandbox` — required when running as root; Chrome refuses
  to start as root without it.
- `--performanceCrux=false` — stops performance traces sending page URLs to
  Google's CrUX API.
- `--usageStatistics=false` (or `CI=1` /
  `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS=1`) — no usage telemetry.
- `--workspace=<evidence dir>` — without MCP roots negotiated, the server may
  only write files under the OS temp dir; this is what lets
  `performance_stop_trace` save the raw trace into the evidence directory.

If the MCP client cannot run the server, the same server can be driven over
stdio with a small JSON-RPC client (the Dec 7 trial used
`mcp-trial-client.mjs`: `initialize` → `tools/list` → `new_page` →
`list_console_messages` / `list_network_requests` /
`performance_start_trace` / `performance_stop_trace` /
`performance_analyze_insight` → `evaluate_script`). That client is not in
this repo; ask the coordinator for the trial copy if you need it.

## 2. Fresh-profile rule

Every verification run uses `--isolated` (a fresh temporary profile) and a
freshly served copy of the app/staging build. No cookies, no storage, no
extensions, no cached state from an earlier run. If a defect only reproduces
with state, say so explicitly and re-check from a fresh profile after the fix
anyway — the fresh run is the result of record.

## 3. What evidence to capture

For each page under verification, capture all four and keep the raw output on
disk (rule 4):

1. **Console** — `list_console_messages`, plus `get_console_message` for any
   error / warning / issue to get the affected node or stack. Pass bar: zero
   errors, zero new warnings/issues vs the pre-change baseline. (Trial:
   a "form field should have an id or name" issue, count 37, was a real
   defect; a "Deprecated API for given entry type" warning stayed
   unattributed — record it, don't guess its cause.)
2. **Network** — `list_network_requests`. Pass bar: zero failed requests
   (non-2xx/3xx). Record the request count and any request that is not 200.
3. **One real performance number** — `performance_start_trace` (with
   `reload: true`), then `performance_stop_trace`, then
   `performance_analyze_insight` for `LCPBreakdown` (and `CLSCulprits` if CLS
   > 0.1). Record LCP in ms and CLS. Good: LCP < 2.5 s, CLS ≤ 0.1.
   (Trial: LCP 341–761 ms across runs on a shared VM — quote the number with
   the run; CLS 0.17 reproduced on all three runs, "needs improvement".)
   Note: with `autoStop: true` the start call returns the summary inline and
   there is no active trace left to stop; to keep the raw trace file, start
   with `autoStop: false` and stop explicitly with `filePath`.
4. **A functional check in the page** — `evaluate_script` driving one real
   user flow on that page (e.g. search for a word, submit a form) and
   asserting the visible result. Then re-list console messages: the flow must
   not add new ones.

Page-scoped tools need a numeric `pageId` (page-id routing defaults on).
Get it from `list_pages` — it renders pages as markdown
(`N: <title> (<url>) [selected]`); use the selected line's number.
The insight-set id for `performance_analyze_insight` (e.g. `NAVIGATION_0`)
is in the stop-trace summary text under "Available insight sets".

## 4. Disk paths + summaries (token-burn rule)

Raw traces, console dumps and network lists are large. **Never paste them
into chat, a PR description, or a review comment.** Write every raw tool
result to files under an evidence directory (e.g.
`evidence/<trial-name>/raw/<tool>.json`, raw trace as `<trial-name>/trace.json.gz`)
and report only a short summary: console errors/warnings/issues with counts,
failed network requests with URLs + status, LCP/CLS numbers, and the
functional check's outcome. A reviewer who wants the raw trace follows the
disk path.

## 5. Re-check after a fix

A fix is not verified until the same checks run again, from a fresh profile,
against the fixed build:

1. Run the full check (rule 3) on the pre-fix build; record the baseline.
2. Make the fix (full scope, no excess code/writing where less does the same job).
3. Re-run the full check on the fixed build. The defect's console/network
   entry must be gone, no new console messages may appear, and the
   performance number must not regress.
4. If the re-check finds a second defect, fix that too only if it is small
   and in scope; otherwise record it as a follow-up with its evidence path
   and stop — do not keep expanding the change.

## 6. CI (proposal, not implemented)

A CI job that runs this check and fails on new console errors is proposed,
not yet implemented: it needs the check script committed to the repo, a
Chrome-for-Testing install in the runner, and a served staging build per
repo — none of which exists yet. Do not add a workflow file speculatively;
the sketch is held with the Dec 7 trial notes. Workflow files (`.github/workflows/*`)
can only be added by the user's hand (the GitHub App has no workflows
permission), so a CI addition goes through him in any case.
