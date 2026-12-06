"""Temporary Surface benchmark for issue #15; not a release launcher."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlencode
import webbrowser

ROOT = Path(__file__).resolve().parents[2]
PRESETS = {
    1: {},
    2: {"xrScale": "0.8"},
    3: {"xrScale": "0.7"},
    4: {"xrScale": "0.8", "xrFoveation": "1"},
}


class BenchmarkHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_head(self):
        for header in ("If-Modified-Since", "If-None-Match"):
            if header in self.headers:
                del self.headers[header]
        return super().send_head()


def benchmark_url(port, preset, terrain):
    params = {"debug": "1", "xrPerf": "1", **PRESETS[preset]}
    if terrain == "off":
        params["terrain"] = "off"
    return f"http://127.0.0.1:{port}/index.html?" + urlencode(params)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preset", type=int, choices=tuple(PRESETS), default=1)
    parser.add_argument("--terrain", choices=("on", "off"), default="off")
    args = parser.parse_args()
    handler = partial(BenchmarkHandler, directory=str(ROOT))
    # A dedicated local origin avoids the release launcher's service worker.
    with ThreadingHTTPServer(("127.0.0.1", 8001), handler) as server:
        url = benchmark_url(server.server_address[1], args.preset, args.terrain)
        print(f"Surface benchmark: {url}", flush=True)
        Thread(target=webbrowser.open, args=(url,), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
