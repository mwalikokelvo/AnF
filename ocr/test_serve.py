#!/usr/bin/env python3
"""OCR server stays native-client-only: it works over loopback and grants no CORS.

Run: python3 -m unittest ocr.test_serve  (or python3 ocr/test_serve.py)
"""
import json
import threading
import unittest
import urllib.request
from http.server import HTTPServer

try:
    import serve  # python3 ocr/test_serve.py
except ModuleNotFoundError:
    from ocr import serve  # python3 -m unittest ocr.test_serve


class OcrServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HTTPServer(("127.0.0.1", 0), serve.OcrRequestHandler)
        cls.base = f"http://127.0.0.1:{cls.server.server_address[1]}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def request(self, path, body=None, origin="https://example.invalid"):
        req = urllib.request.Request(
            self.base + path,
            data=json.dumps(body).encode() if body is not None else None,
            headers={"Content-Type": "application/json", "Origin": origin},
            method="POST" if body is not None else "GET",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, resp.headers, json.loads(resp.read())

    def test_health_and_models_have_no_cors_grant(self):
        for path in ("/health", "/v1/models"):
            status, headers, _ = self.request(path)
            self.assertEqual(status, 200)
            self.assertIsNone(headers.get("Access-Control-Allow-Origin"))

    def test_chat_completions_still_works_without_cors_grant(self):
        status, headers, payload = self.request(
            "/v1/chat/completions",
            {"messages": [{"role": "user", "content": "hello"}]},
        )
        self.assertEqual(status, 200)
        self.assertIsNone(headers.get("Access-Control-Allow-Origin"))
        self.assertIn("content", payload["choices"][0]["message"])


if __name__ == "__main__":
    unittest.main()
