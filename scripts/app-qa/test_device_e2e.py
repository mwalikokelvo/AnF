#!/usr/bin/env python3
"""Fake-ADB unit tests for device_e2e.py. No device, no emulator, no network.

The fake is a transport function, so every test goes through the real
allowlist, the real step guards and the real oracle -- only the wire is fake.
A green run here proves the harness's logic and refusals; it proves nothing
about any app on any device (that stays UNVERIFIED until a real bundle).
"""

import ast
import copy
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import device_e2e as e2e  # noqa: E402

SPANISH = "com.alwaysnforever.anfspanish"
BOOKS_TEST = "com.thingsbook.library.test"
ANF = "com.coucou.workspace"
OTHER = "com.example.other"
NOW = 1_700_000_000


def node(package=SPANISH, text="", desc="", rid="", cls="android.widget.TextView",
         clickable="false", enabled="true", password="false", bounds="[0,0][200,100]"):
    return (
        f'<node text="{text}" resource-id="{rid}" class="{cls}" package="{package}" '
        f'content-desc="{desc}" clickable="{clickable}" enabled="{enabled}" '
        f'password="{password}" bounds="{bounds}" />'
    )


def tree(*nodes):
    return ('<?xml version="1.0" encoding="UTF-8" ?><hierarchy rotation="0">'
            + "".join(nodes) + "</hierarchy>UI hierchary dumped to: /dev/tty")


RICH = tree(node(text="Hola"), node(text="Leer", cls="android.widget.Button",
                                    clickable="true", bounds="[0,0][100,100]"))
BARE_WEBVIEW = tree(node(cls="android.webkit.WebView", bounds="[0,0][1080,2400]"))


class Clock:
    def __init__(self):
        self.t = 0.0

    def monotonic(self):
        return self.t

    def sleep(self, seconds):
        self.t += seconds


class FakeDevice:
    def __init__(self, serial="emulator-5554", emulator=True):
        self.devices = [(serial, "device")]
        self.props = {
            "ro.product.model": "sdk_gphone64" if emulator else "SM-X",
            "ro.build.version.release": "15",
            "ro.build.version.sdk": "35",
            "ro.kernel.qemu": "1" if emulator else "",
            "ro.hardware": "ranchu" if emulator else "qcom",
        }
        self.installed = {SPANISH, BOOKS_TEST, ANF}
        self.foreground = None
        self.pid = 4242
        self.xml_queue = []
        self.xml = RICH
        self.logcat = f"{NOW}.000  100 100 I ActivityManager: ok\n"
        self.calls = []
        self.start_sets_foreground = True
        self.on_tap = None
        self.fail_logcat = False
        self.fail_force_stop = False
        self.on_screenshot = None
        self.on_dump = None
        self.launcher_override = None

    def transport(self, argv, timeout):
        rest = argv[3:] if len(argv) > 2 and argv[1] == "-s" else argv[1:]
        self.calls.append(rest)
        ok = lambda text="", rc=0: e2e.AdbResult(rc, text.encode() if isinstance(text, str) else text, b"")  # noqa: E731
        if rest == ["devices"]:
            return ok("List of devices attached\n" + "".join(f"{s}\t{st}\n" for s, st in self.devices))
        if rest == ["get-state"]:
            return ok("device\n")
        if rest[:2] == ["shell", "getprop"]:
            return ok(self.props.get(rest[2], "") + "\n")
        if rest == ["shell", "date", "+%s"]:
            return ok(f"{NOW}\n")
        if rest[:3] == ["shell", "pm", "path"]:
            return ok("package:/data/app/base.apk\n" if rest[3] in self.installed else "")
        if rest[:3] == ["shell", "dumpsys", "package"]:
            return ok("    versionCode=42 minSdk=24\n    versionName=1.2.3\n")
        if rest[1:4] == ["cmd", "package", "resolve-activity"]:
            return ok(f"priority=0 preferredOrder=0\n{self.launcher_override or rest[-1] + '/.MainActivity'}\n")
        if rest == ["shell", "dumpsys", "activity", "activities"]:
            if not self.foreground:
                return ok("ACTIVITY MANAGER ACTIVITIES\n")
            return ok(f"    topResumedActivity=ActivityRecord{{abc123 u0 {self.foreground}/.MainActivity t7}}\n")
        if rest[:2] == ["shell", "pidof"]:
            return ok(f"{self.pid}\n" if self.pid else "", 0 if self.pid else 1)
        if rest[:4] == ["shell", "am", "start", "-W"]:
            if self.start_sets_foreground:
                self.foreground = rest[5].split("/")[0]
            return ok("Status: ok\n")
        if rest[:3] == ["shell", "am", "force-stop"]:
            if self.fail_force_stop:
                return ok("Error", 1)
            self.foreground = None
            return ok()
        if rest[:3] == ["shell", "input", "tap"]:
            if self.on_tap:
                self.on_tap(self)
            return ok()
        if rest == ["shell", "input", "keyevent", "4"]:
            return ok()
        if rest == ["exec-out", "uiautomator", "dump", "/dev/tty"]:
            if self.on_dump:
                self.on_dump(self)
            return ok(self.xml_queue.pop(0) if self.xml_queue else self.xml)
        if rest == ["exec-out", "screencap", "-p"]:
            if self.on_screenshot:
                self.on_screenshot(self)
            return ok(b"\x89PNG\r\n\x1a\nfake")
        if rest[0] == "logcat":
            return ok("", 124) if self.fail_logcat else ok(self.logcat)
        if rest[:2] == ["install", "-r"]:
            return ok("Performing Streamed Install\nSuccess\n")
        raise AssertionError(f"fake device got an unexpected command: {rest}")

    def did(self, *prefix):
        return [c for c in self.calls if c[: len(prefix)] == list(prefix)]


def task(steps, package=SPANISH, oracle=None, task_id="t"):
    return {
        "id": task_id,
        "intent": "A named journey.",
        "package": package,
        "steps": steps,
        "oracle": oracle or {"foreground_package": True, "pid_alive": True,
                             "no_crash_since_start": True, "min_informative_nodes": 1},
    }


LAUNCH = [{"do": "launch"}, {"do": "wait_foreground", "timeout_s": 10}]


class HarnessCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = Path(self.tmp.name) / "bundle"
        self.fake = FakeDevice()
        self.clock = Clock()

    def run_task(self, spec, fake=None, **kwargs):
        fake = fake or self.fake
        harness = e2e.Harness(
            e2e.Adb("adb", transport=fake.transport),
            max_seconds=kwargs.pop("max_seconds", 180),
            sleep=self.clock.sleep,
            monotonic=self.clock.monotonic,
            apk_package_reader=kwargs.pop("apk_package_reader", lambda apk: SPANISH),
        )
        return harness.run_task(spec, out=kwargs.pop("out", self.out), **kwargs)


class SpecValidation(unittest.TestCase):
    def base(self):
        return {"tasks": [task(LAUNCH)]}

    def rejected(self, mutate):
        data = self.base()
        mutate(data)
        with self.assertRaises(e2e.SpecError):
            e2e.validate_tasks(data)

    def test_shipped_tasks_are_valid_and_evidence_only(self):
        tasks = e2e.load_tasks(e2e.DEFAULT_TASKS)
        self.assertEqual([t["id"] for t in tasks],
                         ["spanish-launch-relaunch", "books-test-launch", "anf-launch"])
        for spec in tasks:
            # v1 makes no journey claim until a real dump shows named nodes.
            self.assertFalse({"tap_node", "back", "assert_node"} & {s["do"] for s in spec["steps"]})
            self.assertEqual(spec["oracle"]["min_informative_nodes"], 1)

    def test_no_shell_text_or_coordinate_step_exists(self):
        for step in ({"do": "shell", "cmd": "id"}, {"do": "input_text", "text": "hola"},
                     {"do": "tap", "x": 10, "y": 10}, {"do": "uninstall"},
                     {"do": "clear_data"}, {"do": "launch", "x": 1},
                     {"do": "tap_node", "by": "text", "equals": "Leer", "x": 5},
                     {"do": "swipe"}, {"do": "launch", "extra": True}):
            self.rejected(lambda d, s=step: d["tasks"][0].update(steps=[s]))

    def test_own_packages_only_and_no_injection_shape(self):
        for package in (OTHER, "com.coucou.workspace; reboot", "com.coucou.workspace\nid",
                        "../etc", "com.thingsbook.library"):
            self.rejected(lambda d, p=package: d["tasks"][0].update(package=p))

    def test_caps_and_oracle(self):
        self.rejected(lambda d: d["tasks"][0].update(steps=[{"do": "launch"}] * (e2e.MAX_STEPS + 1)))
        self.rejected(lambda d: d["tasks"][0].update(steps=[]))
        self.rejected(lambda d: d["tasks"][0].update(oracle={
            "foreground_package": False, "pid_alive": False,
            "no_crash_since_start": False, "min_informative_nodes": 0}))
        self.rejected(lambda d: d["tasks"][0]["oracle"].update(min_informative_nodes=True))
        self.rejected(lambda d: d["tasks"][0].update(steps=[{"do": "wait_foreground", "timeout_s": 3600}]))
        self.rejected(lambda d: d["tasks"].append(copy.deepcopy(d["tasks"][0])))
        self.rejected(lambda d: d["tasks"][0].update(intent="x" * 201))


class Allowlist(unittest.TestCase):
    def test_dangerous_adb_is_not_in_the_vocabulary(self):
        for argv in (["uninstall", SPANISH], ["shell", "pm", "clear", SPANISH],
                     ["shell", "pm", "grant", SPANISH, "android.permission.CAMERA"],
                     ["shell", "input", "text", "secret"], ["shell", "input", "keyevent", "66"],
                     ["shell", "rm", "-rf", "/sdcard"], ["shell", "settings", "put", "secure", "x", "1"],
                     ["shell", "svc", "data", "enable"], ["install", "app.apk"],
                     ["install", "-r", "-d", "app.apk"], ["install", "-r", "app.txt"],
                     ["shell", "am", "start", "-W", "-n", f"{OTHER}/.Main"],
                     ["shell", "am", "force-stop", OTHER], ["shell", "getprop", "ro.serialno"],
                     ["shell", "getprop"], ["logcat", "-d"], ["logcat", "-c"],
                     ["shell", "dumpsys", "package", OTHER], ["shell", "input", "tap", "1;id", "2"],
                     ["shell", "input", "tap", "-5", "2"], ["forward", "tcp:1", "tcp:2"],
                     ["shell"], []):
            self.assertFalse(e2e.adb_argv_allowed(argv), argv)

    def test_the_few_real_commands_are_allowed(self):
        for argv in (["devices"], ["shell", "pidof", SPANISH], ["shell", "input", "keyevent", "4"],
                     ["shell", "input", "tap", "250", "300"], ["install", "-r", "/tmp/a.apk"],
                     ["exec-out", "screencap", "-p"]):
            self.assertTrue(e2e.adb_argv_allowed(argv), argv)

    def test_no_network_imports_and_no_shell_true(self):
        source = Path(e2e.__file__).read_text(encoding="utf-8")
        imported = set()
        for item in ast.walk(ast.parse(source)):
            if isinstance(item, ast.Import):
                imported.update(a.name.split(".")[0] for a in item.names)
            elif isinstance(item, ast.ImportFrom) and item.module:
                imported.add(item.module.split(".")[0])
        self.assertFalse(imported & {"socket", "urllib", "http", "requests", "ssl", "ftplib"})
        self.assertNotIn("shell=True", source)
        self.assertNotIn("os.system", source)


class Runs(HarnessCase):
    def test_pass_bundle_serial_hashed_and_report(self):
        manifest = self.run_task(task(LAUNCH + [{"do": "screenshot", "label": "launch"},
                                                {"do": "ui_dump", "label": "launch"},
                                                {"do": "assert_no_crash"}]))
        self.assertEqual(manifest["verdict"], e2e.PASS)
        self.assertEqual(manifest["version_name"], "1.2.3")
        self.assertTrue(all(c["ok"] for c in manifest["oracle"].values()))
        for name in ("manifest.json", "report.md", "crash-excerpt.txt",
                     "02-launch.png", "03-launch.xml", "oracle-ui.xml"):
            self.assertTrue((self.out / name).exists(), name)
        written = (self.out / "manifest.json").read_text() + (self.out / "report.md").read_text()
        self.assertNotIn("emulator-5554", written)
        self.assertIn("serial_sha256", written)
        self.assertEqual(json.loads((self.out / "manifest.json").read_text())["verdict"], "PASS")

    def test_steps_finishing_is_not_a_pass_the_oracle_decides(self):
        self.fake.pid = None  # every step succeeds; the process is gone
        manifest = self.run_task(task(LAUNCH))
        self.assertEqual(manifest["verdict"], e2e.FAIL)
        self.assertIn("oracle", manifest["reason"])
        self.assertTrue(all(s["verdict"] == e2e.PASS for s in manifest["steps"]))

    def test_bare_webview_is_blocked_tree_not_pass(self):
        self.fake.xml = BARE_WEBVIEW
        manifest = self.run_task(task(LAUNCH + [{"do": "screenshot", "label": "launch"},
                                                {"do": "ui_dump", "label": "launch"}]))
        self.assertEqual(manifest["verdict"], e2e.BLOCKED_TREE)
        self.assertEqual(e2e.EXIT_CODES[manifest["verdict"]], 2)
        self.assertTrue((self.out / "02-launch.png").exists())  # evidence still kept
        self.assertFalse(self.fake.did("shell", "input", "tap"))  # never coordinates instead

    def test_crash_since_start_fails_old_crash_does_not(self):
        fatal = (f"{{t}}.000  9 9 E AndroidRuntime: FATAL EXCEPTION: main\n"
                 f"{{t}}.100  9 9 E AndroidRuntime: Process: {SPANISH}, PID: 9\n")
        self.fake.logcat = fatal.format(t=NOW - 86400)
        self.assertEqual(self.run_task(task(LAUNCH + [{"do": "assert_no_crash"}]))["verdict"], e2e.PASS)
        self.fake.logcat = fatal.format(t=NOW + 5)
        manifest = self.run_task(task(LAUNCH + [{"do": "assert_no_crash"}]),
                                 out=Path(self.tmp.name) / "second")
        self.assertEqual(manifest["verdict"], e2e.FAIL)
        self.assertIn(SPANISH, (Path(self.tmp.name) / "second" / "crash-excerpt.txt").read_text())

    def test_truncated_logcat_cannot_prove_no_crash(self):
        self.fake.logcat = "\n".join(f"{NOW}.000 1 1 I Noise: {i}" for i in range(e2e.LOGCAT_LINES))
        manifest = self.run_task(task(LAUNCH + [{"do": "assert_no_crash"}]))
        self.assertEqual(manifest["verdict"], e2e.FAIL)
        self.assertIn("cannot be proven", manifest["reason"])

    def test_full_logcat_buffer_with_old_lines_is_not_truncated(self):
        # A real phone's buffer is always full; old lines prove the run's
        # beginning is still in the scan.
        self.fake.logcat = "\n".join(
            [f"{NOW - 3600}.000 1 1 I Noise: old"]
            + [f"{NOW}.000 1 1 I Noise: {i}" for i in range(e2e.LOGCAT_LINES - 1)])
        self.assertEqual(self.run_task(task(LAUNCH + [{"do": "assert_no_crash"}]))["verdict"], e2e.PASS)

    def test_one_bounded_redump_when_uiautomator_is_mid_animation(self):
        self.fake.xml_queue = ["ERROR: could not get idle state.", RICH]
        manifest = self.run_task(task(LAUNCH + [{"do": "ui_dump", "label": "launch"}]))
        self.assertEqual(manifest["verdict"], e2e.PASS)

    def test_relaunch_force_stops_only_our_package_and_starts_again(self):
        manifest = self.run_task(task(LAUNCH + [{"do": "relaunch"},
                                                {"do": "wait_foreground", "timeout_s": 10}]))
        self.assertEqual(manifest["verdict"], e2e.PASS)
        self.assertEqual(self.fake.did("shell", "am", "force-stop"),
                         [["shell", "am", "force-stop", SPANISH]])
        self.assertEqual(len(self.fake.did("shell", "am", "start")), 2)

    def test_wall_clock_cap_stops_the_run(self):
        self.fake.start_sets_foreground = False
        manifest = self.run_task(task([{"do": "launch"},
                                       {"do": "wait_foreground", "timeout_s": 60}]), max_seconds=10)
        self.assertEqual(manifest["verdict"], e2e.FAIL)
        self.assertIn("cap", manifest["reason"])

    def test_password_and_editable_text_blanked_in_saved_xml(self):
        self.fake.xml = tree(
            node(text="Hola"),
            node(text="my-private-note", cls="android.widget.EditText"),
            node(text="hunter2", password="true"),
        )
        self.run_task(task(LAUNCH + [{"do": "ui_dump", "label": "launch"}]))
        saved = (self.out / "02-launch.xml").read_text()
        self.assertNotIn("my-private-note", saved)
        self.assertNotIn("hunter2", saved)
        self.assertIn("Hola", saved)

    def test_output_inside_a_git_work_tree_refused(self):
        repo = Path(self.tmp.name) / "repo"
        (repo / ".git").mkdir(parents=True)
        with self.assertRaises(e2e.BlockedError) as caught:
            self.run_task(task(LAUNCH), out=repo / "evidence")
        self.assertEqual(caught.exception.verdict, e2e.BLOCKED)
        self.assertFalse(self.fake.calls)  # refused before touching a device


class ReviewRegressions(HarnessCase):
    """The independent review of the first version, as tests."""

    def test_unread_logcat_is_not_proof_of_no_crash(self):
        self.fake.fail_logcat = True
        manifest = self.run_task(task(LAUNCH))
        self.assertEqual(manifest["verdict"], e2e.FAIL)
        self.assertIn("logcat could not be read", manifest["reason"])
        self.assertTrue((self.out / "manifest.json").exists())

    def test_oracle_failure_still_finalises_the_bundle(self):
        big = tree(node(text="Hola")) + " " * (e2e.MAX_DUMP_BYTES + 1)
        self.fake.xml_queue = [big]  # only the oracle dumps in this task
        manifest = self.run_task(task(LAUNCH))
        self.assertEqual(manifest["verdict"], e2e.FAIL)
        self.assertIn("cap", manifest["reason"])
        for name in ("manifest.json", "report.md", "crash-excerpt.txt"):
            self.assertTrue((self.out / name).exists(), name)

    def test_failed_force_stop_is_not_a_relaunch(self):
        self.fake.fail_force_stop = True
        manifest = self.run_task(task(LAUNCH + [{"do": "relaunch"}]))
        self.assertEqual(manifest["verdict"], e2e.FAIL)
        self.assertIn("relaunch cannot be claimed", manifest["reason"])

    def test_blocking_call_that_eats_the_cap_cannot_pass(self):
        self.fake.on_screenshot = lambda device: setattr(self.clock, "t", 20.0)
        manifest = self.run_task(task(LAUNCH + [{"do": "screenshot", "label": "slow"}]),
                                 max_seconds=10)
        self.assertEqual(manifest["verdict"], e2e.FAIL)
        self.assertIn("cap", manifest["reason"])

    def test_redump_rechecks_the_lock_and_foreign_text_is_blanked(self):
        def switch(device):
            device.on_dump = None
            device.foreground = OTHER
        self.fake.on_dump = switch
        self.fake.xml_queue = ["ERROR: could not get idle state.",
                               tree(node(package=OTHER, text="private-chat"))]
        manifest = self.run_task(task(LAUNCH + [{"do": "ui_dump", "label": "x"}]))
        self.assertEqual(manifest["verdict"], e2e.FAIL)
        self.assertNotIn("private-chat", "".join(
            f.read_text(errors="replace") for f in self.out.iterdir() if f.suffix in (".xml", ".md", ".json")))
        # Even a dump that races a switch saves no other app's words.
        saved = e2e.sanitized_xml(e2e.extract_hierarchy(
            tree(node(text="Hola"), node(package=OTHER, text="private-chat")).encode()), SPANISH)
        self.assertIn("Hola", saved)
        self.assertNotIn("private-chat", saved)

    def test_similar_package_crash_is_not_ours(self):
        other = SPANISH + ".other"
        self.fake.logcat = (f"{NOW + 5}.000 9 9 E AndroidRuntime: FATAL EXCEPTION: main\n"
                            f"{NOW + 5}.100 9 9 E AndroidRuntime: Process: {other}, PID: 9\n"
                            f"{NOW + 6}.000 9 9 E ActivityManager: ANR in {other}\n")
        self.assertEqual(self.run_task(task(LAUNCH + [{"do": "assert_no_crash"}]))["verdict"], e2e.PASS)
        # Our own subprocess still counts.
        crashes, _n, _t = e2e.crash_lines(
            f"{NOW + 5}.000 9 9 E ActivityManager: ANR in {SPANISH}:remote\n", SPANISH, NOW)
        self.assertEqual(len(crashes), 1)


class Taps(HarnessCase):
    def tap_task(self, **step):
        return task(LAUNCH + [{"do": "tap_node", "by": "text", "equals": "Leer", **step}])

    def test_unique_node_tap_uses_a_fresh_dump_not_the_stale_one(self):
        moved = tree(node(text="Hola"), node(text="Leer", cls="android.widget.Button",
                                             clickable="true", bounds="[200,200][300,400]"))
        self.fake.xml_queue = [RICH, moved]  # ui_dump sees the old place, the tap must not
        self.fake.xml = moved
        manifest = self.run_task(task(LAUNCH + [{"do": "ui_dump", "label": "before"},
                                                {"do": "tap_node", "by": "text", "equals": "Leer"}]))
        self.assertEqual(manifest["verdict"], e2e.PASS)
        self.assertEqual(self.fake.did("shell", "input", "tap"),
                         [["shell", "input", "tap", "250", "300"]])
        self.assertGreaterEqual(len(self.fake.did("exec-out", "uiautomator")), 3)

    def test_ambiguous_missing_and_other_package_nodes_refuse(self):
        cases = {
            "ambiguous": tree(node(text="Leer", clickable="true"), node(text="Leer", clickable="true")),
            "missing": tree(node(text="Hola")),
            "other app's button": tree(node(text="Hola"),
                                       node(package=OTHER, text="Leer", clickable="true")),
        }
        for label, xml in cases.items():
            with self.subTest(label):
                fake = FakeDevice()
                fake.xml = xml
                manifest = self.run_task(self.tap_task(), fake=fake,
                                         out=Path(self.tmp.name) / label.replace(" ", "-").replace("'", ""))
                self.assertEqual(manifest["verdict"], e2e.FAIL)
                self.assertFalse(fake.did("shell", "input", "tap"))

    def test_password_editable_disabled_and_unclickable_refuse(self):
        cases = {
            "password": node(text="Leer", clickable="true", password="true"),
            "editable": node(text="Leer", clickable="true", cls="android.widget.EditText"),
            "disabled": node(text="Leer", clickable="true", enabled="false"),
            "unclickable": node(text="Leer"),
            "no bounds": node(text="Leer", clickable="true", bounds="[0,0][0,0]"),
        }
        for label, bad in cases.items():
            with self.subTest(label):
                fake = FakeDevice()
                fake.xml = tree(node(text="Hola"), bad)
                manifest = self.run_task(self.tap_task(), fake=fake,
                                         out=Path(self.tmp.name) / label.replace(" ", "-"))
                self.assertEqual(manifest["verdict"], e2e.FAIL)
                self.assertIn("refusing the tap", manifest["reason"])
                self.assertFalse(fake.did("shell", "input", "tap"))

    def test_foreground_lock_is_enforced_before_and_after(self):
        # Before: another app is in front, so nothing is dumped or tapped.
        fake = FakeDevice()
        fake.foreground = OTHER
        manifest = self.run_task(task([{"do": "tap_node", "by": "text", "equals": "Leer"}]),
                                 fake=fake, out=Path(self.tmp.name) / "before")
        self.assertEqual(manifest["verdict"], e2e.FAIL)
        self.assertFalse(fake.did("shell", "input", "tap"))
        self.assertFalse(fake.did("exec-out", "uiautomator"))
        # After: a tap that leaves our app fails the run, it is not followed.
        fake = FakeDevice()
        fake.on_tap = lambda device: setattr(device, "foreground", OTHER)
        manifest = self.run_task(self.tap_task(), fake=fake, out=Path(self.tmp.name) / "after")
        self.assertEqual(manifest["verdict"], e2e.FAIL)
        self.assertIn("app lock is enforced", manifest["reason"])

    def test_screenshot_never_taken_of_another_app(self):
        self.fake.foreground = OTHER
        manifest = self.run_task(task([{"do": "screenshot", "label": "x"}]))
        self.assertEqual(manifest["verdict"], e2e.FAIL)
        self.assertFalse(self.fake.did("exec-out", "screencap"))


class DevicesAndInstall(HarnessCase):
    def test_no_device_multiple_and_unauthorized(self):
        for devices, verdict in (([], e2e.NO_DEVICE),
                                 ([("emulator-5554", "device"), ("emulator-5556", "device")], e2e.BLOCKED),
                                 ([("R5CX1", "unauthorized")], e2e.BLOCKED)):
            fake = FakeDevice()
            fake.devices = devices
            with self.assertRaises(e2e.BlockedError) as caught:
                self.run_task(task(LAUNCH), fake=fake)
            self.assertEqual(caught.exception.verdict, verdict)

    def apk(self):
        path = Path(self.tmp.name) / "app.apk"
        path.write_bytes(b"PK fake")
        return path

    def test_real_package_on_a_physical_device_is_never_installed(self):
        fake = FakeDevice(serial="R5CX1234", emulator=False)
        with self.assertRaises(e2e.BlockedError) as caught:
            self.run_task(task(LAUNCH), fake=fake, apk=self.apk(), confirm_install=True)
        self.assertIn("physical device", caught.exception.reason)
        self.assertFalse(fake.did("install"))

    def test_install_needs_confirmation_and_the_apks_own_package(self):
        with self.assertRaises(e2e.BlockedError):
            self.run_task(task(LAUNCH), apk=self.apk())  # no --confirm-install
        with self.assertRaises(e2e.BlockedError) as caught:
            self.run_task(task(LAUNCH), apk=self.apk(), confirm_install=True,
                          apk_package_reader=lambda apk: OTHER)
        self.assertIn("refusing", caught.exception.reason)
        with self.assertRaises(e2e.BlockedError):
            self.run_task(task(LAUNCH), apk=self.apk(), confirm_install=True,
                          apk_package_reader=lambda apk: None)
        self.assertFalse(self.fake.did("install"))

    def test_emulator_and_test_package_install_over_the_top_only(self):
        manifest = self.run_task(task(LAUNCH), apk=self.apk(), confirm_install=True)
        self.assertEqual(manifest["verdict"], e2e.PASS)
        self.assertEqual([c[:2] for c in self.fake.did("install")], [["install", "-r"]])
        physical = FakeDevice(serial="R5CX1234", emulator=False)
        physical.xml = tree(node(package=BOOKS_TEST, text="Library"))
        manifest = self.run_task(task(LAUNCH, package=BOOKS_TEST), fake=physical,
                                 out=Path(self.tmp.name) / "books", apk=self.apk(),
                                 confirm_install=True, apk_package_reader=lambda apk: BOOKS_TEST)
        self.assertEqual(manifest["verdict"], e2e.PASS)

    def test_not_installed_and_foreign_launcher_block(self):
        self.fake.installed = set()
        with self.assertRaises(e2e.BlockedError):
            self.run_task(task(LAUNCH))
        fake = FakeDevice()
        fake.launcher_override = f"{OTHER}/.MainActivity"
        with self.assertRaises(e2e.BlockedError):
            self.run_task(task(LAUNCH), fake=fake)

    def test_doctor_is_read_only_with_ordered_fixes(self):
        self.fake.installed = {ANF}
        report = e2e.doctor(e2e.Adb("adb", transport=self.fake.transport),
                            e2e.load_tasks(e2e.DEFAULT_TASKS), None)
        self.assertEqual(report["verdict"], "degraded")
        self.assertTrue(any(SPANISH in fix for fix in report["fixes"]))
        self.assertNotIn("emulator-5554", json.dumps(report))
        for prefix in (("install",), ("shell", "input"), ("shell", "am"),
                       ("exec-out", "screencap"), ("exec-out", "uiautomator"), ("logcat",)):
            self.assertFalse(self.fake.did(*prefix), prefix)

    def test_doctor_ready_and_no_device(self):
        report = e2e.doctor(e2e.Adb("adb", transport=self.fake.transport),
                            e2e.load_tasks(e2e.DEFAULT_TASKS), None)
        self.assertEqual(report["verdict"], "ready")
        self.assertTrue(report["device"]["emulator"])
        fake = FakeDevice()
        fake.devices = []
        report = e2e.doctor(e2e.Adb("adb", transport=fake.transport),
                            e2e.load_tasks(e2e.DEFAULT_TASKS), None)
        self.assertEqual(report["verdict"], "blocked")
        self.assertTrue(report["fixes"])


class Parsing(unittest.TestCase):
    def test_foreground_shapes_and_unprovable(self):
        self.assertEqual(e2e.parse_foreground(
            f"topResumedActivity=ActivityRecord{{a u0 {SPANISH}/.Main t1}}"), SPANISH)
        self.assertEqual(e2e.parse_foreground(
            f"mResumedActivity: ActivityRecord{{a u0 {ANF}/.Main t1}}"), ANF)
        self.assertIsNone(e2e.parse_foreground("nothing useful"))
        self.assertIsNone(e2e.parse_foreground("topResumedActivity=ActivityRecord{a u0 ?/.Main}"))

    def test_dump_status_line_and_garbage(self):
        self.assertEqual(len(e2e.parse_nodes(e2e.extract_hierarchy(RICH.encode()))), 2)
        self.assertEqual(e2e.parse_nodes(e2e.extract_hierarchy(b"ERROR: null root")), [])
        self.assertEqual(e2e.parse_nodes("<hierarchy><node"), [])


if __name__ == "__main__":
    unittest.main()
