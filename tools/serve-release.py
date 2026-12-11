"""Local release acceptance origin; no production hosting configuration."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import webbrowser
from urllib.parse import urlencode


class FreshHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_head(self):
        # A mutable launcher or manifest must not get a conditional 304.
        for header in ("If-Modified-Since", "If-None-Match"):
            if header in self.headers:
                del self.headers[header]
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
    base = f"http://127.0.0.1:{port}/latest/"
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
    args = parser.parse_args()
    if not (args.directory / "release-manifest.json").is_file():
        parser.error("Expected a generated release directory")
    handler = partial(FreshHandler, directory=str(args.directory.resolve()))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        url = launcher_url(server.server_address[1], args.debug, args.xr_preset)
        print(f"Release test origin: {url}", flush=True)
        # Construction binds and starts listening; a failed bind never opens the browser.
        if args.open_browser:
            Thread(target=open_browser, args=(url,), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
