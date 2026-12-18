#!/usr/bin/env python3
"""Dev-only, deterministic Android device-E2E harness for the Always&Forever apps.

One named task in, one evidence bundle and one honest verdict out:

    PASS | FAIL | BLOCKED_TREE | BLOCKED | NO_DEVICE

There is no model anywhere in this file. A task spec carries a one-sentence
human ``intent`` for the reader, but the runtime only ever executes the
fixed step vocabulary below, and the verdict only ever comes from device
state re-read after the steps (the oracle) -- steps finishing is not a pass.
That split is the whole point: an agent that navigates *around* a bug and
reports "done" has tested nothing.

Safety shape (enforced in code, not just documented):

* Own apps only. The package must be one of ``ALLOWED_PACKAGES``; there is
  no way to point this at a third-party app.
* ADB is an allowlist, never a shell. Every argv is checked against exact
  patterns before it runs; there is no arbitrary-shell step in the spec
  format, no text input, no spec coordinates, and uninstall / clear-data /
  permission-grant simply do not exist here. ``subprocess`` is always
  called with an argv list, never a shell string, so nothing from a spec or
  from the screen is ever interpolated into a command line.
* Enforced app lock. Before every observation or action the foreground
  package is re-read from the device and must be the task's package, and a
  tap that leaves the app fails the run. A flag that only launches the app
  once and then trusts the driver is not a control.
* Stale-index guard. Nothing is cached between steps: a tap always takes a
  fresh UI dump immediately before acting, re-finds its node in that dump,
  and re-checks eligibility (unique, own package, clickable, enabled, not
  a password field, not an editable) in the XML before any coordinate
  exists. Coordinates are only ever the centre of that one matched node.
  Ambiguous or missing is fail-closed, with the dump kept as evidence.
* An empty UI tree is ``BLOCKED_TREE``, never a pass. If a WebView/Tauri
  surface exposes nothing to uiautomator, the honest answer is that this
  harness cannot judge it and instrumentation tests are the next slice --
  not coordinate tapping.
* Installs are narrow: ``install -r`` (over the top, data kept) only, only
  on an emulator or a ``.test`` package, only with ``--confirm-install``,
  and only after the APK's own package name has been read with aapt2 and
  matches the task. A real package on a physical device is refused: the
  user installs releases himself.
* Evidence stays off the repo and off the network. Bundles default to
  ``~/anf-device-evidence/``, any output path inside a git work tree is
  refused, the device serial is stored only as a SHA-256 hash, password
  and editable-field text is blanked in saved UI XML, and the crash excerpt
  is filtered to the task's package (never a full logcat). This file
  imports no network module at all (a test keeps it that way), so a
  screenshot cannot be sent anywhere by the harness.
* Hard caps: steps per task, wall-clock per run, bytes per dump/screenshot,
  lines scanned from logcat. No unbounded loops.

Standard library only. Nothing here ships in any app. See DEVICE-E2E.md.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

# --------------------------------------------------------------------------
# Constants: the ceiling of this tool, in one place.
# --------------------------------------------------------------------------

ALLOWED_PACKAGES = frozenset(
    {
        "com.coucou.workspace",  # AnF
        "com.alwaysnforever.anfspanish",  # AnFSpanish
        "com.thingsbook.library.test",  # AnFBooks side-by-side test app
    }
)

PASS = "PASS"
FAIL = "FAIL"
BLOCKED_TREE = "BLOCKED_TREE"
BLOCKED = "BLOCKED"
NO_DEVICE = "NO_DEVICE"

EXIT_CODES = {PASS: 0, FAIL: 1, BLOCKED_TREE: 2, NO_DEVICE: 3, BLOCKED: 4}

MAX_STEPS = 24
DEFAULT_MAX_SECONDS = 180
MIN_MAX_SECONDS = 10
MAX_MAX_SECONDS = 600
ADB_TIMEOUT_SECONDS = 30
INSTALL_TIMEOUT_SECONDS = 180
MAX_DUMP_BYTES = 5 * 1024 * 1024
MAX_SCREENSHOT_BYTES = 20 * 1024 * 1024
LOGCAT_LINES = 20000
MAX_CRASH_LINES = 50

PACKAGE_RE = re.compile(r"^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$")
SERIAL_RE = re.compile(r"^[A-Za-z0-9._:-]+$")
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
LABEL_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")
COMPONENT_RE = re.compile(
    r"^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+/"
    r"\.?[a-zA-Z][a-zA-Z0-9_$]*(\.[a-zA-Z][a-zA-Z0-9_$]*)*$"
)
BOUNDS_RE = re.compile(r"^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$")

DEVICE_PROPS = (
    "ro.product.model",
    "ro.build.version.release",
    "ro.build.version.sdk",
    "ro.kernel.qemu",
    "ro.hardware",
)

# Step vocabulary: name -> (required keys, optional keys). Anything else --
# a shell step, a text-input step, x/y coordinates, a stray key -- is
# rejected at load time, before a device is even looked for.
STEP_KEYS = {
    "launch": (frozenset(), frozenset()),
    "relaunch": (frozenset(), frozenset()),
    "wait_foreground": (frozenset(), frozenset({"timeout_s"})),
    "screenshot": (frozenset(), frozenset({"label"})),
    "ui_dump": (frozenset(), frozenset({"label"})),
    "assert_node": (frozenset({"by", "equals"}), frozenset()),
    "tap_node": (frozenset({"by", "equals"}), frozenset()),
    "back": (frozenset(), frozenset()),
    "assert_no_crash": (frozenset(), frozenset()),
}
NODE_SELECTORS = {"text": "text", "content_desc": "content-desc", "resource_id": "resource-id"}
ORACLE_KEYS = frozenset(
    {"foreground_package", "pid_alive", "no_crash_since_start", "min_informative_nodes"}
)
# Steps that may only run while the task's own app is in the foreground.
FOREGROUND_STEPS = frozenset({"screenshot", "ui_dump", "assert_node", "tap_node", "back"})

DEFAULT_TASKS = Path(__file__).resolve().parent / "device-tasks.json"


class SpecError(ValueError):
    """A task file that must never reach a device."""


class BlockedError(RuntimeError):
    def __init__(self, verdict: str, reason: str):
        super().__init__(reason)
        self.verdict = verdict
        self.reason = reason


# --------------------------------------------------------------------------
# Task specs
# --------------------------------------------------------------------------


def validate_tasks(data) -> list[dict]:
    if not isinstance(data, dict) or set(data) != {"tasks"}:
        raise SpecError('task file must be exactly {"tasks": [...]}')
    tasks = data["tasks"]
    if not isinstance(tasks, list) or not tasks:
        raise SpecError("tasks must be a non-empty list")
    seen = set()
    for task in tasks:
        _validate_task(task)
        if task["id"] in seen:
            raise SpecError(f"duplicate task id {task['id']!r}")
        seen.add(task["id"])
    return tasks


def _validate_task(task) -> None:
    if not isinstance(task, dict) or set(task) != {"id", "intent", "package", "steps", "oracle"}:
        raise SpecError("each task needs exactly id, intent, package, steps, oracle")
    if not isinstance(task["id"], str) or not ID_RE.match(task["id"]):
        raise SpecError(f"bad task id {task['id']!r}")
    intent = task["intent"]
    if not isinstance(intent, str) or not 1 <= len(intent.strip()) <= 200:
        raise SpecError(f"{task['id']}: intent is one human sentence, 1-200 characters")
    if task["package"] not in ALLOWED_PACKAGES:
        raise SpecError(
            f"{task['id']}: package {task['package']!r} is not one of our own apps "
            f"({', '.join(sorted(ALLOWED_PACKAGES))})"
        )
    steps = task["steps"]
    if not isinstance(steps, list) or not 1 <= len(steps) <= MAX_STEPS:
        raise SpecError(f"{task['id']}: 1-{MAX_STEPS} steps (hard cap)")
    for index, step in enumerate(steps):
        _validate_step(task["id"], index, step)
    oracle = task["oracle"]
    if not isinstance(oracle, dict) or set(oracle) != ORACLE_KEYS:
        raise SpecError(f"{task['id']}: oracle needs exactly {sorted(ORACLE_KEYS)}")
    for key in ("foreground_package", "pid_alive", "no_crash_since_start"):
        if not isinstance(oracle[key], bool):
            raise SpecError(f"{task['id']}: oracle.{key} must be true or false")
    nodes = oracle["min_informative_nodes"]
    if not isinstance(nodes, int) or isinstance(nodes, bool) or not 0 <= nodes <= 500:
        raise SpecError(f"{task['id']}: oracle.min_informative_nodes must be an integer 0-500")
    if not any(oracle[k] for k in ORACLE_KEYS):
        raise SpecError(f"{task['id']}: an oracle that checks nothing cannot pass anything")


def _validate_step(task_id: str, index: int, step) -> None:
    where = f"{task_id} step {index}"
    if not isinstance(step, dict) or "do" not in step:
        raise SpecError(f"{where}: each step is an object with a 'do' name")
    name = step["do"]
    if name not in STEP_KEYS:
        raise SpecError(
            f"{where}: {name!r} is not a step this harness has "
            f"({', '.join(sorted(STEP_KEYS))}); there is no shell, text-input "
            "or coordinate step by design"
        )
    required, optional = STEP_KEYS[name]
    keys = set(step) - {"do"}
    if not required <= keys or not keys <= required | optional:
        raise SpecError(f"{where}: {name} takes {sorted(required | optional) or 'no keys'}, got {sorted(keys)}")
    if "label" in step and not (isinstance(step["label"], str) and LABEL_RE.match(step["label"])):
        raise SpecError(f"{where}: label must be lowercase letters, digits and dashes")
    if "timeout_s" in step:
        timeout = step["timeout_s"]
        if not isinstance(timeout, int) or isinstance(timeout, bool) or not 1 <= timeout <= 60:
            raise SpecError(f"{where}: timeout_s must be an integer 1-60")
    if name in ("assert_node", "tap_node"):
        if step["by"] not in NODE_SELECTORS:
            raise SpecError(f"{where}: by must be one of {sorted(NODE_SELECTORS)}")
        if not isinstance(step["equals"], str) or not 1 <= len(step["equals"]) <= 200:
            raise SpecError(f"{where}: equals must be a non-empty string up to 200 characters")


def load_tasks(path: Path) -> list[dict]:
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SpecError(f"cannot read task file {path}: {exc}") from exc
    return validate_tasks(data)


def spec_hash(task: dict) -> str:
    canonical = json.dumps(task, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


# --------------------------------------------------------------------------
# ADB, as an allowlist
# --------------------------------------------------------------------------


def _is_package(value) -> bool:
    return isinstance(value, str) and value in ALLOWED_PACKAGES


def _is_int(value, low=0, high=100000) -> bool:
    return isinstance(value, str) and value.isdigit() and low <= int(value) <= high


def adb_argv_allowed(argv: list[str]) -> bool:
    """Exact-pattern allowlist for everything after ``adb [-s serial]``.

    This runs on every command, including the ones this file builds itself,
    so a future edit cannot quietly grow a shell. Note what is absent:
    uninstall, pm clear, pm grant, input text, any keyevent but Back, rm,
    settings, and any free-form ``shell`` tail.
    """
    if not argv or not all(isinstance(a, str) for a in argv):
        return False
    if argv in (["devices"], ["get-state"], ["version"]):
        return True
    if len(argv) == 3 and argv[:2] == ["install", "-r"]:
        return argv[2].endswith(".apk") and not argv[2].startswith("-")
    if argv == ["exec-out", "screencap", "-p"]:
        return True
    if argv == ["exec-out", "uiautomator", "dump", "/dev/tty"]:
        return True
    if argv == ["logcat", "-d", "-t", str(LOGCAT_LINES), "-v", "epoch"]:
        return True
    if argv[0] != "shell":
        return False
    rest = argv[1:]
    if len(rest) == 2 and rest[0] == "getprop":
        return rest[1] in DEVICE_PROPS
    if rest == ["date", "+%s"]:
        return True
    if rest == ["dumpsys", "activity", "activities"]:
        return True
    if len(rest) == 3 and rest[:2] == ["pm", "path"]:
        return _is_package(rest[2])
    if len(rest) == 3 and rest[:2] == ["dumpsys", "package"]:
        return _is_package(rest[2])
    if len(rest) == 2 and rest[0] == "pidof":
        return _is_package(rest[1])
    if len(rest) == 3 and rest[:2] == ["am", "force-stop"]:
        return _is_package(rest[2])
    if len(rest) == 5 and rest[:4] == ["am", "start", "-W", "-n"]:
        component = rest[4]
        return bool(COMPONENT_RE.match(component)) and _is_package(component.split("/", 1)[0])
    if len(rest) == 9 and rest[:8] == [
        "cmd", "package", "resolve-activity", "--brief",
        "-a", "android.intent.action.MAIN",
        "-c", "android.intent.category.LAUNCHER",
    ]:
        return _is_package(rest[8])
    if len(rest) == 4 and rest[:2] == ["input", "tap"]:
        return _is_int(rest[2]) and _is_int(rest[3])
    if rest == ["input", "keyevent", "4"]:  # Back, and only Back
        return True
    return False


@dataclass
class AdbResult:
    returncode: int
    stdout: bytes
    stderr: bytes

    @property
    def text(self) -> str:
        return self.stdout.decode("utf-8", errors="replace")


def _subprocess_transport(argv: list[str], timeout: int) -> AdbResult:
    try:
        done = subprocess.run(argv, capture_output=True, timeout=timeout, check=False)
    except subprocess.TimeoutExpired:
        return AdbResult(124, b"", b"adb command timed out")
    except OSError as exc:
        return AdbResult(127, b"", str(exc).encode("utf-8", errors="replace"))
    return AdbResult(done.returncode, done.stdout, done.stderr)


class Adb:
    """The only door to the device. ``transport`` is injectable for tests."""

    def __init__(self, adb_path: str = "adb", serial: str | None = None, transport=None):
        if serial is not None and not SERIAL_RE.match(serial):
            raise BlockedError(BLOCKED, "device serial has characters adb serials do not have")
        self.adb_path = adb_path
        self.serial = serial
        self.transport = transport or _subprocess_transport
        self.remaining = None  # set by a run: seconds of wall-clock budget left

    def run(self, argv: list[str], timeout: int = ADB_TIMEOUT_SECONDS) -> AdbResult:
        if not adb_argv_allowed(argv):
            raise BlockedError(BLOCKED, f"refused a command outside the adb allowlist: {argv[:3]}...")
        if self.remaining is not None:
            left = self.remaining()
            if left <= 0:
                raise BlockedError(FAIL, "run wall-clock cap reached; stopping, not retrying")
            timeout = min(timeout, max(1, int(left + 0.999)))
        full = [self.adb_path]
        if self.serial and argv != ["devices"]:
            full += ["-s", self.serial]
        return self.transport(full + argv, timeout)

    # -- read-only probes ---------------------------------------------------
    def devices(self) -> list[tuple[str, str]]:
        result = self.run(["devices"])
        found = []
        for line in result.text.splitlines()[1:]:
            parts = line.split()
            if len(parts) >= 2 and SERIAL_RE.match(parts[0]):
                found.append((parts[0], parts[1]))
        return found

    def state(self) -> str:
        return self.run(["get-state"]).text.strip()

    def prop(self, name: str) -> str:
        return self.run(["shell", "getprop", name]).text.strip()

    def device_epoch(self) -> int | None:
        text = self.run(["shell", "date", "+%s"]).text.strip()
        return int(text) if text.isdigit() else None

    def installed(self, package: str) -> bool:
        result = self.run(["shell", "pm", "path", package])
        return result.returncode == 0 and result.text.strip().startswith("package:")

    def version(self, package: str) -> dict:
        text = self.run(["shell", "dumpsys", "package", package]).text
        name = re.search(r"versionName=(\S+)", text)
        code = re.search(r"versionCode=(\d+)", text)
        return {
            "version_name": name.group(1) if name else None,
            "version_code": int(code.group(1)) if code else None,
        }

    def launcher_component(self, package: str) -> str | None:
        text = self.run(
            [
                "shell", "cmd", "package", "resolve-activity", "--brief",
                "-a", "android.intent.action.MAIN",
                "-c", "android.intent.category.LAUNCHER", package,
            ]
        ).text
        for line in text.splitlines():
            line = line.strip()
            if COMPONENT_RE.match(line) and line.split("/", 1)[0] == package:
                return line
        return None

    def foreground_package(self) -> str | None:
        return parse_foreground(self.run(["shell", "dumpsys", "activity", "activities"]).text)

    def pid(self, package: str) -> int | None:
        text = self.run(["shell", "pidof", package]).text.strip().split()
        return int(text[0]) if text and text[0].isdigit() else None

    def ui_xml(self) -> bytes:
        return self.run(["exec-out", "uiautomator", "dump", "/dev/tty"]).stdout

    def screenshot(self) -> bytes:
        return self.run(["exec-out", "screencap", "-p"]).stdout

    def logcat(self) -> str:
        result = self.run(["logcat", "-d", "-t", str(LOGCAT_LINES), "-v", "epoch"])
        if result.returncode != 0:
            raise BlockedError(
                FAIL,
                f"logcat could not be read (adb exit {result.returncode}); "
                "an unread log is not proof that nothing crashed",
            )
        return result.text

    # -- the few actions ----------------------------------------------------
    def start(self, component: str) -> AdbResult:
        return self.run(["shell", "am", "start", "-W", "-n", component])

    def force_stop(self, package: str) -> AdbResult:
        return self.run(["shell", "am", "force-stop", package])

    def tap(self, x: int, y: int) -> AdbResult:
        return self.run(["shell", "input", "tap", str(int(x)), str(int(y))])

    def back(self) -> AdbResult:
        return self.run(["shell", "input", "keyevent", "4"])

    def install_over(self, apk: Path) -> AdbResult:
        return self.run(["install", "-r", str(apk)], timeout=INSTALL_TIMEOUT_SECONDS)


def parse_foreground(dumpsys: str) -> str | None:
    """Foreground package from ``dumpsys activity activities``, or None.

    None means "could not prove it", and every caller treats that as a
    failure, never as permission.
    """
    patterns = (
        r"topResumedActivity=ActivityRecord\{[^}]*\s([a-zA-Z][\w.]*)/",
        r"mResumedActivity:\s*ActivityRecord\{[^}]*\s([a-zA-Z][\w.]*)/",
        r"ResumedActivity:\s*ActivityRecord\{[^}]*\s([a-zA-Z][\w.]*)/",
    )
    for pattern in patterns:
        match = re.search(pattern, dumpsys)
        if match and PACKAGE_RE.match(match.group(1)):
            return match.group(1)
    return None


def is_emulator(serial: str | None, props: dict) -> bool:
    if serial and serial.startswith("emulator-"):
        return True
    return props.get("ro.kernel.qemu") == "1" or props.get("ro.hardware") in ("ranchu", "goldfish")


# --------------------------------------------------------------------------
# UI tree
# --------------------------------------------------------------------------


def extract_hierarchy(raw: bytes) -> str:
    """uiautomator on /dev/tty may append a status line after the XML."""
    text = raw.decode("utf-8", errors="replace")
    start = text.find("<?xml")
    if start < 0:
        start = text.find("<hierarchy")
    end = text.rfind("</hierarchy>")
    if start < 0 or end < start:
        return ""
    return text[start : end + len("</hierarchy>")]


def parse_nodes(xml_text: str) -> list[dict]:
    if not xml_text:
        return []
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return []
    return [dict(node.attrib) for node in root.iter("node")]


def informative_nodes(nodes: list[dict], package: str) -> list[dict]:
    """Own-app nodes a journey could actually name: visible text or a label."""
    return [
        n
        for n in nodes
        if n.get("package") == package and (n.get("text", "").strip() or n.get("content-desc", "").strip())
    ]


def find_nodes(nodes: list[dict], package: str, by: str, equals: str) -> list[dict]:
    attr = NODE_SELECTORS[by]
    return [n for n in nodes if n.get("package") == package and n.get(attr, "") == equals]


def node_centre(node: dict) -> tuple[int, int] | None:
    match = BOUNDS_RE.match(node.get("bounds", ""))
    if not match:
        return None
    left, top, right, bottom = (int(v) for v in match.groups())
    if right <= left or bottom <= top:
        return None
    return (left + right) // 2, (top + bottom) // 2


def tap_refusal(node: dict) -> str | None:
    """XML-first pre-action check. A reason, or None when the tap may go."""
    if node.get("password") == "true":
        return "node is a password field"
    if node.get("class", "").endswith("EditText"):
        return "node is an editable field (this harness never types)"
    if node.get("clickable") != "true":
        return "node is not clickable"
    if node.get("enabled") == "false":
        return "node is disabled"
    if node_centre(node) is None:
        return "node has no usable bounds"
    return None


def sanitized_xml(xml_text: str, package: str | None = None) -> str:
    """Blank password/editable and other apps' text before a dump is saved.

    A dump also carries the status bar, and the foreground could in
    principle change mid-dump, so only our own package keeps its words.
    """
    if not xml_text:
        return ""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return "<!-- unparseable ui dump withheld -->\n"
    for node in root.iter("node"):
        if (node.get("password") == "true" or node.get("class", "").endswith("EditText")
                or (package is not None and node.get("package") != package)):
            node.set("text", "")
            node.set("content-desc", "")
    return ET.tostring(root, encoding="unicode", xml_declaration=True)


# --------------------------------------------------------------------------
# Crash scan (package-filtered, since the run started)
# --------------------------------------------------------------------------


def _mentions_package(text: str, package: str) -> bool:
    """The package as a whole token (a :subprocess suffix is still ours)."""
    return bool(re.search(rf"(?<![\w.]){re.escape(package)}(?::[\w.]+)?(?![\w.])", text))


def crash_lines(logcat: str, package: str, since_epoch: int | None) -> tuple[list[str], int, bool]:
    """Return (crash lines for this package, lines scanned, truncated)."""
    lines = logcat.splitlines()
    stamps = [
        int(m.group(1))
        for line in lines
        if (m := re.match(r"\s*(\d{9,11})(?:\.\d+)?\s", line))
    ]
    # A full buffer is normal on a real phone and proves nothing by itself.
    # The scan is only truncated when the oldest line it reached is already
    # inside the run, so the run's own beginning may have scrolled away.
    truncated = bool(
        len(lines) >= LOGCAT_LINES and since_epoch is not None
        and (not stamps or min(stamps) > since_epoch - 1)
    )
    kept: list[str] = []
    for index, line in enumerate(lines):
        if since_epoch is not None:
            stamp = re.match(r"\s*(\d{9,11})(?:\.\d+)?\s", line)
            if stamp and int(stamp.group(1)) < since_epoch - 1:
                continue
        window = "\n".join(lines[index : index + 4])
        hit = _mentions_package(line, package) and (
            "ANR in " in line
            or bool(re.search(r"Process \S+ \(pid \d+\) has died", line))
            or ("Process:" in line and "FATAL" in "\n".join(lines[max(0, index - 3) : index + 1]))
        ) or ("FATAL EXCEPTION" in line and _mentions_package(window, package))
        if hit:
            kept.append(line.strip()[:300])
    return kept[:MAX_CRASH_LINES], len(lines), truncated


# --------------------------------------------------------------------------
# Evidence bundle
# --------------------------------------------------------------------------


def refuse_repo_output(path: Path) -> Path:
    resolved = Path(path).expanduser().resolve()
    for parent in (resolved, *resolved.parents):
        if (parent / ".git").exists():
            raise BlockedError(
                BLOCKED,
                f"evidence must live outside any git work tree ({parent} has a .git); "
                "screenshots and UI trees of a real device are never committed",
            )
    return resolved


def _write_private(path: Path, data) -> None:
    if isinstance(data, str):
        data = data.encode("utf-8")
    path.write_bytes(data)
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass  # Windows: the folder is the user's own; permissions differ.


# --------------------------------------------------------------------------
# APK package check (an APK is never trusted to be what its filename says)
# --------------------------------------------------------------------------


def find_aapt2() -> str | None:
    found = shutil.which("aapt2") or shutil.which("aapt")
    if found:
        return found
    for env in ("ANDROID_HOME", "ANDROID_SDK_ROOT"):
        home = os.environ.get(env)
        if home:
            candidates = sorted(Path(home).glob("build-tools/*/aapt2*"), reverse=True)
            candidates = [c for c in candidates if c.suffix in ("", ".exe")]
            if candidates:
                return str(candidates[0])
    return None


def read_apk_package(apk: Path) -> str | None:
    tool = find_aapt2()
    if not tool:
        return None
    try:
        done = subprocess.run(
            [tool, "dump", "badging", str(apk)], capture_output=True, timeout=60, check=False
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    match = re.search(r"package: name='([^']+)'", done.stdout.decode("utf-8", errors="replace"))
    return match.group(1) if match else None


# --------------------------------------------------------------------------
# Doctor / preflight: read-only, ordered fixes, no self-healing surprises
# --------------------------------------------------------------------------


def select_device(adb: Adb, serial: str | None) -> str:
    devices = adb.devices()
    ready = [s for s, state in devices if state == "device"]
    if serial:
        if serial in ready:
            return serial
        states = dict(devices)
        if serial in states:
            raise BlockedError(
                BLOCKED,
                f"device is '{states[serial]}', not ready: unlock it, accept the USB-debugging "
                "prompt, then run doctor again",
            )
        raise BlockedError(NO_DEVICE, "that serial is not attached (see: adb devices)")
    if not ready:
        if devices:
            raise BlockedError(
                BLOCKED,
                "a device is attached but not ready (unauthorized/offline): unlock it and "
                "accept the USB-debugging prompt",
            )
        raise BlockedError(
            NO_DEVICE,
            "no Android device or emulator attached: start an emulator, or connect the "
            "phone with USB debugging on, then run doctor again",
        )
    if len(ready) > 1:
        raise BlockedError(
            BLOCKED,
            f"{len(ready)} devices are attached; pass --serial (from: adb devices) so the "
            "harness can never act on the wrong one",
        )
    return ready[0]


def doctor(adb: Adb, tasks: list[dict], serial: str | None, task_id: str | None = None) -> dict:
    """Read-only readiness report. Installs nothing, launches nothing."""
    fixes: list[str] = []
    report: dict = {"verdict": "blocked", "fixes": fixes, "device": None, "packages": {}}
    if adb.transport is _subprocess_transport and not (shutil.which(adb.adb_path) or Path(adb.adb_path).exists()):
        fixes.append("adb not found: install Android platform-tools or pass --adb <path to adb>")
        return report
    try:
        chosen = select_device(adb, serial)
    except BlockedError as exc:
        fixes.append(exc.reason)
        return report
    adb.serial = chosen
    props = {name: adb.prop(name) for name in DEVICE_PROPS}
    report["device"] = {
        "serial_sha256": hashlib.sha256(chosen.encode()).hexdigest(),
        "model": props["ro.product.model"] or None,
        "android": props["ro.build.version.release"] or None,
        "sdk": props["ro.build.version.sdk"] or None,
        "emulator": is_emulator(chosen, props),
        "state": adb.state(),
    }
    wanted = [t for t in tasks if task_id is None or t["id"] == task_id]
    if task_id and not wanted:
        fixes.append(f"no task named {task_id!r} (see: list)")
        return report
    for task in wanted:
        package = task["package"]
        if package in report["packages"]:
            continue
        installed = adb.installed(package)
        entry = {"installed": installed, "launcher": None}
        if installed:
            entry.update(adb.version(package))
            entry["launcher"] = adb.launcher_component(package)
            if not entry["launcher"]:
                fixes.append(f"{package} is installed but has no launcher activity adb can resolve")
        else:
            fixes.append(
                f"{package} is not installed on this device: install it the usual way "
                "(the harness only installs over the top on an emulator or a .test package, "
                "with --apk and --confirm-install)"
            )
        report["packages"][package] = entry
    if not find_aapt2():
        report["aapt2"] = None  # only matters for --apk; not a blocker by itself
    else:
        report["aapt2"] = "found"
    ready = all(p["installed"] and p["launcher"] for p in report["packages"].values())
    report["verdict"] = "ready" if ready and not fixes else ("degraded" if report["packages"] else "blocked")
    return report


# --------------------------------------------------------------------------
# The run
# --------------------------------------------------------------------------


@dataclass
class Harness:
    adb: Adb
    max_seconds: int = DEFAULT_MAX_SECONDS
    sleep: object = time.sleep
    monotonic: object = time.monotonic
    apk_package_reader: object = read_apk_package
    _started: float = field(default=0.0, init=False)

    def _check_clock(self) -> None:
        if self.monotonic() - self._started > self.max_seconds:
            raise BlockedError(FAIL, f"run cap of {self.max_seconds}s reached; stopping, not retrying")

    def run_task(
        self,
        task: dict,
        serial: str | None = None,
        out: Path | None = None,
        apk: Path | None = None,
        confirm_install: bool = False,
    ) -> dict:
        if not MIN_MAX_SECONDS <= self.max_seconds <= MAX_MAX_SECONDS:
            raise BlockedError(BLOCKED, f"--max-seconds must be {MIN_MAX_SECONDS}-{MAX_MAX_SECONDS}")
        self._started = self.monotonic()
        self.adb.remaining = lambda: self.max_seconds - (self.monotonic() - self._started)
        package = task["package"]
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        bundle = refuse_repo_output(out or Path.home() / "anf-device-evidence" / f"{stamp}-{task['id']}")
        if bundle.exists() and any(bundle.iterdir()):
            raise BlockedError(BLOCKED, f"evidence folder {bundle} already has files; pick a fresh one")

        chosen = select_device(self.adb, serial)
        self.adb.serial = chosen
        props = {name: self.adb.prop(name) for name in DEVICE_PROPS}
        emulator = is_emulator(chosen, props)
        if apk is not None:
            self._install(task, Path(apk), emulator, confirm_install)
        if not self.adb.installed(package):
            raise BlockedError(
                BLOCKED,
                f"{package} is not installed on this device; install it the usual way first "
                "(doctor lists the options)",
            )
        component = self.adb.launcher_component(package)
        if not component:
            raise BlockedError(BLOCKED, f"{package} has no launcher activity adb can resolve")

        bundle.mkdir(parents=True, exist_ok=True)
        try:
            os.chmod(bundle, 0o700)
        except OSError:
            pass
        manifest: dict = {
            "schema": 1,
            "task": task["id"],
            "intent": task["intent"],
            "spec_sha256": spec_hash(task),
            "package": package,
            "component": component,
            **self.adb.version(package),
            "device": {
                "serial_sha256": hashlib.sha256(chosen.encode()).hexdigest(),
                "model": props["ro.product.model"] or None,
                "android": props["ro.build.version.release"] or None,
                "sdk": props["ro.build.version.sdk"] or None,
                "emulator": emulator,
            },
            "started_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "caps": {"max_steps": MAX_STEPS, "max_seconds": self.max_seconds},
            "steps": [],
            "oracle": {},
            "verdict": FAIL,
            "reason": "run did not finish",
            "evidence_dir": str(bundle),
        }
        since = self.adb.device_epoch()
        verdict, reason = PASS, "steps finished; oracle decides"
        in_step = False
        try:
            for index, step in enumerate(task["steps"]):
                self._check_clock()
                began = self.monotonic()
                entry = {"index": index, "do": step["do"], "verdict": PASS, "reason": "", "evidence": []}
                manifest["steps"].append(entry)
                in_step = True
                try:
                    self._step(task, step, index, component, since, bundle, entry)
                    self._check_clock()  # a blocking call may have eaten the cap
                finally:
                    entry["duration_ms"] = int((self.monotonic() - began) * 1000)
                in_step = False
            verdict, reason = self._oracle(task, since, bundle, manifest)
            self._check_clock()
        except BlockedError as exc:
            verdict, reason = exc.verdict, exc.reason
            if in_step and manifest["steps"]:
                manifest["steps"][-1]["verdict"] = verdict
                manifest["steps"][-1]["reason"] = reason

        try:
            crashes, scanned, truncated = crash_lines(self.adb.logcat(), package, since)
            manifest["logcat"] = {"lines_scanned": scanned, "truncated": truncated,
                                  "crash_lines": len(crashes)}
        except BlockedError as exc:  # the bundle is still written, honestly
            crashes = []
            manifest["logcat"] = {"error": exc.reason}
        _write_private(bundle / "crash-excerpt.txt", "\n".join(crashes) + ("\n" if crashes else ""))
        manifest["verdict"] = verdict
        manifest["reason"] = reason
        manifest["finished_utc"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        _write_private(bundle / "manifest.json", json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
        _write_private(bundle / "report.md", render_report(manifest))
        return manifest

    # -- install, narrowly --------------------------------------------------
    def _install(self, task: dict, apk: Path, emulator: bool, confirm: bool) -> None:
        package = task["package"]
        if not confirm:
            raise BlockedError(BLOCKED, "--apk also needs --confirm-install; nothing was installed")
        if not (emulator or package.endswith(".test")):
            raise BlockedError(
                BLOCKED,
                f"refusing to install {package} on a physical device: the user installs "
                "releases himself. Emulator, or a .test package, only.",
            )
        if not apk.is_file() or apk.suffix != ".apk":
            raise BlockedError(BLOCKED, f"{apk} is not an .apk file")
        actual = self.apk_package_reader(apk)
        if actual is None:
            raise BlockedError(
                BLOCKED,
                "cannot read the APK's package name (aapt2 not found, or the file is not a "
                "valid APK); refusing to install a file on its filename's word",
            )
        if actual != package:
            raise BlockedError(BLOCKED, f"APK is {actual}, the task is {package}; refusing")
        result = self.adb.install_over(apk.resolve())
        if result.returncode != 0 or "Success" not in result.text:
            raise BlockedError(BLOCKED, f"install -r failed: {(result.text + result.stderr.decode('utf-8', 'replace')).strip()[:300]}")

    # -- shared guards --------------------------------------------------------
    def _require_foreground(self, package: str, when: str) -> None:
        current = self.adb.foreground_package()
        if current != package:
            raise BlockedError(
                FAIL,
                f"{when}: foreground is {current or 'unprovable'}, not {package}; "
                "the harness acts only inside its own app",
            )

    def _fresh_tree(self, bundle: Path, name: str, entry: dict, package: str) -> list[dict]:
        raw = self.adb.ui_xml()
        if len(raw) > MAX_DUMP_BYTES:
            raise BlockedError(FAIL, f"UI dump over the {MAX_DUMP_BYTES}-byte cap")
        xml_text = extract_hierarchy(raw)
        if not xml_text:
            # uiautomator refuses while the window is still animating. One
            # bounded re-observation; actions are never retried.
            self.sleep(1.0)
            self._require_foreground(package, "before the one UI re-dump")
            raw = self.adb.ui_xml()
            if len(raw) > MAX_DUMP_BYTES:
                raise BlockedError(FAIL, f"UI dump over the {MAX_DUMP_BYTES}-byte cap")
            xml_text = extract_hierarchy(raw)
        _write_private(bundle / name, sanitized_xml(xml_text, package))
        entry["evidence"].append(name)
        return parse_nodes(xml_text)

    def _no_crash(self, package: str, since: int | None) -> str | None:
        if since is None:
            return "the device clock could not be read, so 'no crash since the run started' cannot be proven"
        try:
            crashes, _scanned, truncated = crash_lines(self.adb.logcat(), package, since)
        except BlockedError as exc:
            return exc.reason
        if crashes:
            return f"{len(crashes)} crash/ANR line(s) for {package} since the run started (crash-excerpt.txt)"
        if truncated:
            return f"logcat filled the {LOGCAT_LINES}-line scan cap, so 'no crash' cannot be proven"
        return None

    # -- steps ----------------------------------------------------------------
    def _step(self, task, step, index, component, since, bundle, entry) -> None:
        package, name = task["package"], step["do"]
        if name in FOREGROUND_STEPS:
            self._require_foreground(package, f"before {name}")

        if name == "launch":
            result = self.adb.start(component)
            if result.returncode != 0 or "Error" in result.text:
                raise BlockedError(FAIL, f"launch failed: {result.text.strip()[:300]}")
        elif name == "relaunch":
            stopped = self.adb.force_stop(package)
            if stopped.returncode != 0:
                raise BlockedError(FAIL, "force-stop failed, so a relaunch cannot be claimed")
            result = self.adb.start(component)
            if result.returncode != 0 or "Error" in result.text:
                raise BlockedError(FAIL, f"relaunch failed: {result.text.strip()[:300]}")
        elif name == "wait_foreground":
            deadline = self.monotonic() + step.get("timeout_s", 20)
            while self.adb.foreground_package() != package:
                self._check_clock()
                if self.monotonic() >= deadline:
                    raise BlockedError(FAIL, f"{package} never reached the foreground")
                self.sleep(0.5)
        elif name == "screenshot":
            data = self.adb.screenshot()
            if not data.startswith(b"\x89PNG"):
                raise BlockedError(FAIL, "screencap did not return a PNG")
            if len(data) > MAX_SCREENSHOT_BYTES:
                raise BlockedError(FAIL, "screenshot over the size cap")
            filename = f"{index:02d}-{step.get('label', 'screenshot')}.png"
            _write_private(bundle / filename, data)
            entry["evidence"].append(filename)
        elif name == "ui_dump":
            nodes = self._fresh_tree(bundle, f"{index:02d}-{step.get('label', 'ui')}.xml", entry, package)
            informative = informative_nodes(nodes, package)
            entry["nodes"] = len(nodes)
            entry["informative_nodes"] = len(informative)
            if not informative:
                raise BlockedError(
                    BLOCKED_TREE,
                    "the app exposes no named UI nodes to uiautomator (common for a bare "
                    "WebView); this harness cannot judge its journeys, and will not tap "
                    "coordinates instead. Next slice: instrumentation tests.",
                )
        elif name in ("assert_node", "tap_node"):
            # Stale-index guard: a brand-new dump, every time. An earlier
            # step's tree is evidence, never a targeting source.
            nodes = self._fresh_tree(bundle, f"{index:02d}-{name}.xml", entry, package)
            if not informative_nodes(nodes, package):
                raise BlockedError(BLOCKED_TREE, "no named UI nodes to match against")
            matches = find_nodes(nodes, package, step["by"], step["equals"])
            if len(matches) != 1:
                raise BlockedError(
                    FAIL,
                    f"{step['by']}={step['equals']!r} matched {len(matches)} nodes; "
                    "exactly one is required (dump kept as evidence)",
                )
            if name == "tap_node":
                refusal = tap_refusal(matches[0])
                if refusal:
                    raise BlockedError(FAIL, f"refusing the tap: {refusal}")
                x, y = node_centre(matches[0])
                self._require_foreground(package, "immediately before the tap")
                result = self.adb.tap(x, y)
                if result.returncode != 0:
                    raise BlockedError(FAIL, "adb tap failed")
                self.sleep(0.5)
                self._require_foreground(package, "after the tap (the app lock is enforced)")
        elif name == "back":
            if self.adb.back().returncode != 0:
                raise BlockedError(FAIL, "adb Back failed")
            self.sleep(0.5)
            # Back may legitimately leave the app; the next foreground step
            # or the oracle will say so honestly instead of guessing here.
        elif name == "assert_no_crash":
            problem = self._no_crash(package, since)
            if problem:
                raise BlockedError(FAIL, problem)

    # -- oracle: device state decides, not the steps --------------------------
    def _oracle(self, task, since, bundle, manifest) -> tuple[str, str]:
        package, wanted = task["package"], task["oracle"]
        results: dict = {}
        problems = []
        if wanted["foreground_package"]:
            current = self.adb.foreground_package()
            results["foreground_package"] = {"wanted": package, "actual": current, "ok": current == package}
            if current != package:
                problems.append(f"foreground is {current or 'unprovable'}, not {package}")
        if wanted["pid_alive"]:
            pid = self.adb.pid(package)
            results["pid_alive"] = {"pid": pid, "ok": pid is not None}
            if pid is None:
                problems.append("the app process is not running")
        if wanted["min_informative_nodes"]:
            entry = {"evidence": []}
            # Only dump a tree we have proved is our own app's.
            in_front = self.adb.foreground_package() == package
            if in_front:
                nodes = self._fresh_tree(bundle, "oracle-ui.xml", entry, package)
                count = len(informative_nodes(nodes, package))
            else:
                count = 0
            results["informative_nodes"] = {
                "wanted_at_least": wanted["min_informative_nodes"],
                "actual": count,
                "ok": count >= wanted["min_informative_nodes"],
                "evidence": entry["evidence"],
            }
            if count == 0 and in_front and not problems:
                manifest["oracle"] = results
                return BLOCKED_TREE, "oracle: the app exposes no named UI nodes; not a pass"
            if count < wanted["min_informative_nodes"]:
                problems.append(f"only {count} named UI nodes, oracle wants {wanted['min_informative_nodes']}")
        if wanted["no_crash_since_start"]:
            problem = self._no_crash(package, since)
            results["no_crash_since_start"] = {"ok": problem is None, "reason": problem or ""}
            if problem:
                problems.append(problem)
        manifest["oracle"] = results
        if problems:
            return FAIL, "oracle: " + "; ".join(problems)
        return PASS, "oracle re-read the device after the steps and every check held"


def render_report(manifest: dict) -> str:
    device = manifest["device"]
    lines = [
        f"# {manifest['task']} — {manifest['verdict']}",
        "",
        f"Intent: {manifest['intent']}",
        f"Reason: {manifest['reason']}",
        "",
        f"- Package: `{manifest['package']}` {manifest.get('version_name') or '?'}"
        f" ({manifest.get('version_code') or '?'})",
        f"- Device: {device['model'] or '?'} · Android {device['android'] or '?'}"
        f" · {'emulator' if device['emulator'] else 'physical'}"
        f" · serial sha256 `{device['serial_sha256'][:12]}…`",
        f"- Spec sha256: `{manifest['spec_sha256'][:12]}…` · {manifest['started_utc']} → {manifest['finished_utc']}",
        "",
        "| # | Step | Verdict | ms | Evidence | Note |",
        "|---|---|---|---|---|---|",
    ]
    for step in manifest["steps"]:
        lines.append(
            f"| {step['index']} | {step['do']} | {step['verdict']} | {step.get('duration_ms', '')} "
            f"| {', '.join(step['evidence'])} | {step['reason']} |"
        )
    lines += [
        "",
        f"Oracle: `{json.dumps(manifest['oracle'], ensure_ascii=False)}`",
        "",
        "Private bundle: screenshots and UI trees stay on this machine — never committed,",
        "never a CI artifact, never sent to a model by the harness. A PASS here proves this",
        "named journey on this named device and build, and nothing about taste, voice or",
        "reading quality.",
        "",
    ]
    return "\n".join(lines)


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--tasks", type=Path, default=DEFAULT_TASKS)
    parser.add_argument("--adb", default=os.environ.get("ADB", "adb"))
    parser.add_argument("--serial", default=None, help="from: adb devices (required when several are attached)")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("list", help="named tasks")
    sub.add_parser("validate", help="check the task file; touches no device")
    doctor_cmd = sub.add_parser("doctor", help="read-only readiness check with ordered fixes")
    doctor_cmd.add_argument("task", nargs="?", default=None)
    run_cmd = sub.add_parser("run", help="run one named task and write an evidence bundle")
    run_cmd.add_argument("task")
    run_cmd.add_argument("--out", type=Path, default=None, help="evidence folder (outside any git work tree)")
    run_cmd.add_argument("--apk", type=Path, default=None, help="install -r first (emulator or .test only)")
    run_cmd.add_argument("--confirm-install", action="store_true")
    run_cmd.add_argument("--max-seconds", type=int, default=DEFAULT_MAX_SECONDS)
    args = parser.parse_args(argv)

    try:
        tasks = load_tasks(args.tasks)
    except SpecError as exc:
        print(f"INVALID SPEC: {exc}", file=sys.stderr)
        return 5
    if args.command == "validate":
        print(f"ok: {len(tasks)} task(s), fixed step vocabulary, own packages only")
        return 0
    if args.command == "list":
        for task in tasks:
            print(f"{task['id']}\t{task['package']}\t{task['intent']}")
        return 0

    adb = Adb(args.adb)
    if args.command == "doctor":
        report = doctor(adb, tasks, args.serial, args.task)
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0 if report["verdict"] == "ready" else 4

    task = next((t for t in tasks if t["id"] == args.task), None)
    if task is None:
        print(f"BLOCKED: no task named {args.task!r} (see: list)", file=sys.stderr)
        return 4
    try:
        manifest = Harness(adb, max_seconds=args.max_seconds).run_task(
            task, serial=args.serial, out=args.out, apk=args.apk, confirm_install=args.confirm_install
        )
    except BlockedError as exc:
        print(f"{exc.verdict}: {exc.reason}", file=sys.stderr)
        return EXIT_CODES[exc.verdict]
    print(f"{manifest['verdict']}: {manifest['reason']}")
    print(f"evidence: {manifest['evidence_dir']}")
    return EXIT_CODES[manifest["verdict"]]


if __name__ == "__main__":
    raise SystemExit(main())
