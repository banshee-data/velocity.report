#!/usr/bin/env python3
"""Save browser review screenshots to a local directory without a clipboard."""

import argparse
import base64
import hashlib
import html
import os
import re
from functools import partial
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs

MAX_FORM_BYTES = 4 * 1024 * 1024
SAFE_NAME = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


class Receiver(BaseHTTPRequestHandler):
    def __init__(self, *args, output, names, origin, **kwargs):
        self.output = output
        self.names = names
        self.origin = origin
        super().__init__(*args, **kwargs)

    def render(self, status, message=""):
        options = "".join(f"<option>{name}</option>" for name in self.names)
        page = (
            '<!doctype html><html lang="en"><meta charset="utf-8">'
            "<title>Survey screenshot receiver</title><h1>Survey screenshot receiver</h1>"
            f'<p role="status">{html.escape(message)}</p>'
            f'<form method="post"><label>Capture name<select name="name">{options}'
            '</select></label><label>JPEG payload<textarea name="jpeg" required>'
            "</textarea></label><button>Save local screenshot</button></form></html>"
        ).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header(
            "Content-Security-Policy", "default-src 'none'; form-action 'self'"
        )
        self.send_header("Content-Length", str(len(page)))
        self.end_headers()
        self.wfile.write(page)

    def right_host(self):
        return self.path == "/" and self.headers.get(
            "Host"
        ) == self.origin.removeprefix("http://")

    def do_GET(self):
        if not self.right_host():
            self.send_error(404)
            return
        self.render(200)

    def do_POST(self):
        if not self.right_host() or self.headers.get("Origin") != self.origin:
            self.send_error(403)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_FORM_BYTES:
                raise ValueError
            form = parse_qs(
                self.rfile.read(length).decode("ascii"),
                strict_parsing=True,
                max_num_fields=2,
            )
            (name,) = form["name"]
            (payload,) = form["jpeg"]
            data = base64.b64decode(payload, validate=True)
            if name not in self.names or not (
                data.startswith(b"\xff\xd8\xff") and data.endswith(b"\xff\xd9")
            ):
                raise ValueError
        except (KeyError, ValueError):
            self.render(
                400, "Choose a declared capture name and provide a JPEG screenshot."
            )
            return
        target = self.output / f"{name}.jpg"
        try:
            with TemporaryDirectory(prefix=".screenshot-", dir=self.output) as scratch:
                candidate = Path(scratch) / "capture.jpg"
                candidate.write_bytes(data)
                os.link(candidate, target)
        except FileExistsError:
            self.render(
                409, f"{target.name} already exists. The saved file is unchanged."
            )
            return
        except OSError:
            self.render(
                500, f"Could not write {target.name}. Check the output directory."
            )
            return
        digest = hashlib.sha256(data).hexdigest()
        self.render(201, f"Saved {target.name}, {len(data)} bytes, SHA-256 {digest}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "output", type=Path, help="Existing directory for local evidence"
    )
    parser.add_argument(
        "names", nargs="+", help="Allowed capture names without extensions"
    )
    parser.add_argument("--port", type=int, default=18265)
    args = parser.parse_args()
    if not args.output.is_dir():
        parser.error("output must be an existing directory")
    if any(not SAFE_NAME.fullmatch(name) for name in args.names):
        parser.error("capture names must be lower-case slugs")
    if len(set(args.names)) != len(args.names):
        parser.error("capture names must be unique")
    if not 1024 <= args.port <= 65535:
        parser.error("port must be between 1024 and 65535")
    origin = f"http://127.0.0.1:{args.port}"
    handler = partial(Receiver, output=args.output, names=args.names, origin=origin)
    with HTTPServer(("127.0.0.1", args.port), handler) as server:
        print(origin, flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
