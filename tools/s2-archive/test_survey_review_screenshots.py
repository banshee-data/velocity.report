"""Exercise the browser form and its protection for existing local evidence."""

import base64
import hashlib
import importlib.util
from functools import partial
from http.client import HTTPConnection
from http.server import HTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest
from unittest import mock
from urllib.parse import urlencode

SCRIPT = Path(__file__).with_name("survey-review-screenshots.py")
SPEC = importlib.util.spec_from_file_location("survey_review_screenshots", SCRIPT)
receiver = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(receiver)


class BrowserReceiverTest(unittest.TestCase):
    def test_save_and_reject_duplicate_or_foreign_form(self):
        with TemporaryDirectory() as directory, HTTPServer(
            ("127.0.0.1", 0), receiver.Receiver
        ) as server:
            port = server.server_port
            origin = f"http://127.0.0.1:{port}"
            output = Path(directory)
            server.RequestHandlerClass = partial(
                receiver.Receiver,
                output=output,
                names=["north-overhead"],
                origin=origin,
            )
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            # Test transport markers and exact byte preservation with a tiny payload.
            data = b"\xff\xd8\xffcapture\xff\xd9"
            payload = base64.b64encode(data).decode()
            client = HTTPConnection("127.0.0.1", port, timeout=3)

            def post(name, source, encoded=payload):
                client.request(
                    "POST",
                    "/",
                    urlencode({"name": name, "jpeg": encoded}),
                    {
                        "Origin": source,
                        "Content-Type": "application/x-www-form-urlencoded",
                    },
                )
                response = client.getresponse()
                return response.status, response.read()

            try:
                self.assertEqual(post("north-overhead", "http://example.test")[0], 403)
                self.assertEqual(post("../north-overhead", origin)[0], 400)
                self.assertEqual(post("north-overhead", origin, "broken!")[0], 400)
                real_write = Path.write_bytes

                def partial_write(path, payload):
                    real_write(path, payload[:4])
                    raise OSError("write interrupted")

                with mock.patch.object(Path, "write_bytes", partial_write):
                    self.assertEqual(post("north-overhead", origin)[0], 500)
                self.assertEqual(list(output.iterdir()), [])
                status, receipt = post("north-overhead", origin)
                self.assertEqual(status, 201)
                self.assertIn(hashlib.sha256(data).hexdigest().encode(), receipt)
                self.assertEqual(post("north-overhead", origin)[0], 409)
                self.assertEqual((output / "north-overhead.jpg").read_bytes(), data)
                self.assertEqual(len(list(output.iterdir())), 1)
            finally:
                client.close()
                server.shutdown()
                thread.join(timeout=3)
