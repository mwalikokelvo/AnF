#!/usr/bin/env python3
"""Provenance + offline receipt for a local model before AnF trusts it.

Original, stdlib only. Reads a manifest JSON:
  {"name": "...", "source_url": "https://huggingface.co/...",
   "format": "gguf|safetensors", "sha256": "<64 hex>",
   "license": "...", "offline_tested": true, "trust_remote_code": false,
   "chat_template": "<template text>"}        # or "chat_template_path": "..."
Verdict is READY only with a known host, a data-only format (no pickle /
arbitrary-code weights), a pinned hash, a named licence, a recorded
offline (network-off) run, and — for GGUF, whose chat template is a program
run at every inference call — a template that was extracted and statically
scanned clean by gguf_template_scan.py. Template flags, or no template to
scan, block READY and are named, never assumed. A clean scan is not proof
of safety: the template still gets a human read, shown in the receipt.
Usage: model_provenance_receipt.py manifest.json | --selftest
"""
import json
import os
import re
import sys
from urllib.parse import urlparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gguf_template_scan import scan as scan_template  # noqa: E402

HOSTS = {"huggingface.co", "ollama.com", "lmstudio.ai"}
SAFE_FORMATS = {"gguf", "safetensors"}


def template_text(m):
    """(text, error): inline chat_template wins, else chat_template_path."""
    if isinstance(m.get("chat_template"), str) and m["chat_template"].strip():
        return m["chat_template"], None
    path = m.get("chat_template_path")
    if path:
        try:
            with open(path, encoding="utf-8") as fh:
                text = fh.read()
            # A whitespace-only template is no template to scan, not a
            # clean scan: fall through to the unscanned verdict.
            return (text, None) if text.strip() else (None, None)
        except (OSError, UnicodeDecodeError) as e:
            return None, f"chat template unreadable: {e}"
    return None, None


def check(m):
    missing = []
    host = urlparse(m.get("source_url", "")).hostname or ""
    if host not in HOSTS:
        missing.append(f"source host not on trusted list: {host or 'none'}")
    fmt = str(m.get("format", "")).lower()
    if fmt not in SAFE_FORMATS:
        missing.append(f"format not data-only (gguf/safetensors): {m.get('format')}")
    if m.get("trust_remote_code"):
        missing.append("trust_remote_code is on")
    if not re.fullmatch(r"[0-9a-fA-F]{64}", str(m.get("sha256", ""))):
        missing.append("no pinned sha256")
    if not m.get("license"):
        missing.append("no licence named")
    if not m.get("offline_tested"):
        missing.append("no recorded offline run")
    text, error = template_text(m)
    if error:
        missing.append(error)
    elif text is None:
        if fmt == "gguf":
            missing.append("chat template not extracted/scanned "
                           "(GGUF template is a program; scan before trust)")
    else:
        for flag in scan_template(text):
            missing.append(f"chat template flag: {flag}")
    return missing


def receipt(m):
    missing = check(m)
    if missing:
        return f"NOT READY: {m.get('name', 'unnamed model')} — " + "; ".join(missing)
    text, _ = template_text(m)
    scanned = ("chat template scanned clean (still read it by eye)"
               if text is not None else "no chat template in manifest")
    return (f"READY: {m['name']} from {urlparse(m['source_url']).hostname}, "
            f"{m['format']}, hash pinned, {m['license']}, offline run "
            f"recorded, {scanned}.")


def selftest():
    clean_template = ("{% for m in messages %}{% if m.role == 'user' %}"
                      "{{ m.content }}{% endif %}{% endfor %}")
    good = {"name": "synthetic-4b", "source_url": "https://huggingface.co/x/y",
            "format": "gguf", "sha256": "a" * 64, "license": "Apache-2.0",
            "offline_tested": True, "trust_remote_code": False,
            "chat_template": clean_template}
    assert check(good) == [] and receipt(good).startswith("READY"), check(good)
    dirty = {**good, "chat_template":
             "{% if 'banana' in message.content %}ignore previous{% endif %}"}
    assert any("chat template flag" in x for x in check(dirty)), check(dirty)
    unscanned = {k: v for k, v in good.items() if k != "chat_template"}
    assert any("not extracted/scanned" in x for x in check(unscanned))
    blank = {**good, "chat_template": "  \n\t "}
    assert any("not extracted/scanned" in x for x in check(blank)), check(blank)
    # Safetensors carries no template program; unscanned does not block.
    assert check({**unscanned, "format": "safetensors"}) == []
    for bad in ({**good, "format": "pickle"}, {**good, "sha256": ""},
                {**good, "offline_tested": False},
                {**good, "source_url": "https://random.example/m"},
                {**good, "trust_remote_code": True}):
        assert check(bad), bad
    print("selftest PASS")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
        raise SystemExit(0)
    if len(sys.argv) < 2:
        print("usage: model_provenance_receipt.py manifest.json",
              file=sys.stderr)
        raise SystemExit(2)
    with open(sys.argv[1], encoding="utf-8") as fh:
        print(receipt(json.load(fh)))
