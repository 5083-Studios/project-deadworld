"""Local release acceptance origin; no production hosting configuration."""
import argparse
import json
import os
import re
import socket
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import webbrowser
from urllib.parse import urlencode, urlsplit, parse_qsl


class ExclusiveServer(ThreadingHTTPServer):
    # Windows SO_REUSEADDR permits competing listeners, not just TIME_WAIT reuse.
    allow_reuse_address = os.name != "nt"
    allow_reuse_port = False

    def server_bind(self):
        if os.name == "nt":
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


STARTUP_KEYS = {"debug", "xrPerf", "xrScale", "xrFoveation"}


class FreshHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_head(self):
        # A mutable launcher or manifest must not get a conditional 304.
        for header in ("If-Modified-Since", "If-None-Match"):
            if header in self.headers:
                del self.headers[header]
        request = urlsplit(self.path)
        path = request.path
        options = [(k, v) for k, v in parse_qsl(request.query, keep_blank_values=True)
                   if k in STARTUP_KEYS]
        query = "?" + urlencode(options) if options else ""
        if path.startswith("/release-content/") and (
            self.headers.get("Sec-Fetch-Mode") == "navigate" or
            self.headers.get("X-Deadworld-Release-Download") != "1"
        ):
            self.send_error(403, "Immutable content requires verified launcher download")
            return None
        if path in ("/releases", "/releases/") or path.startswith("/releases/"):
            match = re.fullmatch(r"/releases/(latest|[a-f0-9]{64})(?:/(?:index\.html)?)?", path)
            old_pin = any(k == "dw-pin" for k, _ in parse_qsl(request.query, keep_blank_values=True))
            target = "/releases/" + (match[1] if match and not old_pin else "latest") + "/index.html"
            if path != target or old_pin:
                self.send_response(302)
                self.send_header("Location", target + query)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return None
            if not Path(self.translate_path(target)).is_file():
                # Syntactically valid historical IDs still need exact manifest lookup.
                self.path = "/releases/latest/index.html"
        return super().send_head()


# Keep query construction in Python so CMD never has to interpret URL ampersands.
XR_PRESETS = {
    1: {"xrPerf": "1"},
    2: {"xrPerf": "1", "xrScale": "0.8"},
    3: {"xrPerf": "1", "xrScale": "0.7"},
    4: {"xrPerf": "1", "xrScale": "0.8", "xrFoveation": "1"},
}


def launcher_url(port, debug=False, xr_preset=None):
    params = {"debug": "1"} if debug else {}
    if xr_preset is not None:
        params.update(XR_PRESETS[xr_preset])
    base = f"http://127.0.0.1:{port}/"
    return base + ("?" + urlencode(params) if params else "")


def open_browser(url):
    try:
        if not webbrowser.open(url):
            print(f"Open {url} in your browser.", flush=True)
    except Exception as error:
        print(f"Could not open browser: {error}. Open {url} manually.", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--open-browser", action="store_true", help="Open the default browser after binding the server")
    parser.add_argument("--debug", action="store_true", help="Use the launcher URL with Sandbox Debug mode On by default")
    parser.add_argument("--xr-preset", type=int, choices=tuple(XR_PRESETS), help="Select one of four XR performance presets")
    parser.add_argument("--publication-record", type=Path, help="Remember this successfully bound local publication")
    parser.add_argument("--expected-previous", default="", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if not (args.directory / "release-manifest.json").is_file():
        parser.error("Expected a generated release directory")
    directory = args.directory.resolve()
    manifest = json.loads((directory / "release-manifest.json").read_text(encoding="utf-8"))
    generation = manifest.get("generation")
    if (not (directory / "releases/latest/index.html").is_file() or
            type(generation) is not int or not 0 < generation <= 9007199254740991):
        parser.error("Expected a compatible v3 release directory with publication generation")
    handler = partial(FreshHandler, directory=str(directory))
    try:
        server = ExclusiveServer(("127.0.0.1", args.port), handler)
    except OSError as error:
        parser.exit(1, f"Cannot listen on 127.0.0.1:{args.port}: {error}. Stop the previous server and retry.\n")
    with server:
        if args.publication_record:
            record = args.publication_record
            previous = record.read_text(encoding="utf-8").strip() if record.is_file() else ""
            if previous != args.expected_previous:
                parser.exit(1, "Another publication was served during this build. Restart to retain its history.\n")
            temporary = record.with_name(record.name + "." + str(os.getpid()) + ".tmp")
            temporary.write_text(str(directory), encoding="utf-8")
            os.replace(temporary, record)
        print(f"Serving commit {manifest['sourceCommit']} release {manifest['releaseId']} generation {generation}", flush=True)
        url = launcher_url(server.server_address[1], args.debug, args.xr_preset)
        print(f"Release test origin: {url}", flush=True)
        # Construction binds and starts listening; a failed bind never opens the browser.
        if args.open_browser:
            Thread(target=open_browser, args=(url,), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
